"""
Módulo de Detección Automática de Eventos (Faltas, Goles, Tiros y Fueras de Juego).
Aplica análisis cinemático sobre las trayectorias de los jugadores y el balón.
"""

import math
from typing import List, Dict, Any, Optional
from sn_spotting_adapter import SoccerNetSpottingAdapter
from footpass_adapter import FootpassActionAdapter

class EventSpotter:
    def __init__(self, min_sn_confidence: float = 0.45, min_fp_confidence: float = 0.40):
        self.events = []
        self.sn_adapter = SoccerNetSpottingAdapter(min_confidence=min_sn_confidence)
        self.fp_adapter = FootpassActionAdapter(min_confidence=min_fp_confidence)

    def merge_soccernet_predictions(
        self,
        predictions: List[Dict[str, Any]],
        default_team: str = "home",
    ) -> List[Dict[str, Any]]:
        """
        Integra predicciones de SoccerNet (sn-spotting) en la lista de eventos.
        """
        sn_events = self.sn_adapter.convert_predictions(predictions, default_team=default_team)
        self.events.extend(sn_events)
        self.events.sort(key=lambda e: e.get("timestamp", 0))
        return sn_events

    def merge_footpass_predictions(
        self,
        actions: List[Dict[str, Any]],
    ) -> List[Dict[str, Any]]:
        """
        Integra acciones centradas en el jugador de FOOTPASS.
        """
        fp_events = self.fp_adapter.convert_actions(actions)
        self.events.extend(fp_events)
        self.events.sort(key=lambda e: e.get("timestamp", 0))
        return fp_events

    def run_hybrid_spotting(
        self,
        sn_predictions: Optional[List[Dict[str, Any]]] = None,
        footpass_actions: Optional[List[Dict[str, Any]]] = None,
        default_team: str = "home",
        dedup_window_sec: float = 2.5,
    ) -> List[Dict[str, Any]]:
        """
        Motor híbrido unificado: combina eventos macro (sn-spotting),
        acciones por jugador (FOOTPASS) y reglas cinemáticas, eliminando duplicados.
        """
        if sn_predictions:
            self.merge_soccernet_predictions(sn_predictions, default_team=default_team)
        if footpass_actions:
            self.merge_footpass_predictions(footpass_actions)

        self.events.sort(key=lambda e: e.get("timestamp", 0))
        deduped: List[Dict[str, Any]] = []

        for ev in self.events:
            duplicate = False
            for idx, existing in enumerate(deduped):
                if (
                    existing.get("type") == ev.get("type")
                    and abs(existing.get("timestamp", 0) - ev.get("timestamp", 0)) <= dedup_window_sec
                ):
                    # Priorizar el evento con primaryPlayerId o mayor confianza
                    ev_score = ev.get("aiConfidence", 0) + (0.1 if ev.get("primaryPlayerId") else 0)
                    ex_score = existing.get("aiConfidence", 0) + (0.1 if existing.get("primaryPlayerId") else 0)
                    if ev_score > ex_score:
                        deduped[idx] = ev
                    duplicate = True
                    break
            if not duplicate:
                deduped.append(ev)

        self.events = deduped
        return self.events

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
