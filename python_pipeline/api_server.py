"""
Servidor API de CamiLytics AI (FastAPI) para análisis de vídeo con GPU.

Arranque local:
    pip install -r requirements-server.txt
    uvicorn api_server:app --host 0.0.0.0 --port 8000

Variables de entorno:
    CAMILYTICS_TOKEN   (opcional) si se define, exige la cabecera X-API-Key con ese valor
    CORS_ORIGINS       orígenes permitidos separados por coma (por defecto el sitio desplegado + localhost)
    MAX_UPLOAD_MB      tamaño máximo del vídeo (por defecto 3000)
    YOLO_MODEL         modelo por defecto (yolov8x.pt con GPU, yolov8n.pt en CPU)
"""

import os
import shutil
import tempfile
import threading
import uuid
from concurrent.futures import ThreadPoolExecutor

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from main_pipeline import _cuda_available, process_match_video

DEFAULT_ORIGINS = "https://camilytics-analisis.web.app,http://localhost:3000,http://localhost:5173"
ALLOWED_ORIGINS = [o.strip() for o in os.environ.get("CORS_ORIGINS", DEFAULT_ORIGINS).split(",") if o.strip()]
API_TOKEN = os.environ.get("CAMILYTICS_TOKEN")
MAX_UPLOAD_BYTES = int(os.environ.get("MAX_UPLOAD_MB", "3000")) * 1024 * 1024
DEFAULT_MODEL = os.environ.get("YOLO_MODEL") or ("yolov8x.pt" if _cuda_available() else "yolov8n.pt")
ALLOWED_EXT = (".mp4", ".mov", ".mkv", ".avi", ".webm")

app = FastAPI(title="CamiLytics AI Engine", version="1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Un solo trabajo a la vez: la GPU se satura con más
_executor = ThreadPoolExecutor(max_workers=1)
_jobs = {}
_lock = threading.Lock()


def require_token(x_api_key: str = Header(default=None)):
    if API_TOKEN and x_api_key != API_TOKEN:
        raise HTTPException(status_code=401, detail="Clave de acceso inválida o ausente (X-API-Key).")


def _update(job_id, **fields):
    with _lock:
        _jobs[job_id].update(fields)


def _run_job(job_id, path, max_seconds, model):
    _update(job_id, status="running", message="Iniciando análisis...")
    try:
        result = process_match_video(
            path,
            progress_cb=lambda p, m: _update(job_id, progress=round(float(p), 3), message=m),
            max_seconds=max_seconds,
            model_name=model,
        )
        _update(job_id, status="done", progress=1.0, message="Análisis completado", result=result)
    except Exception as exc:  # noqa: BLE001 - se devuelve al cliente un mensaje claro
        _update(job_id, status="error", error=str(exc), message="El análisis falló")
    finally:
        shutil.rmtree(os.path.dirname(path), ignore_errors=True)


@app.get("/health")
def health():
    return {"status": "ok", "gpu": _cuda_available(), "model": DEFAULT_MODEL, "authRequired": bool(API_TOKEN)}


@app.post("/api/analyze", dependencies=[Depends(require_token)])
async def analyze(
    file: UploadFile = File(...),
    max_seconds: float = Form(default=None),
    model: str = Form(default=None),
):
    name = (file.filename or "video").lower()
    if not name.endswith(ALLOWED_EXT):
        raise HTTPException(status_code=400, detail="Formato no soportado. Usa MP4, MOV, MKV, AVI o WEBM.")

    tmp_dir = tempfile.mkdtemp(prefix="camilytics_")
    path = os.path.join(tmp_dir, "input" + os.path.splitext(name)[1])
    size = 0
    with open(path, "wb") as out:
        while True:
            chunk = await file.read(1024 * 1024)
            if not chunk:
                break
            size += len(chunk)
            if size > MAX_UPLOAD_BYTES:
                out.close()
                shutil.rmtree(tmp_dir, ignore_errors=True)
                raise HTTPException(
                    status_code=413,
                    detail="El vídeo supera el límite de {} MB.".format(MAX_UPLOAD_BYTES // (1024 * 1024)),
                )
            out.write(chunk)

    job_id = uuid.uuid4().hex
    with _lock:
        _jobs[job_id] = {"status": "queued", "progress": 0.0, "message": "En cola...", "result": None, "error": None}
    chosen_model = model if model in ("yolov8n.pt", "yolov8s.pt", "yolov8m.pt", "yolov8l.pt", "yolov8x.pt") else DEFAULT_MODEL
    _executor.submit(_run_job, job_id, path, max_seconds, chosen_model)
    return {"jobId": job_id}


@app.get("/api/jobs/{job_id}", dependencies=[Depends(require_token)])
def job_status(job_id: str):
    with _lock:
        job = _jobs.get(job_id)
        if not job:
            raise HTTPException(status_code=404, detail="Trabajo no encontrado (el servidor pudo reiniciarse).")
        return dict(job)
