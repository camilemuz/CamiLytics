"""
Pipeline principal de procesamiento de vídeo con GPU para CamiLytics AI.

Flujo:
  1. Ingesta de vídeo (MP4/MOV/WebM) -> YOLOv8 + ByteTrack + filtro automático de césped
  2. Proyección al campo 2D (105x68m) con homografía exacta o perspectiva trapezoidal automática
  3. Clasificación de equipos en CIELAB respetando los colores elegidos por el entrenador
  4. Lectura de dorsales (EasyOCR en GPU si está instalado) y consolidación de tracks
  5. Detección automática de cambio de lado en el 2º tiempo
  6. Posesión, goles, tiros, faltas, centros, pases largos, recuperaciones y pérdidas por zona
  7. Exportación de frames de tracking para el Radar 2D + aro brillante + Momentos por jugador estilo Veo
"""

import argparse
import json
import math
from collections import Counter, defaultdict
from typing import Dict, List, Optional

import cv2
import numpy as np

from detector import VideoObjectDetector
from event_spotter import EventSpotter
from homography import PitchHomography
from jersey_ocr import JerseyNumberReader
from team_classifier import TeamClassifier
from zonal_analytics import ZonalAnalyticsEngine

POSSESSION_RADIUS_M = 4.2
MIN_POSSESSION_SAMPLES = 2
MAX_EXPORTED_FRAMES = 14000  # Exporta 100% de cuadros a 5 FPS en tramos de hasta ~45 min


def _smooth_and_interpolate_balls(samples: List[dict], max_gap_sec: float = 1.6, max_jump_m: float = 38.0):
    """
    1. Descarta falsos positivos aislados donde el balón "teletransporta" > 38m en < 0.6s y vuelve atrás.
    2. Interpola huecos cortos (<= 1.6s) cuando las piernas de un jugador tapan brevemente el balón.
    """
    n = len(samples)
    if n < 3:
        return

    # Paso 1: eliminar picos aislados imposibles
    valid_idxs = [i for i, s in enumerate(samples) if s.get("ball") is not None]
    to_drop = set()
    for k in range(1, len(valid_idxs) - 1):
        i_prev, i_curr, i_next = valid_idxs[k - 1], valid_idxs[k], valid_idxs[k + 1]
        dt1 = samples[i_curr]["t"] - samples[i_prev]["t"]
        dt2 = samples[i_next]["t"] - samples[i_curr]["t"]
        if dt1 <= 0.8 and dt2 <= 0.8:
            b_prev = samples[i_prev]["ball"]
            b_curr = samples[i_curr]["ball"]
            b_next = samples[i_next]["ball"]
            if b_prev is None or b_curr is None or b_next is None:
                continue
            d1 = math.hypot(b_curr["pitch_x"] - b_prev["pitch_x"], b_curr["pitch_y"] - b_prev["pitch_y"])
            d2 = math.hypot(b_next["pitch_x"] - b_curr["pitch_x"], b_next["pitch_y"] - b_curr["pitch_y"])
            d_skip = math.hypot(b_next["pitch_x"] - b_prev["pitch_x"], b_next["pitch_y"] - b_prev["pitch_y"])
            if d1 > max_jump_m and d2 > max_jump_m and d_skip < 18.0:
                to_drop.add(i_curr)
    for i in to_drop:
        samples[i]["ball"] = None

    # Paso 2: interpolar huecos cortos entre dos detecciones confiables
    valid_idxs = [i for i, s in enumerate(samples) if s.get("ball") is not None]
    for k in range(len(valid_idxs) - 1):
        i_a, i_b = valid_idxs[k], valid_idxs[k + 1]
        if i_b - i_a <= 1:
            continue
        ta, tb = samples[i_a]["t"], samples[i_b]["t"]
        dt = tb - ta
        if dt <= 0.0 or dt > max_gap_sec:
            continue
        ba, bb = samples[i_a]["ball"], samples[i_b]["ball"]
        dist = math.hypot(bb["pitch_x"] - ba["pitch_x"], bb["pitch_y"] - ba["pitch_y"])
        if dist > 32.0:
            continue
        for j in range(i_a + 1, i_b):
            frac = (samples[j]["t"] - ta) / dt
            samples[j]["ball"] = {
                "pitch_x": ba["pitch_x"] + (bb["pitch_x"] - ba["pitch_x"]) * frac,
                "pitch_y": ba["pitch_y"] + (bb["pitch_y"] - ba["pitch_y"]) * frac,
                "bbox_norm": [
                    round(ba["bbox_norm"][m] + (bb["bbox_norm"][m] - ba["bbox_norm"][m]) * frac, 4)
                    for m in range(4)
                ],
                "interpolated": True,
            }


