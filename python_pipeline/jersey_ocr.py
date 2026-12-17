"""
Módulo ligero de lectura de dorsales (OCR) para GPU (Google Colab / CUDA).
Usa EasyOCR cuando está disponible y vota el dorsal más consistente por track ID.
"""

import re
from collections import Counter, defaultdict
from typing import Dict, Optional

import cv2
import numpy as np


class JerseyNumberReader:
    def __init__(self, enabled: bool = True, max_samples_per_track: int = 5):
        self.enabled = enabled
        self.max_samples_per_track = max_samples_per_track
        self.reader = None
        self.available = False
        self._attempts: Dict[str, int] = defaultdict(int)
        self._votes: Dict[str, Counter] = defaultdict(Counter)

        if not enabled:
            return

        try:
            import easyocr  # type: ignore
            import torch

            self.reader = easyocr.Reader(["en"], gpu=bool(torch.cuda.is_available()), verbose=False)
            self.available = True
        except Exception:
            self.reader = None
            self.available = False

    def observe(self, track_id: str, frame: np.ndarray, bbox) -> Optional[int]:
        """Intenta leer el dorsal de un recorte de jugador si aún necesitamos muestras para ese track."""
        if not self.available or self.reader is None:
            return None
        if self._attempts[track_id] >= self.max_samples_per_track:
            return self.get_number(track_id)

        img_h, img_w = frame.shape[:2]
        x1, y1, x2, y2 = map(int, bbox)
        x1, y1 = max(0, x1), max(0, y1)
        x2, y2 = min(img_w, x2), min(img_h, y2)
        h = y2 - y1
        w = x2 - x1
        # Solo intentar OCR si el jugador tiene suficiente resolución en pantalla
        if h < 42 or w < 18:
            return None

        ty1 = y1 + int(h * 0.14)
        ty2 = y1 + int(h * 0.56)
        tx1 = x1 + int(w * 0.12)
        tx2 = x2 - int(w * 0.12)
        crop = frame[ty1:ty2, tx1:tx2]
        if crop.size == 0:
            return None

        self._attempts[track_id] += 1
        try:
            # Ampliar 2x y mejorar contraste para facilitar lectura de dorsales pequeños
            up = cv2.resize(crop, (0, 0), fx=2.2, fy=2.2, interpolation=cv2.INTER_CUBIC)
            results = self.reader.readtext(up, allowlist="0123456789", detail=1, paragraph=False)
            for _box, text, conf in results:
                cleaned = re.sub(r"\D", "", str(text or ""))
                if cleaned and 1 <= len(cleaned) <= 2 and float(conf) >= 0.42:
                    num = int(cleaned)
                    if 1 <= num <= 99:
                        self._votes[track_id][num] += 1
        except Exception:
            return None

        return self.get_number(track_id)

    def get_number(self, track_id: str) -> Optional[int]:
        votes = self._votes.get(track_id)
        if not votes:
            return None
        num, count = votes.most_common(1)[0]
        return int(num) if count >= 1 else None

    def all_numbers(self) -> Dict[str, int]:
        out: Dict[str, int] = {}
        for tid in self._votes:
            num = self.get_number(tid)
            if num is not None:
                out[tid] = num
        return out
