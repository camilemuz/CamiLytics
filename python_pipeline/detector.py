"""
Módulo de Detección y Seguimiento Multi-Objetivo con YOLOv8 + Tracker Húngaro (IoU + Velocidad)
+ Detección de Balón Pequeño por Cuadrantes (técnica SAHI / roboflow-sports para cámaras Veo).
Sin dependencia de supervision.ByteTrack (inmune a cambios de versión en Google Colab / Modal).
"""

from dataclasses import dataclass
from typing import Optional

import cv2
import numpy as np
from scipy.optimize import linear_sum_assignment
from ultralytics import YOLO


@dataclass
class DetectionBatch:
    xyxy: np.ndarray
    confidence: np.ndarray
    tracker_id: Optional[np.ndarray] = None

    def __len__(self) -> int:
        return int(len(self.xyxy))


def _empty_batch() -> DetectionBatch:
    return DetectionBatch(
        xyxy=np.zeros((0, 4), dtype=np.float32),
        confidence=np.zeros((0,), dtype=np.float32),
        tracker_id=np.zeros((0,), dtype=np.int32),
    )


def _iou_matrix(boxes_a: np.ndarray, boxes_b: np.ndarray) -> np.ndarray:
    """Calcula matriz IoU entre N cajas A y M cajas B en formato [x1, y1, x2, y2]."""
    if len(boxes_a) == 0 or len(boxes_b) == 0:
        return np.zeros((len(boxes_a), len(boxes_b)), dtype=np.float32)

    a = boxes_a[:, None, :]
    b = boxes_b[None, :, :]
    xx1 = np.maximum(a[..., 0], b[..., 0])
    yy1 = np.maximum(a[..., 1], b[..., 1])
    xx2 = np.minimum(a[..., 2], b[..., 2])
    yy2 = np.minimum(a[..., 3], b[..., 3])
    inter = np.maximum(0.0, xx2 - xx1) * np.maximum(0.0, yy2 - yy1)

    area_a = np.maximum(0.0, a[..., 2] - a[..., 0]) * np.maximum(0.0, a[..., 3] - a[..., 1])
    area_b = np.maximum(0.0, b[..., 2] - b[..., 0]) * np.maximum(0.0, b[..., 3] - b[..., 1])
    union = np.maximum(1e-6, area_a + area_b - inter)
    return (inter / union).astype(np.float32)


class VelocityIoUTracker:
    """
    Tracker multi-objeto estilo ByteTrack (predicción de velocidad constante +
    asignación Húngara por IoU y proximidad de pies) implementado en NumPy/SciPy puro.
    """

    def __init__(self, max_lost: int = 24, max_dist_factor: float = 2.6):
        self.max_lost = max(6, int(max_lost))
        self.max_dist_factor = float(max_dist_factor)
        self._next_id = 1
        self._tracks = {}  # tid -> {bbox, vel, lost}

    def update(self, xyxy: np.ndarray, conf: np.ndarray) -> DetectionBatch:
        if len(xyxy) == 0:
            for tid in list(self._tracks.keys()):
                self._tracks[tid]["lost"] += 1
                self._tracks[tid]["bbox"] = self._tracks[tid]["bbox"] + self._tracks[tid]["vel"] * 0.5
                if self._tracks[tid]["lost"] > self.max_lost:
                    del self._tracks[tid]
            return _empty_batch()

        xyxy = np.asarray(xyxy, dtype=np.float32)
        conf = np.asarray(conf, dtype=np.float32)

        if not self._tracks:
            assigned_ids = np.zeros(len(xyxy), dtype=np.int32)
            for i in range(len(xyxy)):
                tid = self._next_id
                self._next_id += 1
                self._tracks[tid] = {
                    "bbox": xyxy[i].copy(),
                    "vel": np.zeros(4, dtype=np.float32),
                    "lost": 0,
                }
                assigned_ids[i] = tid
            return DetectionBatch(xyxy=xyxy, confidence=conf, tracker_id=assigned_ids)

        track_ids = list(self._tracks.keys())
        pred_boxes = np.array(
            [self._tracks[tid]["bbox"] + self._tracks[tid]["vel"] * 0.65 for tid in track_ids],
            dtype=np.float32,
        )

        iou = _iou_matrix(pred_boxes, xyxy)

        t_cx = (pred_boxes[:, 0] + pred_boxes[:, 2]) * 0.5
        t_fy = pred_boxes[:, 3]
        t_h = np.maximum(16.0, pred_boxes[:, 3] - pred_boxes[:, 1])

        d_cx = (xyxy[:, 0] + xyxy[:, 2]) * 0.5
        d_fy = xyxy[:, 3]
        dist = np.hypot(t_cx[:, None] - d_cx[None, :], t_fy[:, None] - d_fy[None, :])
        norm_dist = dist / t_h[:, None]

        cost = (1.0 - iou) * 0.65 + np.minimum(norm_dist / self.max_dist_factor, 1.5) * 0.35
        row_ind, col_ind = linear_sum_assignment(cost)

        assigned_ids = np.full(len(xyxy), -1, dtype=np.int32)
        matched_tracks = set()
        matched_dets = set()

        for r, c in zip(row_ind, col_ind):
            if iou[r, c] >= 0.08 or norm_dist[r, c] <= self.max_dist_factor:
                tid = track_ids[r]
                old_box = self._tracks[tid]["bbox"]
                new_box = xyxy[c]
                vel = 0.6 * self._tracks[tid]["vel"] + 0.4 * (new_box - old_box)
                self._tracks[tid] = {"bbox": new_box.copy(), "vel": vel, "lost": 0}
                assigned_ids[c] = tid
                matched_tracks.add(tid)
                matched_dets.add(c)

        for tid in track_ids:
            if tid not in matched_tracks:
                self._tracks[tid]["lost"] += 1
                self._tracks[tid]["bbox"] = self._tracks[tid]["bbox"] + self._tracks[tid]["vel"] * 0.4
                if self._tracks[tid]["lost"] > self.max_lost:
                    del self._tracks[tid]

        for c in range(len(xyxy)):
            if c not in matched_dets:
                tid = self._next_id
                self._next_id += 1
                self._tracks[tid] = {
                    "bbox": xyxy[c].copy(),
                    "vel": np.zeros(4, dtype=np.float32),
                    "lost": 0,
                }
                assigned_ids[c] = tid

        return DetectionBatch(xyxy=xyxy, confidence=conf, tracker_id=assigned_ids)


