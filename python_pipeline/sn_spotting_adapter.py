"""
Adaptador para integrar SoccerNet Action Spotting (sn-spotting) con CamiLytics AI.
Convierte las predicciones de SoccerNet (17 clases de eventos) al formato JSON
de eventos tácticos de CamiLytics.
"""

from typing import List, Dict, Any, Optional


SOCCERNET_TO_CAMILYTICS_MAP: Dict[str, Dict[str, Any]] = {
    "Goal": {"type": "GOAL", "title": "⚽ ¡GOL!", "pre": 4, "post": 6},
    "Shots on target": {"type": "SHOT_ON_TARGET", "title": "🎯 Tiro a puerta", "pre": 3, "post": 4},
    "Shots off target": {"type": "SHOT_OFF_TARGET", "title": "💨 Tiro fuera", "pre": 3, "post": 4},
    "Foul": {"type": "FOUL", "title": "⚠️ Falta", "pre": 3, "post": 5},
    "Yellow card": {"type": "YELLOW_CARD", "title": "🟨 Tarjeta Amarilla", "pre": 3, "post": 5},
    "Red card": {"type": "RED_CARD", "title": "🟥 Tarjeta Roja", "pre": 4, "post": 6},
    "Corner": {"type": "CORNER", "title": "🚩 Córner", "pre": 3, "post": 6},
    "Direct free-kick": {"type": "FREE_KICK", "title": "🎯 Tiro libre directo", "pre": 3, "post": 5},
    "Indirect free-kick": {"type": "FREE_KICK", "title": "🔄 Tiro libre indirecto", "pre": 3, "post": 5},
    "Penalty": {"type": "PENALTY", "title": "🥅 Penalti", "pre": 4, "post": 6},
    "Throw-in": {"type": "THROW_IN", "title": "👐 Saque de banda", "pre": 2, "post": 4},
    "Clearance": {"type": "CLEARANCE", "title": "🛡️ Despeje", "pre": 2, "post": 4},
    "Offside": {"type": "OFFSIDE", "title": "🚩 Fuera de juego", "pre": 3, "post": 4},
    "Substitution": {"type": "SUBSTITUTION", "title": "🔁 Sustitución", "pre": 2, "post": 5},
    "Kick-off": {"type": "KICK_OFF", "title": "⏱️ Saque inicial", "pre": 2, "post": 4},
    "Ball out of play": {"type": "OUT_OF_PLAY", "title": "⏸️ Balón fuera", "pre": 2, "post": 3},
}


class SoccerNetSpottingAdapter:
    """
    Convierte predicciones de SoccerNet (`predictions.json` o lista de dicts)
    al esquema de eventos de CamiLytics AI.
    """

    def __init__(self, min_confidence: float = 0.45):
        self.min_confidence = min_confidence

    @staticmethod
    def _parse_game_time_to_seconds(game_time: str, half_offset_sec: float = 2700.0) -> float:
        """
        Convierte formato SoccerNet '1 - 12:34' o '2 - 05:10' a segundos totales.
        """
        try:
            parts = game_time.split("-")
            half = int(parts[0].strip())
            mm, ss = parts[1].strip().split(":")
            seconds = int(mm) * 60 + float(ss)
            if half == 2:
                seconds += half_offset_sec
            return seconds
        except Exception:
            return 0.0

    def convert_predictions(
        self,
        predictions: List[Dict[str, Any]],
        default_team: str = "home",
    ) -> List[Dict[str, Any]]:
        """
        Transforma una lista de predicciones de sn-spotting al formato CamiLytics.
        Cada predicción espera: {'label': str, 'confidence': float, 'position': int (ms) | 'gameTime': str}
        """
        events: List[Dict[str, Any]] = []

        for idx, pred in enumerate(predictions):
            conf = float(pred.get("confidence", 0.0))
            if conf < self.min_confidence:
                continue

            label = pred.get("label", "")
            mapping = SOCCERNET_TO_CAMILYTICS_MAP.get(label)
            if not mapping:
                continue

            if "position" in pred and pred["position"] is not None:
                timestamp = float(pred["position"]) / 1000.0
            else:
                timestamp = self._parse_game_time_to_seconds(pred.get("gameTime", "1 - 00:00"))

            pre = mapping["pre"]
            post = mapping["post"]
            team = pred.get("team", default_team)

            events.append({
                "id": f"sn_{mapping['type'].lower()}_{int(timestamp * 10)}_{idx}",
                "type": mapping["type"],
                "title": mapping["title"],
                "timestamp": round(timestamp, 2),
                "duration": pre + post,
                "clipStart": round(max(0.0, timestamp - pre), 2),
                "clipEnd": round(timestamp + post, 2),
                "team": team,
                "aiConfidence": round(conf, 3),
                "source": "soccernet-sn-spotting",
            })

        return events
