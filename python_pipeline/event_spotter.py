"""
Módulo de Detección Automática de Eventos (Faltas, Goles, Tiros a Puerta y Jugadas Clave).
Combina reglas cinemáticas con adaptadores de SoccerNet (sn-spotting) y FOOTPASS.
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
        self._last_goal_ts = -60.0
        self._last_shot_ts = -20.0
        self._last_foul_ts = -20.0

    def merge_soccernet_predictions(
        self,
        predictions: List[Dict[str, Any]],
        default_team: str = "home",
    ) -> List[Dict[str, Any]]:
        sn_events = self.sn_adapter.convert_predictions(predictions, default_team=default_team)
        self.events.extend(sn_events)
        self.events.sort(key=lambda e: e.get("timestamp", 0))
        return sn_events

    def merge_footpass_predictions(
        self,
        actions: List[Dict[str, Any]],
    ) -> List[Dict[str, Any]]:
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

    def check_foul(self, prev_ball, curr_ball, players_in_frame, timestamp: float):
        """
        Detecta faltas evaluando deceleración súbita del balón y colisión entre rivales,
        con cooldown para evitar duplicados.
        """
        if timestamp - self._last_foul_ts < 10.0:
            return None
        if prev_ball and curr_ball:
            ball_speed_drop = prev_ball.get("speed", 0) > 28 and curr_ball.get("speed", 0) < 5
            if ball_speed_drop:
                for i in range(len(players_in_frame)):
                    for j in range(i + 1, len(players_in_frame)):
                        p1 = players_in_frame[i]
                        p2 = players_in_frame[j]
                        if p1["team"] in ("home", "away") and p2["team"] in ("home", "away") and p1["team"] != p2["team"]:
                            dist = math.hypot(p1["pitch_x"] - p2["pitch_x"], p1["pitch_y"] - p2["pitch_y"])
                            if dist < 1.35:
                                self._last_foul_ts = timestamp
                                return {
                                    "id": f"foul_{int(timestamp * 10)}",
                                    "type": "FOUL",
                                    "title": f"Falta — {p2['name']} sobre {p1['name']}",
                                    "description": "Choque cuerpo a cuerpo con detención brusca del balón.",
                                    "timestamp": round(timestamp, 2),
                                    "duration": 16,
                                    "clipStart": round(max(0.0, timestamp - 7.0), 2),
                                    "clipEnd": round(timestamp + 9.0, 2),
                                    "team": p2["team"],
                                    "primaryPlayerId": p2["id"],
                                    "primaryPlayerName": p2["name"],
                                    "primaryPlayerNumber": p2.get("number"),
                                    "secondaryPlayerId": p1["id"],
                                    "pitchX": round(curr_ball.get("pitch_x", 52.5), 2),
                                    "pitchY": round(curr_ball.get("pitch_y", 34.0), 2),
                                    "aiConfidence": 0.82,
                                    "source": "kinematics",
                                }
        return None

    def check_goal_or_shot(
        self,
        prev_ball,
        curr_ball,
        timestamp: float,
        attack_direction: str = "left-to-right",
        last_touch_player: Optional[Dict[str, Any]] = None,
    ):
        """
        Detecta GOLES y TIROS A PUERTA respetando la dirección de ataque actual.
        """
        if not curr_ball:
            return None

        bx = float(curr_ball.get("pitch_x", 52.5))
        by = float(curr_ball.get("pitch_y", 34.0))
        speed = float(curr_ball.get("speed", 0.0))
        home_attacks_right = attack_direction != "right-to-left"

        # 1. Posible GOL: balón entra en el marco (x >= 100 o x <= 5) dentro del ancho de portería
        in_right_goal = bx >= 100.5 and 24.0 <= by <= 44.0
        in_left_goal = bx <= 4.5 and 24.0 <= by <= 44.0
        if (in_right_goal or in_left_goal) and speed >= 22.0 and (timestamp - self._last_goal_ts) >= 20.0:
            self._last_goal_ts = timestamp
            self._last_shot_ts = timestamp
            scoring_team = (
                ("home" if home_attacks_right else "away")
                if in_right_goal
                else ("away" if home_attacks_right else "home")
            )
            scorer = last_touch_player if (last_touch_player and last_touch_player.get("team") == scoring_team) else None
            scorer_suffix = " — {}".format(scorer["name"]) if scorer else ""
            return {
                "id": f"goal_{int(timestamp * 10)}",
                "type": "GOAL",
                "title": f"⚽ ¡GOL!{scorer_suffix}",
                "description": f"Balón en arco a {int(speed)} km/h detectado por tracking GPU.",
                "timestamp": round(timestamp, 2),
                "duration": 18,
                "clipStart": round(max(0.0, timestamp - 8.0), 2),
                "clipEnd": round(timestamp + 10.0, 2),
                "team": scoring_team,
                "primaryPlayerId": scorer["id"] if scorer else "",
                "primaryPlayerName": scorer["name"] if scorer else None,
                "primaryPlayerNumber": scorer.get("number") if scorer else None,
                "zone": "finalizacion",
                "pitchX": round(bx, 2),
                "pitchY": round(by, 2),
                "aiConfidence": 0.90,
                "source": "gpu-goal-spotter",
            }

        # 2. Tiro a puerta / remate potente hacia portería
        if prev_ball and speed >= 48.0 and (timestamp - self._last_shot_ts) >= 8.0:
            dx = bx - float(prev_ball.get("pitch_x", bx))
            heading_right = dx > 2.5 and bx >= 76.0
            heading_left = dx < -2.5 and bx <= 29.0
            if (heading_right or heading_left) and 14.0 <= by <= 54.0:
                self._last_shot_ts = timestamp
                shooting_team = (
                    ("home" if home_attacks_right else "away")
                    if heading_right
                    else ("away" if home_attacks_right else "home")
                )
                on_target = 23.0 <= by <= 45.0
                ev_type = "SHOT_ON_TARGET" if on_target else "SHOT_OFF_TARGET"
                shooter = last_touch_player if (last_touch_player and last_touch_player.get("team") == shooting_team) else None
                shooter_suffix = " — {}".format(shooter["name"]) if shooter else ""
                shot_label = "Remate al Arco" if on_target else "Remate Desviado"
                return {
                    "id": f"shot_{int(timestamp * 10)}",
                    "type": ev_type,
                    "title": f"{shot_label}{shooter_suffix}",
                    "description": f"Disparo detectado a {int(speed)} km/h hacia la portería.",
                    "timestamp": round(timestamp, 2),
                    "duration": 16,
                    "clipStart": round(max(0.0, timestamp - 7.0), 2),
                    "clipEnd": round(timestamp + 9.0, 2),
                    "team": shooting_team,
                    "primaryPlayerId": shooter["id"] if shooter else "",
                    "primaryPlayerName": shooter["name"] if shooter else None,
                    "primaryPlayerNumber": shooter.get("number") if shooter else None,
                    "zone": "finalizacion",
                    "pitchX": round(bx, 2),
                    "pitchY": round(by, 2),
                    "aiConfidence": 0.85,
                    "source": "gpu-shot-spotter",
                }

        return None
