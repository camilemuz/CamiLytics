"""
Adaptador para SoccerNet Game State Reconstruction (sn-gamestate / TrackLab).
Convierte las detecciones frame-a-frame de sn-gamestate (track_id, jersey_number,
team, role, bbox_pitch_x, bbox_pitch_y) en entradas listas para ZonalAnalyticsEngine.
"""

from typing import List, Dict, Any


def parse_gamestate_frames(
    gamestate_predictions: List[Dict[str, Any]],
    fps: float = 25.0,
) -> List[Dict[str, Any]]:
    """
    Normaliza predicciones de sn-gamestate al formato interno de CamiLytics:
    [{'timestamp': float, 'players': [...], 'ball': {...} | None}]
    """
    frames_by_idx: Dict[int, Dict[str, Any]] = {}

    for det in gamestate_predictions:
        frame_idx = int(det.get("image_id", det.get("frame", 0)))
        if frame_idx not in frames_by_idx:
            frames_by_idx[frame_idx] = {
                "timestamp": round(frame_idx / max(fps, 1.0), 3),
                "players": [],
                "ball": None,
            }

        attrs = det.get("attributes") or {}
        role = str(attrs.get("role", det.get("role", "player"))).lower()
        pitch = det.get("bbox_pitch") or {}
        raw_x = float(pitch.get("x_bottom_middle", det.get("pitch_x", 0.0)))
        raw_y = float(pitch.get("y_bottom_middle", det.get("pitch_y", 0.0)))
        pitch_x = max(0.0, min(105.0, raw_x + 52.5 if raw_x < 0 or raw_x <= 52.5 else raw_x))
        pitch_y = max(0.0, min(68.0, raw_y + 34.0 if raw_y < 0 or raw_y <= 34.0 else raw_y))

        if role == "ball":
            frames_by_idx[frame_idx]["ball"] = {"pitch_x": pitch_x, "pitch_y": pitch_y}
            continue

        if role == "referee":
            continue

        jersey = attrs.get("jersey") or det.get("jersey_number")
        track_id = det.get("track_id", 0)
        team_raw = str(attrs.get("team", det.get("team", "left"))).lower()
        team = "home" if team_raw in ("left", "home", "0") else "away"

        frames_by_idx[frame_idx]["players"].append({
            "id": f"P{jersey}" if jersey else f"T{track_id}",
            "number": int(jersey) if str(jersey).isdigit() else None,
            "name": f"Jugador #{jersey}" if jersey else f"Jugador {track_id}",
            "team": team,
            "role": role,
            "pitch_x": round(pitch_x, 2),
            "pitch_y": round(pitch_y, 2),
        })

    return [frames_by_idx[k] for k in sorted(frames_by_idx.keys())]
