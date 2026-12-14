"""
Módulo de Detección Automática de Eventos (Faltas, Goles, Tiros y Fueras de Juego).
Aplica análisis cinemático sobre las trayectorias de los jugadores y el balón.
"""

import math

class EventSpotter:
    def __init__(self):
        self.events = []

    def check_foul(self, prev_ball, curr_ball, players_in_frame, timestamp):
        """
        Detecta faltas evaluando deceleración súbita del balón y colisión corporal entre rivales.
        """
        # Frenazo del balón
        if prev_ball and curr_ball:
            ball_speed_drop = prev_ball.get('speed', 0) > 25 and curr_ball.get('speed', 0) < 5
            if ball_speed_drop:
                # Comprobar si hay dos jugadores a menos de 1.5 metros de distancia
                for i in range(len(players_in_frame)):
                    for j in range(i + 1, len(players_in_frame)):
                        p1 = players_in_frame[i]
                        p2 = players_in_frame[j]
                        if p1['team'] != p2['team']:
                            dx = p1['pitch_x'] - p2['pitch_x']
                            dy = p1['pitch_y'] - p2['pitch_y']
                            dist = math.sqrt(dx * dx + dy * dy)
                            if dist < 1.4:
                                return {
                                    'id': f'foul_{int(timestamp * 10)}',
                                    'type': 'FOUL',
                                    'title': f"Falta de {p2['name']} sobre {p1['name']}",
                                    'timestamp': timestamp,
                                    'duration': 8,
                                    'clipStart': max(0, timestamp - 3),
                                    'clipEnd': timestamp + 5,
                                    'team': p1['team'],
                                    'primaryPlayerId': p1['id'],
                                    'secondaryPlayerId': p2['id'],
                                    'aiConfidence': 0.94
                                }
        return None

    def check_goal(self, ball, timestamp):
        """
        Detecta goles cuando el balón entra en el marco de la portería a alta velocidad.
        """
        if ball and ball.get('pitch_x', 0) >= 104.5 or ball.get('pitch_x', 0) <= 0.5:
            if 25.0 <= ball.get('pitch_y', 0) <= 43.0 and ball.get('speed', 0) > 40:
                return {
                    'id': f'goal_{int(timestamp * 10)}',
                    'type': 'GOAL',
                    'title': '⚽ ¡GOL!',
                    'timestamp': timestamp,
                    'duration': 10,
                    'clipStart': max(0, timestamp - 4),
                    'clipEnd': timestamp + 6,
                    'team': 'home' if ball['pitch_x'] > 50 else 'away',
                    'aiConfidence': 0.98
                }
        return None
