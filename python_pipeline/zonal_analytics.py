"""
Analítica Táctica Zonal para CamiLytics AI.
Divide el campo (105m x 68m) en 3 zonas tácticas (Inicio, Media, Finalización)
y contabiliza recuperaciones y pérdidas por jugador y zona, respetando la dirección de ataque.
"""

from typing import List, Dict, Any, Optional


PITCH_LENGTH = 105.0


def get_pitch_zone(
    pitch_x: float,
    team: str = "home",
    attack_direction: str = "left-to-right",
) -> str:
    """
    Devuelve la zona táctica ('inicio', 'media', 'finalizacion') según la
    dirección de ataque de 'home' ('left-to-right' o 'right-to-left').
    """
    home_attacks_right = attack_direction != "right-to-left"
    team_attacks_right = home_attacks_right if team == "home" else (not home_attacks_right)
    effective_x = pitch_x if team_attacks_right else (PITCH_LENGTH - pitch_x)
    if effective_x < 35.0:
        return "inicio"
    if effective_x < 70.0:
        return "media"
    return "finalizacion"


class ZonalAnalyticsEngine:
    """
    Detecta recuperaciones, pérdidas, pases largos y centros a partir de eventos de posesión
    y genera el desglose por jugador y zona del campo.
    """

    def __init__(self, attack_direction: str = "left-to-right"):
        self.attack_direction = attack_direction
        self.zonal_events: List[Dict[str, Any]] = []

    def analyze_possession_transitions(
        self,
        possession_frames: List[Dict[str, Any]],
        halftime_switch_sec: Optional[float] = None,
    ) -> List[Dict[str, Any]]:
        """
        Recibe una secuencia cronológica de frames con el poseedor del balón:
        {'timestamp': float, 'player_id': str, 'player_name': str, 'player_number': int|None,
         'team': 'home'|'away', 'pitch_x': float, 'pitch_y': float}
        """
        self.zonal_events = []
        prev: Optional[Dict[str, Any]] = None
        last_event_ts = -10.0

        for curr in possession_frames:
            if not curr.get("player_id") or curr.get("team") not in ("home", "away"):
                continue

            ts = float(curr.get("timestamp", 0.0))
            eff_dir = self.attack_direction
            if halftime_switch_sec is not None and ts >= halftime_switch_sec:
                eff_dir = "right-to-left" if self.attack_direction == "left-to-right" else "left-to-right"

            if prev and prev["team"] != curr["team"] and (ts - last_event_ts) >= 2.0:
                last_event_ts = ts
                prev_x = float(prev.get("pitch_x", 52.5))
                prev_y = float(prev.get("pitch_y", 34.0))
                curr_x = float(curr.get("pitch_x", 52.5))
                curr_y = float(curr.get("pitch_y", 34.0))

                loss_zone = get_pitch_zone(prev_x, prev["team"], eff_dir)
                rec_zone = get_pitch_zone(curr_x, curr["team"], eff_dir)

                # ¿Fue un centro desde banda hacia el área que interceptó el rival?
                from_wing = (prev_y < 14.0 or prev_y > 54.0) and loss_zone == "finalizacion"
                into_box = 16.0 <= curr_y <= 52.0
                if from_wing and into_box:
                    self.zonal_events.append({
                        "id": f"bad_cross_{int(ts * 10)}_{prev['player_id']}",
                        "type": "BAD_CROSS",
                        "title": f"Mal Centro en zona {loss_zone} — {prev.get('player_name', prev['player_id'])}",
                        "description": f"Centro desde banda interceptado por {curr.get('player_name', curr['player_id'])}.",
                        "timestamp": round(ts, 2),
                        "duration": 16,
                        "clipStart": round(max(0.0, ts - 7.0), 2),
                        "clipEnd": round(ts + 9.0, 2),
                        "team": prev["team"],
                        "primaryPlayerId": prev["player_id"],
                        "primaryPlayerName": prev.get("player_name"),
                        "primaryPlayerNumber": prev.get("player_number"),
                        "zone": loss_zone,
                        "pitchX": round(prev_x, 2),
                        "pitchY": round(prev_y, 2),
                        "aiConfidence": 0.84,
                        "source": "zonal-analytics",
                    })
                else:
                    self.zonal_events.append({
                        "id": f"turnover_{int(ts * 10)}_{prev['player_id']}",
                        "type": "TURNOVER",
                        "title": f"Pérdida en zona {loss_zone} — {prev.get('player_name', prev['player_id'])}",
                        "description": f"Pérdida de posesión en zona {loss_zone}; balón recuperado por rival.",
                        "timestamp": round(ts, 2),
                        "duration": 16,
                        "clipStart": round(max(0.0, ts - 7.0), 2),
                        "clipEnd": round(ts + 9.0, 2),
                        "team": prev["team"],
                        "primaryPlayerId": prev["player_id"],
                        "primaryPlayerName": prev.get("player_name"),
                        "primaryPlayerNumber": prev.get("player_number"),
                        "zone": loss_zone,
                        "pitchX": round(prev_x, 2),
                        "pitchY": round(prev_y, 2),
                        "aiConfidence": 0.88,
                        "source": "zonal-analytics",
                    })

                self.zonal_events.append({
                    "id": f"recovery_{int(ts * 10)}_{curr['player_id']}",
                    "type": "RECOVERY",
                    "title": f"Recuperación en zona {rec_zone} — {curr.get('player_name', curr['player_id'])}",
                    "description": f"Recuperación de balón en zona {rec_zone}.",
                    "timestamp": round(ts, 2),
                    "duration": 16,
                    "clipStart": round(max(0.0, ts - 7.0), 2),
                    "clipEnd": round(ts + 9.0, 2),
                    "team": curr["team"],
                    "primaryPlayerId": curr["player_id"],
                    "primaryPlayerName": curr.get("player_name"),
                    "primaryPlayerNumber": curr.get("player_number"),
                    "zone": rec_zone,
                    "pitchX": round(curr_x, 2),
                    "pitchY": round(curr_y, 2),
                    "aiConfidence": 0.88,
                    "source": "zonal-analytics",
                })

            elif prev and prev["team"] == curr["team"] and prev["player_id"] != curr["player_id"] and (ts - last_event_ts) >= 3.0:
                prev_x = float(prev.get("pitch_x", 52.5))
                prev_y = float(prev.get("pitch_y", 34.0))
                curr_x = float(curr.get("pitch_x", 52.5))
                curr_y = float(curr.get("pitch_y", 34.0))
                dist = ((curr_x - prev_x) ** 2 + (curr_y - prev_y) ** 2) ** 0.5
                src_zone = get_pitch_zone(prev_x, prev["team"], eff_dir)
                dst_zone = get_pitch_zone(curr_x, curr["team"], eff_dir)

                # Buen centro desde banda hacia el área
                if (prev_y < 14.0 or prev_y > 54.0) and dst_zone == "finalizacion" and (16.0 <= curr_y <= 52.0) and dist >= 12.0:
                    last_event_ts = ts
                    self.zonal_events.append({
                        "id": f"good_cross_{int(ts * 10)}_{prev['player_id']}",
                        "type": "GOOD_CROSS",
                        "title": f"Buen Centro — {prev.get('player_name', prev['player_id'])}",
                        "description": f"Centro preciso desde banda hacia zona de remate para {curr.get('player_name', curr['player_id'])}.",
                        "timestamp": round(ts, 2),
                        "duration": 16,
                        "clipStart": round(max(0.0, ts - 7.0), 2),
                        "clipEnd": round(ts + 9.0, 2),
                        "team": prev["team"],
                        "primaryPlayerId": prev["player_id"],
                        "primaryPlayerName": prev.get("player_name"),
                        "primaryPlayerNumber": prev.get("player_number"),
                        "secondaryPlayerId": curr["player_id"],
                        "zone": dst_zone,
                        "pitchX": round(curr_x, 2),
                        "pitchY": round(curr_y, 2),
                        "aiConfidence": 0.85,
                        "source": "zonal-analytics",
                    })
                elif dist >= 26.0:
                    last_event_ts = ts
                    self.zonal_events.append({
                        "id": f"long_pass_{int(ts * 10)}_{prev['player_id']}",
                        "type": "LONG_PASS",
                        "title": f"Pase Largo ({int(dist)}m) — {prev.get('player_name', prev['player_id'])}",
                        "description": f"Envío largo completado ({int(dist)}m) de {src_zone} a {dst_zone}.",
                        "timestamp": round(ts, 2),
                        "duration": 16,
                        "clipStart": round(max(0.0, ts - 7.0), 2),
                        "clipEnd": round(ts + 9.0, 2),
                        "team": prev["team"],
                        "primaryPlayerId": prev["player_id"],
                        "primaryPlayerName": prev.get("player_name"),
                        "primaryPlayerNumber": prev.get("player_number"),
                        "secondaryPlayerId": curr["player_id"],
                        "zone": src_zone,
                        "pitchX": round(prev_x, 2),
                        "pitchY": round(prev_y, 2),
                        "aiConfidence": 0.86,
                        "source": "zonal-analytics",
                    })

            prev = curr

        return self.zonal_events

    def summarize_by_player(self) -> Dict[str, Dict[str, Dict[str, int]]]:
        summary: Dict[str, Dict[str, Dict[str, int]]] = {}

        for ev in self.zonal_events:
            pid = ev.get("primaryPlayerId")
            zone = ev.get("zone")
            if not pid or zone not in ("inicio", "media", "finalizacion"):
                continue

            if pid not in summary:
                summary[pid] = {
                    "recuperaciones": {"inicio": 0, "media": 0, "finalizacion": 0},
                    "perdidas": {"inicio": 0, "media": 0, "finalizacion": 0},
                }

            if ev["type"] == "RECOVERY":
                summary[pid]["recuperaciones"][zone] += 1
            elif ev["type"] in ("TURNOVER", "BAD_CROSS"):
                summary[pid]["perdidas"][zone] += 1

        return summary
