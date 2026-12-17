"""
Módulo de Detección y Seguimiento Multi-Objetivo con YOLOv8 y ByteTrack.
Rastrea continuamente a los 22 jugadores, árbitros y el balón en cada fotograma,
filtrando público/banquillos fuera del césped.
"""

import cv2
import numpy as np
import supervision as sv
from ultralytics import YOLO


def _create_bytetrack(frame_rate: int = 3):
    """Compatible con supervision 0.18 hasta 0.26+."""
    try:
        return sv.ByteTrack(
            track_activation_threshold=0.25,
            lost_track_buffer=max(30, frame_rate * 8),
            minimum_matching_threshold=0.8,
            frame_rate=frame_rate,
        )
    except TypeError:
        return sv.ByteTrack(track_thresh=0.25, track_buffer=max(30, frame_rate * 8), match_thresh=0.8)


def compute_pitch_mask(frame: np.ndarray):
    """
    Estima la máscara del césped (incluyendo césped verde, amarillento o gastado)
    para descartar espectadores, edificios o vallas fuera de la cancha.
    Devuelve (mask_uint8, bounds_dict) o (None, None) si el plano es demasiado cerrado.
    """
    h, w = frame.shape[:2]
    scale = 320.0 / float(max(w, 1))
    small_w = max(64, int(w * scale))
    small_h = max(36, int(h * scale))
    small = cv2.resize(frame, (small_w, small_h), interpolation=cv2.INTER_AREA)

    hsv = cv2.cvtColor(small, cv2.COLOR_BGR2HSV)
    # Rango amplio de césped natural/sintético (verde vivo a verde oliva/seco)
    lower = np.array([20, 22, 35], dtype=np.uint8)
    upper = np.array([96, 255, 255], dtype=np.uint8)
    mask = cv2.inRange(hsv, lower, upper)

    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel)
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))

    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not contours:
        return None, None

    largest = max(contours, key=cv2.contourArea)
    area_ratio = cv2.contourArea(largest) / float(small_w * small_h)
    if area_ratio < 0.14:
        return None, None

    hull = cv2.convexHull(largest)
    hull_mask = np.zeros((small_h, small_w), dtype=np.uint8)
    cv2.drawContours(hull_mask, [hull], -1, 255, thickness=-1)
    # Dilatar un poco para no cortar jugadores pegados a la línea de banda
    hull_mask = cv2.dilate(hull_mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13)))

    ys, xs = np.where(hull_mask > 0)
    if len(ys) == 0:
        return None, None

    bounds = {
        "y_top": float(ys.min()) / float(small_h) * h,
        "y_bottom": float(ys.max()) / float(small_h) * h,
        "x_left": float(xs.min()) / float(small_w) * w,
        "x_right": float(xs.max()) / float(small_w) * w,
    }
    full_mask = cv2.resize(hull_mask, (w, h), interpolation=cv2.INTER_NEAREST)
    return full_mask, bounds


class VideoObjectDetector:
    def __init__(self, model_name: str = "yolov8m.pt", frame_rate: int = 3):
        self.model_name = model_name
        self.model = YOLO(model_name)
        self.tracker = _create_bytetrack(frame_rate=frame_rate)
        self.imgsz = 1280 if self._has_cuda() else 640
        self._cached_mask = None
        self._cached_bounds = None
        self._mask_counter = 0

    @staticmethod
    def _has_cuda() -> bool:
        try:
            import torch

            return bool(torch.cuda.is_available())
        except Exception:
            return False

    def detect_and_track_frame(self, frame: np.ndarray):
        """
        Ejecuta YOLOv8 + ByteTrack y devuelve:
          (tracked_players, ball_detections, pitch_bounds)
        """
        h, w = frame.shape[:2]

        # Recalcular máscara de césped cada 8 muestras (ahorra tiempo en cámara móvil)
        if self._mask_counter % 8 == 0 or self._cached_mask is None:
            mask, bounds = compute_pitch_mask(frame)
            if mask is not None:
                self._cached_mask = mask
                self._cached_bounds = bounds
        self._mask_counter += 1

        results = self.model(
            frame,
            conf=0.12,
            iou=0.5,
            imgsz=self.imgsz,
            classes=[0, 32],
            verbose=False,
        )[0]
        detections = sv.Detections.from_ultralytics(results)

        if len(detections) == 0:
            empty = sv.Detections.empty()
            return self.tracker.update_with_detections(empty), empty, self._cached_bounds

        confs = detections.confidence if detections.confidence is not None else np.ones(len(detections))
        players_mask = (detections.class_id == 0) & (confs >= 0.28)
        ball_mask = (detections.class_id == 32) & (confs >= 0.12)

        player_detections = detections[players_mask]
        ball_detections = detections[ball_mask]

        # Filtrar personas fuera del césped (público, técnicos) o cajas gigantes en primer plano
        if len(player_detections) > 0 and self._cached_mask is not None:
            keep = []
            for xyxy in player_detections.xyxy:
                cx = int(np.clip((xyxy[0] + xyxy[2]) * 0.5, 0, w - 1))
                foot_y = int(np.clip(xyxy[3], 0, h - 1))
                box_h = float(xyxy[3] - xyxy[1])
                box_w = float(xyxy[2] - xyxy[0])
                on_pitch = self._cached_mask[foot_y, cx] > 0
                reasonable_size = (0.015 * h <= box_h <= 0.45 * h) and (box_w <= 0.25 * w)
                keep.append(on_pitch and reasonable_size)
            keep_arr = np.array(keep, dtype=bool)
            if keep_arr.any():
                player_detections = player_detections[keep_arr]

        # Filtrar falsos positivos de balón fuera del césped o demasiado grandes
        if len(ball_detections) > 0:
            keep_b = []
            for xyxy in ball_detections.xyxy:
                bw = float(xyxy[2] - xyxy[0])
                bh = float(xyxy[3] - xyxy[1])
                cx = int(np.clip((xyxy[0] + xyxy[2]) * 0.5, 0, w - 1))
                cy = int(np.clip((xyxy[1] + xyxy[3]) * 0.5, 0, h - 1))
                size_ok = bw <= 0.06 * w and bh <= 0.08 * h
                in_field = True
                if self._cached_mask is not None:
                    # Permitir balón alto sobre el césped (hasta 22% arriba del borde superior)
                    y_top = self._cached_bounds["y_top"] if self._cached_bounds else 0
                    in_field = (self._cached_mask[cy, cx] > 0) or (cy >= max(0, y_top - 0.22 * h))
                keep_b.append(size_ok and in_field)
            ball_detections = ball_detections[np.array(keep_b, dtype=bool)]

        tracked_players = self.tracker.update_with_detections(player_detections)
        return tracked_players, ball_detections, self._cached_bounds
