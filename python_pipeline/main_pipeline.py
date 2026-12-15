"""
Pipeline principal de procesamiento de vídeo para CamiLytics AI.

Flujo: ingesta de vídeo -> YOLOv8 + ByteTrack -> proyección al campo (homografía)
-> clasificación de equipos (K-Means + voto por track) -> posesión -> eventos
(faltas/goles por cinemática) + recuperaciones/pérdidas por zona.

Uso por línea de comandos:
    python main_pipeline.py --video partido.mp4 --output match_data.json

Uso desde código (ej. backend FastAPI):
    result = process_match_video("partido.mp4", progress_cb=lambda p, msg: print(p, msg))

Limitaciones conocidas (se informan en `result["warnings"]`):
  - Sin calibración de cámara, la posición en el campo es una aproximación proporcional.
  - Árbitros y porteros pueden quedar asignados a un equipo (K-Means de 2 clusters).
"""

import argparse
import json
import math
from collections import Counter, defaultdict

import cv2
import numpy as np

from detector import VideoObjectDetector
from team_classifier import TeamClassifier
from homography import PitchHomography
from event_spotter import EventSpotter
from zonal_analytics import ZonalAnalyticsEngine

POSSESSION_RADIUS_M = 3.0  # distancia máxima balón-jugador para considerarlo poseedor
MIN_POSSESSION_SAMPLES = 2  # muestras consecutivas para confirmar un cambio de poseedor


def _cuda_available():
    try:
        import torch

        return bool(torch.cuda.is_available())
    except Exception:
        return False


def _noop_progress(_fraction, _message):
    return None