def _cuda_available() -> bool:
    try:
        import torch

        return bool(torch.cuda.is_available())
    except Exception:
        return False


def _gpu_info():
    try:
        import torch

        if torch.cuda.is_available():
            props = torch.cuda.get_device_properties(0)
            return {
                "gpu": True,
                "gpuName": torch.cuda.get_device_name(0),
                "vramGb": round(props.total_memory / (1024 ** 3), 1),
            }
    except Exception:
        pass
    return {"gpu": False, "gpuName": "CPU", "vramGb": 0.0}


def _noop_progress(_fraction, _message):
    return None


def _build_appearance_moments(timestamps: List[float], gap_merge_sec: float = 4.0):
    if not timestamps:
        return [], 0.0
    ts_sorted = sorted(timestamps)
    moments = []
    start = ts_sorted[0]
    end = ts_sorted[0]
    for t in ts_sorted[1:]:
        if t - end <= gap_merge_sec:
            end = t
        else:
            dur = max(1.0, end - start)
            moments.append({"start": round(start, 2), "end": round(end, 2), "duration": round(dur, 1)})
            start = t
            end = t
    dur = max(1.0, end - start)
    moments.append({"start": round(start, 2), "end": round(end, 2), "duration": round(dur, 1)})
    total_sec = sum(m["duration"] for m in moments)
    return moments, round(total_sec, 1)


def _infer_role(avg_x: float, team: str, attack_direction: str) -> str:
    if team == "referee":
        return "REF"
    home_attacks_right = attack_direction != "right-to-left"
    attacks_right = home_attacks_right if team == "home" else (not home_attacks_right)
    eff_x = avg_x if attacks_right else (105.0 - avg_x)
    if eff_x < 14.0:
        return "GK"
    if eff_x < 42.0:
        return "DEF"
    if eff_x < 72.0:
        return "MID"
    return "FWD"


