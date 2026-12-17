"""
Módulo de Calibración de Campo y Matriz de Homografía 2D.
Proyecta coordenadas de imagen (píxeles de cámara con perspectiva) a metros reales en el plano 2D (105m x 68m).
Soporta calibración exacta (4 puntos) o proyección trapezoidal automática usando los bordes reales del césped.
"""

import cv2
import numpy as np


class PitchHomography:
    def __init__(self, frame_width: int = 1280, frame_height: int = 720):
        self.pitch_length = 105.0
        self.pitch_width = 68.0
        self.frame_width = max(1.0, float(frame_width))
        self.frame_height = max(1.0, float(frame_height))
        self.H_matrix = None
        self.pitch_bounds = None

    def set_frame_size(self, width: int, height: int):
        self.frame_width = max(1.0, float(width))
        self.frame_height = max(1.0, float(height))

    def update_pitch_bounds(self, bounds):
        """Suaviza los límites del césped detectados automáticamente en el fotograma."""
        if not bounds:
            return
        if self.pitch_bounds is None:
            self.pitch_bounds = dict(bounds)
        else:
            alpha = 0.25
            for k in ("y_top", "y_bottom", "x_left", "x_right"):
                self.pitch_bounds[k] = (1.0 - alpha) * self.pitch_bounds[k] + alpha * float(bounds[k])

    def compute_homography(self, src_pts_pixels, dst_pts_meters):
        """
        Calcula la matriz de transformación proyectiva H (3x3) a partir de 4 o más puntos de correspondencia.
        """
        src = np.array(src_pts_pixels, dtype=np.float32)
        dst = np.array(dst_pts_meters, dtype=np.float32)
        self.H_matrix, _ = cv2.findHomography(src, dst)
        return self.H_matrix

    def project_point_to_pitch(self, px: float, py: float):
        """
        Transforma un punto en píxeles del vídeo a metros reales en el campo (x: 0..105, y: 0..68).
        """
        if self.H_matrix is not None:
            pt = np.array([[[px, py]]], dtype=np.float32)
            projected = cv2.perspectiveTransform(pt, self.H_matrix)
            x_m = float(projected[0][0][0])
            y_m = float(projected[0][0][1])
            return max(0.0, min(self.pitch_length, x_m)), max(0.0, min(self.pitch_width, y_m))

        # Proyección trapezoidal usando límites reales del césped (cámara lateral / Veo)
        if self.pitch_bounds:
            y_top = self.pitch_bounds["y_top"]
            y_bottom = max(y_top + 40.0, self.pitch_bounds["y_bottom"])
            x_left = self.pitch_bounds["x_left"]
            x_right = max(x_left + 80.0, self.pitch_bounds["x_right"])
        else:
            y_top = self.frame_height * 0.22
            y_bottom = self.frame_height * 0.96
            x_left = 0.0
            x_right = self.frame_width

        # Normalizar profundidad Y con compensación de perspectiva (la banda lejana está comprimida)
        y_norm = max(0.0, min(1.0, (py - y_top) / (y_bottom - y_top)))
        y_persp = y_norm ** 0.82

        # Corrección trapezoidal en X (arriba en la imagen el campo abarca más metros que abajo)
        x_center = (x_left + x_right) * 0.5
        half_span = (x_right - x_left) * 0.5
        trapezoid_scale = 0.82 + 0.30 * y_norm
        x_norm = 0.5 + ((px - x_center) / max(1.0, half_span)) * (0.5 / trapezoid_scale)
        x_norm = max(0.0, min(1.0, x_norm))

        x_m = x_norm * self.pitch_length
        y_m = y_persp * self.pitch_width
        return max(0.0, min(self.pitch_length, x_m)), max(0.0, min(self.pitch_width, y_m))
