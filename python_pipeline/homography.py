"""
Módulo de Calibración de Campo y Matriz de Homografía 2D.
Proyecta coordenadas de imagen (píxeles de cámara con perspectiva) a metros reales en el plano 2D (105m x 68m).
"""

import cv2
import numpy as np

class PitchHomography:
    def __init__(self):
        # Dimensiones estándar FIFA en metros
        self.pitch_length = 105.0
        self.pitch_width = 68.0
        self.H_matrix = None

    def compute_homography(self, src_pts_pixels, dst_pts_meters):
        """
        Calcula la matriz de transformación proyectiva H (3x3) a partir de 4 o más puntos de correspondencia.
        """
        src = np.array(src_pts_pixels, dtype=np.float32)
        dst = np.array(dst_pts_meters, dtype=np.float32)
        self.H_matrix, _ = cv2.findHomography(src, dst)
        return self.H_matrix

    def project_point_to_pitch(self, px, py):
        """
        Transforma un punto en píxeles del vídeo a metros reales en el campo (x, y).
        """
        if self.H_matrix is None:
            # Fallback proporcional normalizado si no hay calibración manual
            return (px / 1280.0) * self.pitch_length, (py / 720.0) * self.pitch_width

        pt = np.array([[[px, py]]], dtype=np.float32)
        projected = cv2.perspectiveTransform(pt, self.H_matrix)
        x_m = float(projected[0][0][0])
        y_m = float(projected[0][0][1])
        return max(0.0, min(self.pitch_length, x_m)), max(0.0, min(self.pitch_width, y_m))