def compute_pitch_mask(frame: np.ndarray):
    """
    Estima la máscara del césped (verde natural, oliva o ligeramente seco)
    para descartar espectadores, edificios o público detrás de la malla.
    """
    h, w = frame.shape[:2]
    scale = 320.0 / float(max(w, 1))
    small_w = max(64, int(w * scale))
    small_h = max(36, int(h * scale))
    small = cv2.resize(frame, (small_w, small_h), interpolation=cv2.INTER_AREA)

    hsv = cv2.cvtColor(small, cv2.COLOR_BGR2HSV)
    lower = np.array([21, 24, 38], dtype=np.uint8)
    upper = np.array([95, 255, 255], dtype=np.uint8)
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
    # Dilatación ajustada para incluir banda pero excluir gente caminando detrás de la reja
    hull_mask = cv2.dilate(hull_mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)))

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
    def __init__(self, model_name: str = "yolov8m.pt", frame_rate: int = 5, enable_tiled_ball: bool = True):
        self.model_name = model_name
        self.model = YOLO(model_name)
        self.has_cuda = self._has_cuda()
        self.tracker = VelocityIoUTracker(max_lost=max(18, frame_rate * 5))
        self.imgsz = 1280 if self.has_cuda else 640
        self.enable_tiled_ball = bool(enable_tiled_ball)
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

    def _filter_ball_boxes(self, b_xyxy: np.ndarray, b_conf: np.ndarray, w: int, h: int):
        if len(b_xyxy) == 0:
            return np.zeros((0, 4), dtype=np.float32), np.zeros((0,), dtype=np.float32)
        keep_b = []
        for box in b_xyxy:
            bw = float(box[2] - box[0])
            bh = float(box[3] - box[1])
            cx = int(np.clip((box[0] + box[2]) * 0.5, 0, w - 1))
            cy = int(np.clip((box[1] + box[3]) * 0.5, 0, h - 1))
            # El balón es aproximadamente cuadrado y pequeño
            aspect = bw / max(1.0, bh)
            size_ok = (bw <= 0.045 * w) and (bh <= 0.065 * h) and (0.45 <= aspect <= 2.1)
            in_field = True
            if self._cached_mask is not None:
                y_top = self._cached_bounds["y_top"] if self._cached_bounds else 0
                in_field = (self._cached_mask[cy, cx] > 0) or (cy >= max(0, y_top - 0.18 * h))
            keep_b.append(size_ok and in_field)
        keep_arr = np.array(keep_b, dtype=bool)
        return b_xyxy[keep_arr], b_conf[keep_arr]

    def _detect_ball_tiled(self, frame: np.ndarray, w: int, h: int):
        """
        Detección de balón pequeño por cuadrantes superpuestos sobre el césped (estilo roboflow/sports).
        Duplica el tamaño efectivo del balón (de ~6px a ~15px) para verlo en cámaras panorámicas Veo.
        """
        if self._cached_bounds:
            y1 = max(0, int(self._cached_bounds["y_top"] - 0.10 * h))
            y2 = min(h, int(self._cached_bounds["y_bottom"] + 0.02 * h))
        else:
            y1, y2 = int(h * 0.18), h

        if y2 - y1 < 80:
            y1, y2 = 0, h

        # 3 cuadrantes en GPU (en un solo batch ultrarrápido), 2 en CPU
        slices = (
            [(0.0, 0.42), (0.29, 0.71), (0.58, 1.0)]
            if self.has_cuda
            else [(0.0, 0.56), (0.44, 1.0)]
        )
        crops = []
        offsets = []
        for fx1, fx2 in slices:
            x1 = max(0, int(w * fx1))
            x2 = min(w, int(w * fx2))
            if x2 - x1 >= 100:
                crops.append(frame[y1:y2, x1:x2])
                offsets.append((x1, y1))

        if not crops:
            return np.zeros((0, 4), dtype=np.float32), np.zeros((0,), dtype=np.float32)

        batch_results = self.model(
            crops,
            conf=0.09,
            iou=0.45,
            imgsz=640,
            classes=[32],
            verbose=False,
        )

        found_boxes = []
        found_confs = []
        for res, (ox, oy) in zip(batch_results, offsets):
            boxes = res.boxes
            if boxes is None or len(boxes) == 0:
                continue
            xyxy = boxes.xyxy.cpu().numpy().astype(np.float32)
            confs = boxes.conf.cpu().numpy().astype(np.float32)
            xyxy[:, [0, 2]] += float(ox)
            xyxy[:, [1, 3]] += float(oy)
            found_boxes.append(xyxy)
            found_confs.append(confs)

        if not found_boxes:
            return np.zeros((0, 4), dtype=np.float32), np.zeros((0,), dtype=np.float32)

        all_xyxy = np.concatenate(found_boxes, axis=0)
        all_conf = np.concatenate(found_confs, axis=0)
        return self._filter_ball_boxes(all_xyxy, all_conf, w, h)

    def detect_and_track_frame(self, frame: np.ndarray):
        """
        Ejecuta YOLOv8 + detección de balón por cuadrantes + VelocityIoUTracker.
        Devuelve: (tracked_players: DetectionBatch, ball_detections: DetectionBatch, pitch_bounds)
        """
        h, w = frame.shape[:2]

        if self._mask_counter % 8 == 0 or self._cached_mask is None:
            mask, bounds = compute_pitch_mask(frame)
            if mask is not None:
                self._cached_mask = mask
                self._cached_bounds = bounds
        self._mask_counter += 1

        results = self.model(
            frame,
            conf=0.10,
            iou=0.5,
            imgsz=self.imgsz,
            classes=[0, 32],
            verbose=False,
        )[0]

        boxes = results.boxes
        if boxes is None or len(boxes) == 0:
            empty = _empty_batch()
            b_xyxy, b_conf = (
                self._detect_ball_tiled(frame, w, h)
                if self.enable_tiled_ball
                else (empty.xyxy, empty.confidence)
            )
            return (
                self.tracker.update(empty.xyxy, empty.confidence),
                DetectionBatch(xyxy=b_xyxy, confidence=b_conf),
                self._cached_bounds,
            )

        xyxy = boxes.xyxy.cpu().numpy().astype(np.float32)
        confs = boxes.conf.cpu().numpy().astype(np.float32)
        cls_ids = boxes.cls.cpu().numpy().astype(np.int32)

        players_mask = (cls_ids == 0) & (confs >= 0.28)
        ball_mask = (cls_ids == 32) & (confs >= 0.10)

        p_xyxy, p_conf = xyxy[players_mask], confs[players_mask]
        b_xyxy, b_conf = self._filter_ball_boxes(xyxy[ball_mask], confs[ball_mask], w, h)

        # Filtrar personas fuera del césped (público detrás de la reja, técnicos)
        if len(p_xyxy) > 0 and self._cached_mask is not None:
            keep = []
            for box in p_xyxy:
                cx = int(np.clip((box[0] + box[2]) * 0.5, 0, w - 1))
                foot_y = int(np.clip(box[3], 0, h - 1))
                box_h = float(box[3] - box[1])
                box_w = float(box[2] - box[0])
                on_pitch = self._cached_mask[foot_y, cx] > 0
                reasonable_size = (0.015 * h <= box_h <= 0.45 * h) and (box_w <= 0.25 * w)
                keep.append(on_pitch and reasonable_size)
            keep_arr = np.array(keep, dtype=bool)
            if keep_arr.any():
                p_xyxy = p_xyxy[keep_arr]
                p_conf = p_conf[keep_arr]

        # Si el pase completo no vio el balón con alta confianza, buscar con zoom en cuadrantes del césped
        need_tiled = self.enable_tiled_ball and (len(b_conf) == 0 or float(np.max(b_conf)) < 0.26)
        if need_tiled:
            t_xyxy, t_conf = self._detect_ball_tiled(frame, w, h)
            if len(t_xyxy) > 0:
                b_xyxy = np.concatenate([b_xyxy, t_xyxy], axis=0) if len(b_xyxy) else t_xyxy
                b_conf = np.concatenate([b_conf, t_conf], axis=0) if len(b_conf) else t_conf

        tracked_players = self.tracker.update(p_xyxy, p_conf)
        ball_batch = DetectionBatch(xyxy=b_xyxy, confidence=b_conf)
        return tracked_players, ball_batch, self._cached_bounds
