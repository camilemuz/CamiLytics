"""
Analítica Táctica Zonal para CamiLytics AI.
Divide el campo (105m x 68m) en 3 zonas tácticas (Inicio, Media, Finalización)
y contabiliza recuperaciones y pérdidas por jugador y zona.
"""

from typing import List, Dict, Any, Optional


PITCH_LENGTH = 105.0


def get_pitch_zone(pitch_x: float, team: str = "home") -> str:
    """
    Devuelve la zona táctica ('inicio', 'media', 'finalizacion') según la
    dirección de ataque del equipo ('home' ataca hacia x=105, 'away' hacia x=0).
    """
    effective_x = pitch_x if team == "home" else (PITCH_LENGTH - pitch_x)
    if effective_x < 35.0:
        return "inicio"
    if effective_x < 70.0:
        return "media"
    return "finalizacion"


class ZonalAnalyticsEngine:
    """
    Detecta recuperaciones y pérdidas de balón a partir de eventos de posesión/acciones
    y genera el desglose por jugador y zona del campo.
    """

    def __init__(self):
        self.zonal_events: List[Dict[str, Any]] = []

    def analyze_possession_transitions(
        self,
        possession_frames: List[Dict[str, Any]],
    ) -> List[Dict[str, Any]]:
        """
        Recibe una secuencia cronológica de frames con el poseedor del balón:
        {'timestamp': float, 'player_id': str, 'player_name': str, 'team': 'home'|'away', 'pitch_x': float, 'pitch_y': float}
        Detecta cambios de posesión entre equipos -> Pérdida para el anterior, Recuperación para el nuevo.
        """
        self.zonal_events = []
        prev: Optional[Dict[str, Any]] = None

        for curr in possession_frames:
            if not curr.get("player_id") or not curr.get("team"):
                continue

            if prev and prev["team"] != curr["team"]:
                ts = float(curr.get("timestamp", 0.0))

                # Pérdida del jugador anterior en su zona de ataque
                loss_zone = get_pitch_zone(float(prev.get("pitch_x", 52.5)), prev["team"])
                self.zonal_events.append({
                    "id": f"turnover_{int(ts * 10)}_{prev['player_id']}",
                    "type": "TURNOVER",
                    "title": f"❌ Pérdida en zona {loss_zone} — {prev.get('player_name', prev['player_id'])}",
                    "timestamp": round(ts, 2),
                    "duration": 6,
                    "clipStart": round(max(0.0, ts - 2), 2),
                    "clipEnd": round(ts + 4, 2),
                    "team": prev["team"],
                    "primaryPlayerId": prev["player_id"],
                    "zone": loss_zone,
                    "pitchX": round(float(prev.get("pitch_x", 52.5)), 2),
                    "pitchY": round(float(prev.get("pitch_y", 34.0)), 2),
                    "aiConfidence": 0.90,
                    "source": "zonal-analytics",
                })

                # Recuperación del jugador actual en su zona
                rec_zone = get_pitch_zone(float(curr.get("pitch_x", 52.5)), curr["team"])
                self.zonal_events.append({
                    "id": f"recovery_{int(ts * 10)}_{curr['player_id']}",
                    "type": "RECOVERY",
                    "title": f"💪 Recuperación en zona {rec_zone} — {curr.get('player_name', curr['player_id'])}",
                    "timestamp": round(ts, 2),
                    "duration": 6,
                    "clipStart": round(max(0.0, ts - 2), 2),
                    "clipEnd": round(ts + 4, 2),
                    "team": curr["team"],
                    "primaryPlayerId": curr["player_id"],
                    "zone": rec_zone,
                    "pitchX": round(float(curr.get("pitch_x", 52.5)), 2),
                    "pitchY": round(float(curr.get("pitch_y", 34.0)), 2),
                    "aiConfidence": 0.90,
                    "source": "zonal-analytics",
                })

            prev = curr

        return self.zonal_events

    def summarize_by_player(self) -> Dict[str, Dict[str, Dict[str, int]]]:
        """
        Devuelve el conteo exacto por jugador:
        {
            player_id: {
                "recuperaciones": {"inicio": int, "media": int, "finalizacion": int},
                "perdidas": {"inicio": int, "media": int, "finalizacion": int},
            }
        }
        """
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
            elif ev["type"] == "TURNOVER":
                summary[pid]["perdidas"][zone] += 1

        return summary
