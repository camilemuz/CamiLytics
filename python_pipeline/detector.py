"""
Módulo de Detección y Seguimiento Multi-Objetivo con YOLOv8 y ByteTrack.
Rastrea continuamente a los 22 jugadores, árbitros y el balón en cada fotograma.
"""

from ultralytics import YOLO
import supervision as sv
import numpy as np

class VideoObjectDetector:
    def __init__(self, model_name="yolov8x.pt"):
        # Cargar modelo YOLOv8 de Ultralytics (o modelo fine-tuned en fútbol)
        self.model = YOLO(model_name)
        # Inicializar rastreador ByteTrack de Roboflow Supervision
        self.tracker = sv.ByteTrack(track_thresh=0.25, track_buffer=30, match_thresh=0.8)

    def detect_and_track_frame(self, frame):
        """
        Ejecuta inferencia de detección y asocia IDs únicos de tracking continuo.
        """
        results = self.model(frame, verbose=False)[0]
        detections = sv.Detections.from_ultralytics(results)
        
        # Filtrar clases relevantes de COCO: 0 = Persona (Jugadores/Árbitros), 32 = Balón de deportes
        players_mask = detections.class_id == 0
        ball_mask = detections.class_id == 32

        player_detections = detections[players_mask]
        ball_detections = detections[ball_mask]

        # Aplicar ByteTrack para mantener identificadores de jugador estables
        tracked_players = self.tracker.update_with_detections(player_detections)

        return tracked_players, ball_detections