def process_match_video(
    video_source: str,
    output_json_path: Optional[str] = None,
    progress_cb=None,
    target_fps: int = 5,
    max_seconds: Optional[float] = None,
    calibration=None,
    model_name: str = "yolov8m.pt",
    home_name: str = "Mi Equipo",
    away_name: str = "Equipo Rival",
    home_color: str = "#DC2626",
    away_color: str = "#38BDF8",
    attack_direction: str = "left-to-right",
    enable_ocr: bool = True,
):
    progress = progress_cb or _noop_progress
    warnings = []

    cap = cv2.VideoCapture(video_source)
    if not cap.isOpened():
        raise ValueError("No se pudo abrir el vídeo. Revisa que el archivo no esté dañado y sea MP4/MOV.")

    fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)) or 0
    frame_w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)) or 1280
    frame_h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT)) or 720
    duration = total_frames / fps if total_frames else 0.0

    # En partidos completos muy largos (>35 min), 3 FPS mantiene aros pegados y termina en ~8-10 min en T4/L4
    eff_fps = target_fps
    if duration > 2100 and max_seconds is None and target_fps > 3:
        eff_fps = 3
    step = max(1, int(round(fps / float(max(1, eff_fps)))))
    max_frame = int(max_seconds * fps) if max_seconds else None

    progress(0.02, f"Cargando modelo {model_name} + detector de balón por cuadrantes...")
    detector = VideoObjectDetector(model_name=model_name, frame_rate=eff_fps, enable_tiled_ball=True)
    classifier = TeamClassifier(home_color_hex=home_color, away_color_hex=away_color)
    homography = PitchHomography(frame_width=frame_w, frame_height=frame_h)
    ocr_reader = JerseyNumberReader(enabled=enable_ocr)
    spotter = EventSpotter()
    zonal = ZonalAnalyticsEngine(attack_direction=attack_direction)

    calibrated = False
    if calibration and len(calibration.get("src", [])) >= 4 and len(calibration.get("dst", [])) >= 4:
        homography.compute_homography(calibration["src"], calibration["dst"])
        calibrated = True
    else:
        warnings.append(
            "Posiciones 2D estimadas por perspectiva automática del césped (sin calibración manual de 4 puntos)."
        )

    if not _cuda_available():
        warnings.append(
            "Modo prueba rápida en CPU (yolov8n, 1 FPS, sin OCR de dorsales). Con GPU T4/Modal se activa precisión completa + lectura de dorsales."
        )
    elif enable_ocr and not ocr_reader.available:
        warnings.append("EasyOCR no está instalado en este entorno; los jugadores se agrupan por ID de seguimiento.")

    samples = []
    frame_idx = 0
    last_ball_px = None
    static_ball_streak = 0

    while True:
        ok, frame = cap.read()
        if not ok:
            break
        if max_frame is not None and frame_idx > max_frame:
            break

        if frame_idx % step == 0:
            timestamp = frame_idx / fps
            tracked, balls, pitch_bounds = detector.detect_and_track_frame(frame)
            if not calibrated and pitch_bounds:
                homography.update_pitch_bounds(pitch_bounds)

            players = []
            if len(tracked) > 0 and tracked.tracker_id is not None:
                for xyxy, track_id in zip(tracked.xyxy, tracked.tracker_id):
                    raw_tid = f"T{int(track_id)}"
                    px = float((xyxy[0] + xyxy[2]) * 0.5)
                    py = float(xyxy[3])
                    pitch_x, pitch_y = homography.project_point_to_pitch(px, py)

                    if ocr_reader.available:
                        ocr_reader.observe(raw_tid, frame, xyxy)

                    players.append(
                        {
                            "raw_id": raw_tid,
                            "track_num": int(track_id),
                            "color": classifier.extract_jersey_color(frame, xyxy),
                            "pitch_x": pitch_x,
                            "pitch_y": pitch_y,
                            "bbox_norm": [
                                round(float(xyxy[0]) / frame_w, 4),
                                round(float(xyxy[1]) / frame_h, 4),
                                round(float(xyxy[2] - xyxy[0]) / frame_w, 4),
                                round(float(xyxy[3] - xyxy[1]) / frame_h, 4),
                            ],
                        }
                    )

            ball = None
            if len(balls) > 0:
                best = int(np.argmax(balls.confidence)) if balls.confidence is not None else 0
                b = balls.xyxy[best]
                bx, by = float((b[0] + b[2]) * 0.5), float((b[1] + b[3]) * 0.5)
                # Filtrar objetos estáticos (conos/carteles) que YOLO confunde con un balón quieto > 6 s
                if last_ball_px is not None and math.hypot(bx - last_ball_px[0], by - last_ball_px[1]) < 3.0:
                    static_ball_streak += 1
                else:
                    static_ball_streak = 0
                last_ball_px = (bx, by)

                if static_ball_streak < eff_fps * 6:
                    b_px, b_py = homography.project_point_to_pitch(bx, by)
                    ball = {
                        "pitch_x": b_px,
                        "pitch_y": b_py,
                        "bbox_norm": [
                            round(float(b[0]) / frame_w, 4),
                            round(float(b[1]) / frame_h, 4),
                            round(max(0.008, float(b[2] - b[0]) / frame_w), 4),
                            round(max(0.012, float(b[3] - b[1]) / frame_h), 4),
                        ],
                    }

            samples.append({"t": timestamp, "players": players, "ball": ball})

            if total_frames and len(samples) % 25 == 0:
                pct = min(1.0, frame_idx / float(max_frame or total_frames))
                mins, secs = divmod(int(timestamp), 60)
                progress(
                    0.05 + 0.78 * pct,
                    f"Analizando en GPU ({mins:02d}:{secs:02d}) — {len(players)} jugadores en cuadro",
                )

        frame_idx += 1

    cap.release()

    if not samples:
        raise ValueError("El vídeo no contiene fotogramas procesables.")

    # 1. Suavizado e interpolación de huecos cortos del balón
    _smooth_and_interpolate_balls(samples)

    # 2. Clasificación de equipos guiada por los colores del usuario
    progress(0.85, f"Separando camisetas ({home_name} vs {away_name})...")
    all_colors = [p["color"] for s in samples for p in s["players"]]
    if len(all_colors) > 4500:
        idx = np.random.RandomState(42).choice(len(all_colors), 4500, replace=False)
        fit_colors = [all_colors[i] for i in idx]
    else:
        fit_colors = all_colors
    classifier.fit(fit_colors)
    if not classifier.is_fitted:
        warnings.append("Pocos jugadores detectados para K-Means; se usó comparación directa de colores.")

    votes = defaultdict(Counter)
    track_counts = Counter()
    track_xs = defaultdict(list)
    for s in samples:
        for p in s["players"]:
            rid = p["raw_id"]
            votes[rid][classifier.predict_team(p["color"])] += 1
            track_counts[rid] += 1
            track_xs[rid].append(p["pitch_x"])

    raw_team_of = {rid: c.most_common(1)[0][0] for rid, c in votes.items()}
    ocr_numbers = ocr_reader.all_numbers()

    # 2. Consolidar tracks que comparten el mismo dorsal confirmado por OCR
    canonical_of: Dict[str, dict] = {}
    used_fallback_num = {"home": set(), "away": set(), "referee": set()}
    for rid, num in ocr_numbers.items():
        t_label = raw_team_of.get(rid, "home")
        if t_label in ("home", "away"):
            used_fallback_num[t_label].add(num)

    # Ordenar tracks por frecuencia para asignar números legibles consistentes a los más activos
    next_slot = {"home": 1, "away": 1, "referee": 1}
    for rid, _cnt in track_counts.most_common():
        t_label = raw_team_of.get(rid, "home")
        prefix = "H" if t_label == "home" else ("A" if t_label == "away" else "R")
        ocr_num = ocr_numbers.get(rid)
        if ocr_num is not None and t_label in ("home", "away"):
            cid = f"{prefix}{ocr_num}"
            canonical_of[rid] = {
                "id": cid,
                "number": ocr_num,
                "name": f"Jugador #{ocr_num}",
                "team": t_label,
                "ocrVerified": True,
            }
        else:
            slot = next_slot[t_label]
            while slot in used_fallback_num[t_label]:
                slot += 1
            used_fallback_num[t_label].add(slot)
            next_slot[t_label] = slot + 1
            cid = f"{prefix}T{slot}"
            canonical_of[rid] = {
                "id": cid,
                "number": slot,
                "name": "Árbitro" if t_label == "referee" else f"Jugador {slot}",
                "team": t_label,
                "ocrVerified": False,
            }

    # 3. Detección automática de cambio de lado en el 2º tiempo (solo en vídeos largos >= 30 min)
    total_dur = duration or samples[-1]["t"]
    halftime_switch_sec: Optional[float] = None
    if total_dur >= 1800 and len(samples) >= 200:
        first_cut = int(len(samples) * 0.40)
        second_cut = int(len(samples) * 0.60)
        h1 = [p["pitch_x"] for s in samples[:first_cut] for p in s["players"] if canonical_of[p["raw_id"]]["team"] == "home"]
        a1 = [p["pitch_x"] for s in samples[:first_cut] for p in s["players"] if canonical_of[p["raw_id"]]["team"] == "away"]
        h2 = [p["pitch_x"] for s in samples[second_cut:] for p in s["players"] if canonical_of[p["raw_id"]]["team"] == "home"]
        a2 = [p["pitch_x"] for s in samples[second_cut:] for p in s["players"] if canonical_of[p["raw_id"]]["team"] == "away"]
        if h1 and a1 and h2 and a2:
            diff1 = float(np.median(h1) - np.median(a1))
            diff2 = float(np.median(h2) - np.median(a2))
            if (diff1 * diff2 < 0) and abs(diff1 - diff2) >= 8.0:
                halftime_switch_sec = round(total_dur * 0.50, 1)

    # 4. Velocidades, posesión, eventos y frames de tracking
    progress(0.91, "Calculando goles, recuperaciones, pérdidas por zona y radar 2D...")
    possession_frames = []
    prev_ball = None
    prev_t = None
    prev_player_pos = {}
    player_stats_acc = defaultdict(
        lambda: {
            "dist_m": 0.0,
            "top_speed": 0.0,
            "sprints": 0,
            "xs": [],
            "heat": [],
            "timestamps": [],
        }
    )
    team_possession_counts = Counter()
    candidate = None
    candidate_count = 0
    confirmed_player = None
    last_touch_player = None
    events = []

    export_stride = max(1, int(math.ceil(len(samples) / float(MAX_EXPORTED_FRAMES))))
    exported_frames = []

    for s_idx, s in enumerate(samples):
        t = s["t"]
        eff_dir = attack_direction
        if halftime_switch_sec is not None and t >= halftime_switch_sec:
            eff_dir = "right-to-left" if attack_direction == "left-to-right" else "left-to-right"

        frame_players_meta = []
        seen_cids = set()
        for p in s["players"]:
            meta = canonical_of[p["raw_id"]]
            cid = meta["id"]
            if cid in seen_cids:
                continue
            seen_cids.add(cid)

            px, py = p["pitch_x"], p["pitch_y"]
            speed_kmh = 0.0
            if cid in prev_player_pos:
                pt, ox, oy = prev_player_pos[cid]
                dt = t - pt
                if 0.05 < dt <= 2.5:
                    step_m = math.hypot(px - ox, py - oy)
                    raw_speed = (step_m / dt) * 3.6
                    if raw_speed <= 38.0:  # descartar saltos de cámara imposibles
                        speed_kmh = raw_speed
                        player_stats_acc[cid]["dist_m"] += step_m
                        if speed_kmh > player_stats_acc[cid]["top_speed"]:
                            player_stats_acc[cid]["top_speed"] = speed_kmh
                        if speed_kmh >= 24.0:
                            player_stats_acc[cid]["sprints"] += 1
            prev_player_pos[cid] = (t, px, py)

            acc = player_stats_acc[cid]
            acc["xs"].append(px)
            acc["timestamps"].append(t)
            if len(acc["heat"]) < 180 and s_idx % max(1, len(samples) // 180) == 0:
                acc["heat"].append({"x": round(px, 1), "y": round(py, 1), "intensity": 0.7})

            frame_players_meta.append(
                {
                    "id": cid,
                    "number": meta["number"],
                    "name": meta["name"],
                    "team": meta["team"],
                    "ocrVerified": meta["ocrVerified"],
                    "pitch_x": px,
                    "pitch_y": py,
                    "bbox_norm": p["bbox_norm"],
                    "speed_kmh": round(speed_kmh, 1),
                }
            )

        ball = s["ball"]
        ball_holder_id = None
        possession_team = "home"
        if ball is not None:
            if prev_ball is not None and prev_t is not None and t > prev_t:
                dist = math.hypot(ball["pitch_x"] - prev_ball["pitch_x"], ball["pitch_y"] - prev_ball["pitch_y"])
                raw_ball_kmh = (dist / (t - prev_t)) * 3.6
                ball["speed"] = min(135.0, raw_ball_kmh)
            else:
                ball["speed"] = 0.0

            nearest, nearest_d = None, 1e9
            for p in frame_players_meta:
                if p["team"] == "referee":
                    continue
                d = math.hypot(p["pitch_x"] - ball["pitch_x"], p["pitch_y"] - ball["pitch_y"])
                if d < nearest_d:
                    nearest, nearest_d = p, d

            if nearest is not None and nearest_d <= POSSESSION_RADIUS_M:
                ball_holder_id = nearest["id"]
                possession_team = nearest["team"]
                team_possession_counts[possession_team] += 1
                last_touch_player = nearest

                if candidate == nearest["id"]:
                    candidate_count += 1
                else:
                    candidate, candidate_count = nearest["id"], 1
                min_confirm = MIN_POSSESSION_SAMPLES if eff_fps >= 2 else 1
                if candidate_count >= min_confirm and candidate != confirmed_player:
                    confirmed_player = candidate
                    possession_frames.append(
                        {
                            "timestamp": t,
                            "player_id": nearest["id"],
                            "player_name": nearest["name"],
                            "player_number": nearest["number"],
                            "team": nearest["team"],
                            "pitch_x": nearest["pitch_x"],
                            "pitch_y": nearest["pitch_y"],
                        }
                    )

            foul = spotter.check_foul(prev_ball, ball, frame_players_meta, t)
            if foul:
                events.append(foul)
            goal_or_shot = spotter.check_goal_or_shot(
                prev_ball,
                ball,
                t,
                attack_direction=eff_dir,
                last_touch_player=last_touch_player,
            )
            if goal_or_shot:
                events.append(goal_or_shot)

            prev_ball, prev_t = ball, t

        # Exportar frame compacto para el Radar 2D + aro brillante en frontend
        if s_idx % export_stride == 0:
            active_ball = ball or prev_ball
            ball_payload = (
                {
                    "bbox": {
                        "x": active_ball["bbox_norm"][0],
                        "y": active_ball["bbox_norm"][1],
                        "width": active_ball["bbox_norm"][2],
                        "height": active_ball["bbox_norm"][3],
                    },
                    "pitchPos": {"x": round(active_ball["pitch_x"], 2), "y": round(active_ball["pitch_y"], 2)},
                    "speedKmh": round(float(active_ball.get("speed", 0.0)), 1),
                    "heightMeters": 0.4,
                    "isInPlay": ball is not None,
                }
                if active_ball
                else {
                    "bbox": {"x": 0.5, "y": 0.5, "width": 0.01, "height": 0.015},
                    "pitchPos": {"x": 52.5, "y": 34.0},
                    "speedKmh": 0.0,
                    "heightMeters": 0.0,
                    "isInPlay": False,
                }
            )

            bx_for_danger = ball_payload["pitchPos"]["x"]
            danger = int(min(100, max(10, abs(bx_for_danger - 52.5) * 1.8)))

            exported_frames.append(
                {
                    "frameIndex": len(exported_frames),
                    "timestamp": round(t, 2),
                    "players": [
                        {
                            "id": p["id"],
                            "number": p["number"],
                            "name": p["name"],
                            "team": p["team"],
                            "role": "REF" if p["team"] == "referee" else "MID",
                            "bbox": {
                                "x": p["bbox_norm"][0],
                                "y": p["bbox_norm"][1],
                                "width": p["bbox_norm"][2],
                                "height": p["bbox_norm"][3],
                            },
                            "pitchPos": {"x": round(p["pitch_x"], 2), "y": round(p["pitch_y"], 2)},
                            "speedKmh": p["speed_kmh"],
                            "hasBall": p["id"] == ball_holder_id,
                        }
                        for p in frame_players_meta
                    ],
                    "ball": ball_payload,
                    "possessionTeam": possession_team,
                    "dangerIndex": danger,
                }
            )

    zonal_events = zonal.analyze_possession_transitions(
        possession_frames,
        halftime_switch_sec=halftime_switch_sec,
    )
    events.extend(zonal_events)
    events.sort(key=lambda e: e.get("timestamp", 0))

    # 5. Construir plantilla detectada + momentos de aparición por jugador (estilo Veo)
    unique_players_meta = {}
    for meta in canonical_of.values():
        unique_players_meta[meta["id"]] = meta

    zonal_summary = zonal.summarize_by_player()
    event_counts_by_player = defaultdict(Counter)
    for ev in events:
        pid = ev.get("primaryPlayerId")
        if pid:
            event_counts_by_player[pid][ev.get("type", "")] += 1

    # Priorizar jugadores con OCR confirmado + los tracks más presentes por equipo (máx 24 por equipo)
    candidates_by_team = defaultdict(list)
    for cid, meta in unique_players_meta.items():
        if meta["team"] not in ("home", "away"):
            continue
        acc = player_stats_acc[cid]
        if len(acc["timestamps"]) < 2 and not meta["ocrVerified"]:
            continue
        candidates_by_team[meta["team"]].append((meta["ocrVerified"], len(acc["timestamps"]), cid, meta))

    players_out = []
    appearances_out = []
    for team_key in ("home", "away"):
        ranked = sorted(candidates_by_team[team_key], key=lambda item: (item[0], item[1]), reverse=True)[:24]
        ranked.sort(key=lambda item: item[3]["number"])
        for _ocr, _cnt, cid, meta in ranked:
            acc = player_stats_acc[cid]
            avg_x = float(np.mean(acc["xs"])) if acc["xs"] else 52.5
            role = _infer_role(avg_x, team_key, attack_direction)
            moments, total_seen = _build_appearance_moments(acc["timestamps"])
            ev_c = event_counts_by_player[cid]
            z_rec = sum(zonal_summary.get(cid, {}).get("recuperaciones", {}).values())
            z_loss = sum(zonal_summary.get(cid, {}).get("perdidas", {}).values())
            goals = ev_c["GOAL"]
            shots = ev_c["SHOT_ON_TARGET"] + ev_c["SHOT_OFF_TARGET"] + goals

            players_out.append(
                {
                    "id": cid,
                    "number": meta["number"],
                    "name": meta["name"],
                    "team": team_key,
                    "role": role,
                    "ocrVerified": meta["ocrVerified"],
                    "totalDistanceKm": round(acc["dist_m"] / 1000.0, 2),
                    "topSpeedKmh": round(acc["top_speed"], 1),
                    "sprintsCount": acc["sprints"],
                    "passesCompleted": ev_c["LONG_PASS"] + ev_c["GOOD_CROSS"],
                    "passesAttempted": ev_c["LONG_PASS"] + ev_c["GOOD_CROSS"] + ev_c["BAD_CROSS"],
                    "turnovers": z_loss,
                    "interceptions": z_rec,
                    "foulsCommitted": ev_c["FOUL"],
                    "foulsDrawn": 0,
                    "shots": shots,
                    "goals": goals,
                    "rating": round(min(9.8, max(5.5, 6.8 + goals * 1.1 + z_rec * 0.15 - z_loss * 0.12)), 1),
                    "heatPoints": acc["heat"],
                }
            )
            appearances_out.append(
                {
                    "playerId": cid,
                    "number": meta["number"],
                    "name": meta["name"],
                    "team": team_key,
                    "ocrVerified": meta["ocrVerified"],
                    "totalSeconds": total_seen,
                    "moments": moments,
                }
            )

    tot_poss = team_possession_counts["home"] + team_possession_counts["away"]
    home_poss = int(round(team_possession_counts["home"] / float(tot_poss) * 100)) if tot_poss > 0 else 50
    away_poss = 100 - home_poss
    home_goals = sum(1 for e in events if e.get("type") == "GOAL" and e.get("team") == "home")
    away_goals = sum(1 for e in events if e.get("type") == "GOAL" and e.get("team") == "away")
    home_sot = sum(1 for e in events if e.get("type") == "SHOT_ON_TARGET" and e.get("team") == "home")
    away_sot = sum(1 for e in events if e.get("type") == "SHOT_ON_TARGET" and e.get("team") == "away")
    home_soff = sum(1 for e in events if e.get("type") == "SHOT_OFF_TARGET" and e.get("team") == "home")
    away_soff = sum(1 for e in events if e.get("type") == "SHOT_OFF_TARGET" and e.get("team") == "away")
    home_xg = round(home_goals * 0.42 + home_sot * 0.18 + home_soff * 0.06, 2)
    away_xg = round(away_goals * 0.42 + away_sot * 0.18 + away_soff * 0.06, 2)
    home_fouls = sum(1 for e in events if e.get("type") == "FOUL" and e.get("team") == "home")
    away_fouls = sum(1 for e in events if e.get("type") == "FOUL" and e.get("team") == "away")

    gpu_meta = _gpu_info()
    result = {
        "matchTitle": f"{home_name} vs {away_name}",
        "durationSeconds": round(total_dur, 2),
        "events": events,
        "frames": exported_frames,
        "playerAppearances": appearances_out,
        "playerZonalSummary": zonal_summary,
        "players": players_out,
        "teamStats": {
            "home": {
                "name": home_name,
                "primaryColor": home_color,
                "score": home_goals,
                "possessionPercent": home_poss,
                "expectedGoalsXG": home_xg,
                "totalShots": home_goals + home_sot + home_soff,
                "shotsOnTarget": home_goals + home_sot,
                "fouls": home_fouls,
            },
            "away": {
                "name": away_name,
                "primaryColor": away_color,
                "score": away_goals,
                "possessionPercent": away_poss,
                "expectedGoalsXG": away_xg,
                "totalShots": away_goals + away_sot + away_soff,
                "shotsOnTarget": away_goals + away_sot,
                "fouls": away_fouls,
            },
        },
        "meta": {
            "processedSamples": len(samples),
            "exportedFrames": len(exported_frames),
            "sampleFps": eff_fps,
            "gpu": gpu_meta["gpu"],
            "gpuName": gpu_meta["gpuName"],
            "vramGb": gpu_meta["vramGb"],
            "homographyCalibrated": calibrated,
            "ocrEnabled": ocr_reader.available,
            "ocrDetectedPlayers": len(set(ocr_numbers.values())),
            "halftimeSwitchSeconds": halftime_switch_sec,
            "model": model_name,
        },
        "warnings": warnings,
    }

    if output_json_path:
        with open(output_json_path, "w", encoding="utf-8") as f:
            json.dump(result, f, indent=2, ensure_ascii=False, default=float)
        print("[OK] Datos guardados en: {}".format(output_json_path))

    progress(1.0, "Análisis GPU completado")
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="CamiLytics AI Video Analysis Pipeline")
    parser.add_argument("--video", type=str, required=True, help="Ruta al archivo MP4 o URL RTSP/HTTP")
    parser.add_argument("--output", type=str, default="match_data.json", help="Ruta del JSON de salida")
    parser.add_argument("--max-seconds", type=float, default=None, help="Procesar solo los primeros N segundos")
    parser.add_argument("--model", type=str, default="yolov8m.pt", help="Modelo YOLO (yolov8m.pt recomendado en T4)")
    parser.add_argument("--home-name", type=str, default="Mi Equipo")
    parser.add_argument("--away-name", type=str, default="Equipo Rival")
    parser.add_argument("--home-color", type=str, default="#DC2626")
    parser.add_argument("--away-color", type=str, default="#38BDF8")
    parser.add_argument("--attack-direction", type=str, default="left-to-right")
    parser.add_argument("--no-ocr", action="store_true")
    args = parser.parse_args()

    process_match_video(
        args.video,
        args.output,
        progress_cb=lambda p, m: print("[{:3d}%] {}".format(int(p * 100), m)),
        max_seconds=args.max_seconds,
        model_name=args.model,
        home_name=args.home_name,
        away_name=args.away_name,
        home_color=args.home_color,
        away_color=args.away_color,
        attack_direction=args.attack_direction,
        enable_ocr=not args.no_ocr,
    )
