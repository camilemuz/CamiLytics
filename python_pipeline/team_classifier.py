"""
Módulo de Clasificación Automática de Equipos en espacio perceptivo CIELAB.
Respeta los colores de camiseta elegidos por el entrenador (Local vs Rival),
elimina píxeles de césped del torso y separa árbitros/porteros atípicos.
"""

import cv2
import numpy as np
from sklearn.cluster import KMeans


def hex_to_lab(hex_color: str) -> np.ndarray:
    """Convierte un color hexadecimal (#RRGGBB) a vector CIELAB (escala OpenCV 0..255)."""
    s = (hex_color or "#DC2626").strip().lstrip("#")
    if len(s) == 3:
        s = "".join(ch * 2 for ch in s)
    if len(s) != 6:
        s = "DC2626"
    r = int(s[0:2], 16)
    g = int(s[2:4], 16)
    b = int(s[4:6], 16)
    bgr = np.uint8([[[b, g, r]]])
    lab = cv2.cvtColor(bgr, cv2.COLOR_BGR2LAB)[0, 0].astype(np.float32)
    return lab


def is_green_hex(hex_color: str) -> bool:
    s = (hex_color or "").strip().lstrip("#")
    if len(s) != 6:
        return False
    r, g, b = int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16)
    return g > r + 25 and g > b + 20


class TeamClassifier:
    def __init__(self, home_color_hex: str = "#DC2626", away_color_hex: str = "#38BDF8"):
        self.home_color_hex = home_color_hex or "#DC2626"
        self.away_color_hex = away_color_hex or "#38BDF8"
        self.home_lab = hex_to_lab(self.home_color_hex)
        self.away_lab = hex_to_lab(self.away_color_hex)
        self.any_team_green = is_green_hex(self.home_color_hex) or is_green_hex(self.away_color_hex)
        self.kmeans = KMeans(n_clusters=2, random_state=42, n_init=10)
        self.is_fitted = False
        self.home_cluster = 0
        self.cluster_centers = None

    def extract_jersey_color(self, image: np.ndarray, bbox) -> np.ndarray:
        """
        Extrae el color dominante de la camiseta (torso superior) en CIELAB,
        descartando píxeles de césped verde alrededor del cuerpo.
        """
        img_h, img_w = image.shape[:2]
        x1, y1, x2, y2 = map(int, bbox)
        x1, y1 = max(0, x1), max(0, y1)
        x2, y2 = min(img_w, x2), min(img_h, y2)

        h = y2 - y1
        w = x2 - x1
        if h < 8 or w < 5:
            return np.array([128.0, 128.0, 128.0], dtype=np.float32)

        # Zona del pecho/espalda (evitando cabeza, shorts y piernas)
        torso_y1 = y1 + int(h * 0.16)
        torso_y2 = y1 + int(h * 0.50)
        torso_x1 = x1 + int(w * 0.22)
        torso_x2 = x2 - int(w * 0.22)
        torso_crop = image[torso_y1:torso_y2, torso_x1:torso_x2]
        if torso_crop.size == 0:
            return np.array([128.0, 128.0, 128.0], dtype=np.float32)

        lab_crop = cv2.cvtColor(torso_crop, cv2.COLOR_BGR2LAB).reshape(-1, 3).astype(np.float32)

        if not self.any_team_green:
            hsv_crop = cv2.cvtColor(torso_crop, cv2.COLOR_BGR2HSV).reshape(-1, 3)
            not_grass = ~(
                (hsv_crop[:, 0] >= 24)
                & (hsv_crop[:, 0] <= 94)
                & (hsv_crop[:, 1] >= 35)
                & (hsv_crop[:, 2] >= 35)
            )
            if np.count_nonzero(not_grass) >= max(8, int(len(lab_crop) * 0.15)):
                lab_crop = lab_crop[not_grass]

        # Mediana es más robusta que media en camisetas a rayas (ej. rojinegro)
        return np.median(lab_crop, axis=0).astype(np.float32)

    @staticmethod
    def _lab_dist(c1: np.ndarray, c2: np.ndarray) -> float:
        # Ponderar ligeramente más el croma (a, b) que la luminosidad (L) por sombras del estadio
        diff = c1 - c2
        return float(np.sqrt(0.55 * diff[0] ** 2 + 1.25 * diff[1] ** 2 + 1.25 * diff[2] ** 2))

    def fit(self, jersey_colors):
        """
        Entrena K-Means con las camisetas observadas en el vídeo y asigna cuál cluster
        corresponde a 'home' y cuál a 'away' comparándolos con los colores elegidos.
        """
        if len(jersey_colors) < 4:
            self.is_fitted = False
            return

        data = np.asarray(jersey_colors, dtype=np.float32)
        self.kmeans.fit(data)
        centers = self.kmeans.cluster_centers_
        self.cluster_centers = centers
        self.is_fitted = True

        # Emparejar los 2 clusters aprendidos del vídeo con los colores elegidos por el entrenador
        cost_0_home = self._lab_dist(centers[0], self.home_lab) + self._lab_dist(centers[1], self.away_lab)
        cost_1_home = self._lab_dist(centers[1], self.home_lab) + self._lab_dist(centers[0], self.away_lab)
        self.home_cluster = 0 if cost_0_home <= cost_1_home else 1

    def predict_team(self, jersey_color: np.ndarray) -> str:
        """
        Devuelve 'home', 'away' o 'referee' (si el color se aleja mucho de ambos equipos).
        """
        c = np.asarray(jersey_color, dtype=np.float32)
        if not self.is_fitted or self.cluster_centers is None:
            d_home = self._lab_dist(c, self.home_lab)
            d_away = self._lab_dist(c, self.away_lab)
            return "home" if d_home <= d_away else "away"

        home_center = self.cluster_centers[self.home_cluster]
        away_center = self.cluster_centers[1 - self.home_cluster]
        d_home = self._lab_dist(c, home_center)
        d_away = self._lab_dist(c, away_center)

        # Detectar posible árbitro si su camiseta está muy lejos de ambos clusters
        inter_team_dist = self._lab_dist(home_center, away_center)
        min_d = min(d_home, d_away)
        if inter_team_dist > 22.0 and min_d > max(48.0, inter_team_dist * 1.15):
            return "referee"

        return "home" if d_home <= d_away else "away"
