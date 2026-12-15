"""
Adaptador para integrar FOOTPASS (Player-Centric Ball-Action Spotting) con CamiLytics AI.
Convierte acciones centradas en el jugador (quién, qué acción, cuándo y dónde en 2D)
al esquema de eventos tácticos de CamiLytics.
"""

from typing import List, Dict, Any


FOOTPASS_TO_CAMILYTICS_MAP: Dict[str, Dict[str, Any]] = {
    "pass": {"type": "PASS", "title": "🎯 Pase", "pre": 2, "post": 3},
    "cross": {"type": "CROSS", "title": "↪️ Centro al área", "pre": 2, "post": 4},
    "shot": {"type": "SHOT_ON_TARGET", "title": "🚀 Remate", "pre": 3, "post": 4},
    "dribble": {"type": "DRIBBLE", "title": "⚡ Conducción / Regate", "pre": 2, "post": 4},
    "reception": {"type": "RECEPTION", "title": "👟 Control / Recepción", "pre": 1, "post": 3},
    "tackle": {"type": "TACKLE", "title": "🛡️ Entrada / Robo", "pre": 2, "post": 4},
    "interception": {"type": "INTERCEPTION", "title": "✋ Intercepción", "pre": 2, "post": 3},
    "clearance": {"type": "CLEARANCE", "title": "🧹 Despeje", "pre": 2, "post": 4},
    "throw_in": {"type": "THROW_IN", "title": "👐 Saque de banda", "pre": 2, "post": 4},
    "free_kick": {"type": "FREE_KICK", "title": "🎯 Tiro libre", "pre": 3, "post": 5},
    "corner": {"type": "CORNER", "title": "🚩 Córner", "pre": 3, "post": 6},
    "goal_kick": {"type": "GOAL_KICK", "title": "🥅 Saque de puerta", "pre": 2, "post": 4},
}


class FootpassActionAdapter:
    """
    Convierte predicciones de FOOTPASS (TAAD / DST / GNN) al formato CamiLytics AI,
    preservando el jugador responsable, su rol táctico y las coordenadas 2D del campo.
    """

    def __init__(self, min_confidence: float = 0.40):
        self.min_confidence = min_confidence

    def convert_actions(self, actions: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """
        Cada acción espera:
        {
            'action': str, 'confidence': float, 'timestamp': float,
            'player_id': str, 'player_name': str (opcional),
            'team': 'home'|'away', 'role': str (opcional),
            'pitch_x': float (opcional), 'pitch_y': float (opcional)
        }
        """
        events: List[Dict[str, Any]] = []

        for idx, act in enumerate(actions):
            conf = float(act.get("confidence", 0.0))
            if conf < self.min_confidence:
                continue

            raw_action = str(act.get("action", "")).lower().strip()
            mapping = FOOTPASS_TO_CAMILYTICS_MAP.get(raw_action)
            if not mapping:
                continue

            timestamp = float(act.get("timestamp", 0.0))
            pre = mapping["pre"]
            post = mapping["post"]
            player_name = act.get("player_name") or act.get("player_id") or "Jugador"

            event: Dict[str, Any] = {
                "id": f"fp_{mapping['type'].lower()}_{int(timestamp * 10)}_{idx}",
                "type": mapping["type"],
                "title": f"{mapping['title']} — {player_name}",
                "timestamp": round(timestamp, 2),
                "duration": pre + post,
                "clipStart": round(max(0.0, timestamp - pre), 2),
                "clipEnd": round(timestamp + post, 2),
                "team": act.get("team", "home"),
                "primaryPlayerId": act.get("player_id"),
                "aiConfidence": round(conf, 3),
                "source": "footpass-player-centric",
            }

            if act.get("role"):
                event["tacticalRole"] = act["role"]
            if act.get("pitch_x") is not None and act.get("pitch_y") is not None:
                event["pitchX"] = round(float(act["pitch_x"]), 2)
                event["pitchY"] = round(float(act["pitch_y"]), 2)

            events.append(event)

        return events