def process_match_video(
    video_source,
    output_json_path=None,
    progress_cb=None,
    target_fps=5,
    max_seconds=None,
    calibration=None,
    model_name="yolov8x.pt",
):
    """
    Procesa un vídeo y devuelve un dict con eventos y resumen por jugador.

    calibration: opcional {"src": [[px,py],...], "dst": [[x_m,y_m],...]} con >=4 puntos
                 para una homografía real (campo 105x68 m).
    """
    progress = progress_cb or _noop_progress
    warnings = []

    cap = cv2.VideoCapture(video_source)
    if not cap.isOpened():
        raise ValueError("No se pudo abrir el vídeo. Revisa que el archivo no esté dañado y sea MP4/MOV.")

    fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)) or 0
    duration = total_frames / fps if total_frames else 0.0
    step = max(1, int(round(fps / float(target_fps))))
    max_frame = int(max_seconds * fps) if max_seconds else None

    progress(0.02, "Cargando modelo YOLOv8 (primera vez descarga ~130 MB)...")
    detector = VideoObjectDetector(model_name)
    classifier = TeamClassifier()
    homography = PitchHomography()
    spotter = EventSpotter()
    zonal = ZonalAnalyticsEngine()

    calibrated = False
    if calibration and len(calibration.get("src", [])) >= 4 and len(calibration.get("dst", [])) >= 4:
        homography.compute_homography(calibration["src"], calibration["dst"])
        calibrated = True
    else:
        warnings.append(
            "Sin calibración de cámara: las posiciones en el campo (zonas, radar) son aproximadas."
        )

    samples = []  # [{t, players:[{id,color,pitch_x,pitch_y,bbox}], ball:{pitch_x,pitch_y}|None}]
    frame_idx = 0

    while True:
        ok, frame = cap.read()
        if not ok:
            break
        if max_frame is not None and frame_idx > max_frame:
            break

        if frame_idx % step == 0:
            timestamp = frame_idx / fps
            tracked, balls = detector.detect_and_track_frame(frame)

            players = []
            if len(tracked) > 0 and tracked.tracker_id is not None:
                for xyxy, track_id in zip(tracked.xyxy, tracked.tracker_id):
                    px = (xyxy[0] + xyxy[2]) / 2.0
                    py = xyxy[3]
                    pitch_x, pitch_y = homography.project_point_to_pitch(px, py)
                    players.append(
                        {
                            "id": "P{}".format(int(track_id)),
                            "color": classifier.extract_jersey_color(frame, xyxy),
                            "pitch_x": pitch_x,
                            "pitch_y": pitch_y,
                            "bbox": [
                                float(xyxy[0]),
                                float(xyxy[1]),
                                float(xyxy[2] - xyxy[0]),
                                float(xyxy[3] - xyxy[1]),
                            ],
                        }
                    )

            ball = None
            if len(balls) > 0:
                best = int(np.argmax(balls.confidence)) if balls.confidence is not None else 0
                b = balls.xyxy[best]
                bx, by = (b[0] + b[2]) / 2.0, (b[1] + b[3]) / 2.0
                b_px, b_py = homography.project_point_to_pitch(bx, by)
                ball = {"pitch_x": b_px, "pitch_y": b_py}

            samples.append({"t": timestamp, "players": players, "ball": ball})

            if total_frames and len(samples) % 25 == 0:
                progress(
                    0.05 + 0.80 * min(1.0, frame_idx / float(max_frame or total_frames)),
                    "Detectando y siguiendo jugadores... {} s procesados".format(int(timestamp)),
                )

        frame_idx += 1

    cap.release()

    if not samples:
        raise ValueError("El vídeo no contiene fotogramas procesables.")

    progress(0.88, "Clasificando equipos por color de camiseta...")
    all_colors = [p["color"] for s in samples for p in s["players"]]
    if len(all_colors) > 4000:
        idx = np.random.RandomState(42).choice(len(all_colors), 4000, replace=False)
        fit_colors = [all_colors[i] for i in idx]
    else:
        fit_colors = all_colors
    classifier.fit(fit_colors)
    if not classifier.is_fitted:
        warnings.append("Muy pocos jugadores detectados para separar equipos; todos quedaron como 'home'.")

    # Voto por track: el equipo de cada ID es el más frecuente en todo el vídeo
    votes = defaultdict(Counter)
    for s in samples:
        for p in s["players"]:
            votes[p["id"]][classifier.predict_team(p["color"])] += 1
    team_of = {pid: c.most_common(1)[0][0] for pid, c in votes.items()}

    progress(0.92, "Calculando posesión, recuperaciones y pérdidas por zona...")
    possession_frames = []
    prev_ball = None
    prev_t = None
    candidate = None
    candidate_count = 0
    confirmed_player = None
    events = []

    for s in samples:
        t = s["t"]
        for p in s["players"]:
            p["team"] = team_of.get(p["id"], "home")
            p["name"] = "Jugador {}".format(p["id"][1:])

        ball = s["ball"]
        if ball is not None:
            if prev_ball is not None and prev_t is not None and t > prev_t:
                dist = math.hypot(ball["pitch_x"] - prev_ball["pitch_x"], ball["pitch_y"] - prev_ball["pitch_y"])
                ball["speed"] = dist / (t - prev_t) * 3.6  # km/h
            else:
                ball["speed"] = 0.0

            foul = spotter.check_foul(prev_ball, ball, s["players"], t)
            if foul:
                events.append(foul)
            goal = spotter.check_goal(ball, t)
            if goal:
                events.append(goal)

            # Poseedor = jugador más cercano al balón dentro del radio
            nearest, nearest_d = None, 1e9
            for p in s["players"]:
                d = math.hypot(p["pitch_x"] - ball["pitch_x"], p["pitch_y"] - ball["pitch_y"])
                if d < nearest_d:
                    nearest, nearest_d = p, d
            if nearest is not None and nearest_d <= POSSESSION_RADIUS_M:
                if candidate == nearest["id"]:
                    candidate_count += 1
                else:
                    candidate, candidate_count = nearest["id"], 1
                if candidate_count >= MIN_POSSESSION_SAMPLES and candidate != confirmed_player:
                    confirmed_player = candidate
                    possession_frames.append(
                        {
                            "timestamp": t,
                            "player_id": nearest["id"],
                            "player_name": nearest["name"],
                            "team": nearest["team"],
                            "pitch_x": nearest["pitch_x"],
                            "pitch_y": nearest["pitch_y"],
                        }
                    )
            prev_ball, prev_t = ball, t

    zonal_events = zonal.analyze_possession_transitions(possession_frames)
    events.extend(zonal_events)
    events.sort(key=lambda e: e.get("timestamp", 0))

    result = {
        "matchTitle": "Partido procesado con CamiLytics AI",
        "durationSeconds": duration or samples[-1]["t"],
        "events": events,
        "playerZonalSummary": zonal.summarize_by_player(),
        "players": [
            {"id": pid, "team": team, "name": "Jugador {}".format(pid[1:])}
            for pid, team in sorted(team_of.items())
        ],
        "meta": {
            "processedSamples": len(samples),
            "sampleFps": target_fps,
            "gpu": _cuda_available(),
            "homographyCalibrated": calibrated,
            "model": model_name,
        },
        "warnings": warnings,
    }

    if output_json_path:
        with open(output_json_path, "w", encoding="utf-8") as f:
            json.dump(result, f, indent=2, ensure_ascii=False, default=float)
        print("[OK] Datos guardados en: {}".format(output_json_path))

    progress(1.0, "Análisis completado")
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="CamiLytics AI Video Analysis Pipeline")
    parser.add_argument("--video", type=str, required=True, help="Ruta al archivo MP4 o URL RTSP/HTTP")
    parser.add_argument("--output", type=str, default="match_data.json", help="Ruta del JSON de salida")
    parser.add_argument("--max-seconds", type=float, default=None, help="Procesar solo los primeros N segundos")
    parser.add_argument("--model", type=str, default="yolov8x.pt", help="Modelo YOLO (ej. yolov8n.pt es más rápido)")
    args = parser.parse_args()

    process_match_video(
        args.video,
        args.output,
        progress_cb=lambda p, m: print("[{:3d}%] {}".format(int(p * 100), m)),
        max_seconds=args.max_seconds,
        model_name=args.model,
    )
