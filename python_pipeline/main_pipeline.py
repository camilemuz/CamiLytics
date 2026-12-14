"""
Pipeline Principal de Procesamiento Offline de Vídeo para CamiLytics AI.
Ejecuta la ingesta de vídeo, detección con YOLOv8, ByteTrack, homografía y exportación JSON.

Uso:
    python main_pipeline.py --video partido.mp4 --output match_data.json
"""

import argparse
import json
import cv2
from tqdm import tqdm
from detector import VideoObjectDetector
from team_classifier import TeamClassifier
from homography import PitchHomography
from event_spotter import EventSpotter

def process_match_video(video_source, output_json_path):
    is_stream = str(video_source).startswith(("rtsp://", "rtmp://", "http://", "https://"))
    if is_stream:
        print(f"[*] Conectando a transmisión de vídeo EN VIVO: {video_source}")
    else:
        print(f"[*] Procesando archivo de vídeo local: {video_source}")
    
    cap = cv2.VideoCapture(video_source)
    fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)) if not is_stream else 0

    
    detector = VideoObjectDetector()
    classifier = TeamClassifier()
    homography = PitchHomography()
    spotter = EventSpotter()

    frames_data = []
    events_detected = []
    
    prev_ball = None
    frame_idx = 0

    pbar = tqdm(total=total_frames, desc="Procesando fotogramas")

    while cap.isOpened():
        ret, frame = cap.read()
        if not ret:
            break

        timestamp = frame_idx / fps

        # Procesar a 5 FPS para acelerar el procesamiento de 90 minutos
        if frame_idx % int(fps / 5) == 0:
            players_tracked, ball_detections = detector.detect_and_track_frame(frame)
            
            # Extraer jugadores
            current_players = []
            if len(players_tracked) > 0:
                for xyxy, track_id in zip(players_tracked.xyxy, players_tracked.tracker_id):
                    px = (xyxy[0] + xyxy[2]) / 2.0
                    py = xyxy[3]
                    pitch_x, pitch_y = homography.project_point_to_pitch(px, py)
                    
                    current_players.append({
                        'id': f'P{track_id}',
                        'number': int(track_id % 99) + 1,
                        'name': f'Jugador {track_id}',
                        'team': 'home' if track_id % 2 == 0 else 'away',
                        'pitch_x': pitch_x,
                        'pitch_y': pitch_y,
                        'bbox': [float(xyxy[0]), float(xyxy[1]), float(xyxy[2] - xyxy[0]), float(xyxy[3] - xyxy[1])]
                    })

            # Extraer balón
            curr_ball = None
            if len(ball_detections) > 0:
                b_xyxy = ball_detections.xyxy[0]
                bx = (b_xyxy[0] + b_xyxy[2]) / 2.0
                by = (b_xyxy[1] + b_xyxy[3]) / 2.0
                b_pitch_x, b_pitch_y = homography.project_point_to_pitch(bx, by)
                curr_ball = {
                    'pitch_x': b_pitch_x,
                    'pitch_y': b_pitch_y,
                    'speed': 25.0
                }

            # Detección de Faltas
            foul = spotter.check_foul(prev_ball, curr_ball, current_players, timestamp)
            if foul:
                events_detected.append(foul)

            # Detección de Goles
            goal = spotter.check_goal(curr_ball, timestamp)
            if goal:
                events_detected.append(goal)

            prev_ball = curr_ball

        frame_idx += 1
        pbar.update(1)

    cap.release()
    pbar.close()

    result = {
        'matchTitle': 'Partido Procesado con CamiLytics AI',
        'durationSeconds': total_frames / fps,
        'events': events_detected
    }

    with open(output_json_path, 'w', encoding='utf-8') as f:
        json.dump(result, f, indent=2, ensure_ascii=False)

    print(f"[✔] Procesamiento completado. Datos guardados en: {output_json_path}")

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description="CamiLytics AI Video Analysis Pipeline")
    parser.add_argument("--video", type=str, default="demo.mp4", help="Ruta al archivo MP4")
    parser.add_argument("--output", type=str, default="match_data.json", help="Ruta del JSON de salida")
    args = parser.parse_args()

    print("[*] Pipeline CamiLytics AI listo.")
