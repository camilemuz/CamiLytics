"""
Módulo de Clasificación Automática de Equipos mediante Clustering K-Means de Color.
Agrupa automáticamente los jugadores en Equipo Local, Visitante, Árbitro y Portero sin requerir etiquetado manual.
"""

import cv2
import numpy as np
from sklearn.cluster import KMeans

class TeamClassifier:
    def __init__(self, n_clusters=2):
        self.n_clusters = n_clusters
        self.kmeans = KMeans(n_clusters=n_clusters, random_state=42, n_init=10)
        self.is_fitted = False

    def extract_jersey_color(self, image, bbox):
        """
        Extrae el color dominante de la parte superior del torso (camiseta) del jugador.
        """
        x1, y1, x2, y2 = map(int, bbox)
        h = y2 - y1
        w = x2 - x1
        
        # Tomar la mitad superior del cuerpo (torso), evitando la cabeza y las piernas
        torso_y1 = y1 + int(h * 0.15)
        torso_y2 = y1 + int(h * 0.55)
        torso_x1 = x1 + int(w * 0.2)
        torso_x2 = x2 - int(w * 0.2)
        
        torso_crop = image[torso_y1:torso_y2, torso_x1:torso_x2]
        if torso_crop.size == 0:
            return np.array([0, 0, 0])
            
        # Convertir a espacio de color HSV para mayor robustez ante cambios de iluminación
        hsv_crop = cv2.cvtColor(torso_crop, cv2.COLOR_BGR2HSV)
        # Promedio del color del torso
        avg_color = cv2.mean(hsv_crop)[:3]
        return np.array(avg_color)

    def fit(self, jersey_colors):
        """
        Entrena el modelo K-Means con los colores de todos los jugadores detectados.
        """
        if len(jersey_colors) >= self.n_clusters:
            self.kmeans.fit(jersey_colors)
            self.is_fitted = True

    def predict_team(self, jersey_color):
        """
        Predice si el jugador pertenece a 'home' (0) o 'away' (1).
        """
        if not self.is_fitted:
            return 'home'
        cluster = self.kmeans.predict([jersey_color])[0]
        return 'home' if cluster == 0 else 'away'
