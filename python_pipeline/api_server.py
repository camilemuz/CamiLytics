"""
Servidor API de CamiLytics AI (FastAPI) para análisis de vídeo con GPU (Google Colab / RunPod / Modal).
- Subida por trozos (/api/upload/init, /chunk, /finish) para vídeos grandes sin límite de 100 MB.
- Lectura directa desde Google Drive (/api/drive/videos + /api/analyze-local) con 0 segundos de subida.
"""

import os
import shutil
import tempfile
import threading
import uuid
from concurrent.futures import ThreadPoolExecutor

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from main_pipeline import _cuda_available, _gpu_info, process_match_video

API_TOKEN = os.environ.get("CAMILYTICS_TOKEN")
MAX_UPLOAD_BYTES = int(os.environ.get("MAX_UPLOAD_MB", "4500")) * 1024 * 1024
DEFAULT_MODEL = os.environ.get("YOLO_MODEL") or ("yolov8m.pt" if _cuda_available() else "yolov8n.pt")
ALLOWED_EXT = (".mp4", ".mov", ".mkv", ".avi", ".webm")
DRIVE_ROOTS = (
    ("Mi Unidad", "/content/drive/MyDrive"),
    ("Computadoras", "/content/drive/Othercomputers"),
    ("Unidades compartidas", "/content/drive/Shareddrives"),
)

app = FastAPI(title="CamiLytics AI GPU Engine", version="2.4")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Un solo trabajo pesado a la vez para no saturar la VRAM de la GPU
_executor = ThreadPoolExecutor(max_workers=1)
_jobs = {}
_uploads = {}
_lock = threading.Lock()


def require_token(x_api_key: str = Header(default=None)):
    if API_TOKEN and x_api_key != API_TOKEN:
        raise HTTPException(status_code=401, detail="Clave de acceso inválida o ausente (X-API-Key).")


def _update(job_id: str, **fields):
    with _lock:
        _jobs[job_id].update(fields)


def _safe_cleanup_temp(path: str):
    """Borra únicamente carpetas temporales creadas por CamiLytics; jamás toca Google Drive."""
    try:
        parent = os.path.abspath(os.path.dirname(path))
        tmp_root = os.path.abspath(tempfile.gettempdir())
        if parent.startswith(tmp_root + os.sep) and os.path.basename(parent).startswith("camilytics_"):
            shutil.rmtree(parent, ignore_errors=True)
    except Exception:
        pass


def _run_job(
    job_id: str,
    path: str,
    max_seconds,
    model: str,
    home_name: str,
    away_name: str,
    home_color: str,
    away_color: str,
    attack_direction: str,
    target_fps: int,
    enable_ocr: bool,
    delete_parent_dir: bool = False,
):
    _update(job_id, status="running", message="Iniciando motor GPU...")
    try:
        result = process_match_video(
            path,
            progress_cb=lambda p, m: _update(job_id, progress=round(float(p), 3), message=m),
            target_fps=target_fps,
            max_seconds=max_seconds,
            model_name=model,
            home_name=home_name,
            away_name=away_name,
            home_color=home_color,
            away_color=away_color,
            attack_direction=attack_direction,
            enable_ocr=enable_ocr,
        )
        _update(job_id, status="done", progress=1.0, message="Análisis GPU completado", result=result)
    except Exception as exc:  # noqa: BLE001
        _update(job_id, status="error", error=str(exc), message="El análisis GPU falló")
    finally:
        if delete_parent_dir:
            _safe_cleanup_temp(path)


def _enqueue_analysis_job(
    path: str,
    max_seconds,
    model: str,
    home_name: str,
    away_name: str,
    home_color: str,
    away_color: str,
    attack_direction: str,
    target_fps: int,
    enable_ocr: bool,
    delete_parent_dir: bool = False,
) -> str:
    job_id = uuid.uuid4().hex
    with _lock:
        _jobs[job_id] = {
            "status": "queued",
            "progress": 0.0,
            "message": "Vídeo listo en GPU. Preparando análisis...",
            "result": None,
            "error": None,
        }
    has_gpu = _cuda_available()
    chosen_model = (
        model
        if model in ("yolov8n.pt", "yolov8s.pt", "yolov8m.pt", "yolov8l.pt", "yolov8x.pt")
        else DEFAULT_MODEL
    )
    safe_fps = max(1, min(8, int(target_fps or 5)))
    effective_ocr = bool(enable_ocr)
    # En modo CPU (sin GPU), usar yolov8n + 1 FPS + sin EasyOCR para que una prueba de 5 min tarde ~45s
    if not has_gpu:
        chosen_model = "yolov8n.pt"
        safe_fps = 1
        effective_ocr = False
    safe_dir = "right-to-left" if attack_direction == "right-to-left" else "left-to-right"
    _executor.submit(
        _run_job,
        job_id,
        path,
        max_seconds,
        chosen_model,
        home_name,
        away_name,
        home_color,
        away_color,
        safe_dir,
        safe_fps,
        effective_ocr,
        bool(delete_parent_dir),
    )
    return job_id


def _is_drive_mounted() -> bool:
    return os.path.isdir("/content/drive") and any(os.path.isdir(r) for _label, r in DRIVE_ROOTS)


@app.get("/health")
def health():
    info = _gpu_info()
    return {
        "status": "ok",
        "version": "2.4",
        "chunkedUpload": True,
        "tiledBallDetection": True,
        "driveMounted": _is_drive_mounted(),
        "tracker": "VelocityIoUTracker",
        "gpu": info["gpu"],
        "gpuName": info["gpuName"],
        "vramGb": info["vramGb"],
        "model": DEFAULT_MODEL,
        "authRequired": bool(API_TOKEN),
    }


@app.get("/api/drive/videos", dependencies=[Depends(require_token)])
def list_drive_videos():
    """Lista vídeos MP4/MOV/MKV/WEBM en Mi Unidad, Computadoras (Othercomputers) y Unidades compartidas."""
    if not _is_drive_mounted():
        return {"mounted": False, "videos": []}

    found = []
    for root_label, root_dir in DRIVE_ROOTS:
        if not os.path.isdir(root_dir):
            continue
        base_depth = root_dir.rstrip(os.sep).count(os.sep)
        for current, dirs, files in os.walk(root_dir):
            depth = current.rstrip(os.sep).count(os.sep) - base_depth
            if depth >= 6:
                dirs[:] = []
            dirs[:] = [d for d in dirs if not d.startswith(".")]
            for fname in files:
                if fname.lower().endswith(ALLOWED_EXT):
                    full_path = os.path.join(current, fname)
                    try:
                        st = os.stat(full_path)
                        rel_folder = os.path.relpath(current, root_dir)
                        display_folder = root_label if rel_folder == "." else f"{root_label}/{rel_folder}"
                        found.append(
                            {
                                "name": fname,
                                "path": full_path,
                                "folder": display_folder,
                                "sizeMb": round(st.st_size / (1024 * 1024), 1),
                                "mtime": st.st_mtime,
                            }
                        )
                    except OSError:
                        continue

    found.sort(key=lambda item: item["mtime"], reverse=True)
    for item in found:
        item.pop("mtime", None)
    return {"mounted": True, "videos": found[:120]}


@app.post("/api/analyze-local", dependencies=[Depends(require_token)])
def analyze_local(
    video_path: str = Form(...),
    max_seconds: float = Form(default=None),
    model: str = Form(default=None),
    home_name: str = Form(default="Mi Equipo"),
    away_name: str = Form(default="Equipo Rival"),
    home_color: str = Form(default="#DC2626"),
    away_color: str = Form(default="#38BDF8"),
    attack_direction: str = Form(default="left-to-right"),
    target_fps: int = Form(default=5),
    enable_ocr: bool = Form(default=True),
):
    """Analiza directamente un vídeo ya ubicado en Google Drive (0 segundos de subida)."""
    resolved = os.path.abspath(video_path.strip())
    allowed_prefixes = ("/content/drive/", "/content/")
    if not any(resolved.startswith(p) for p in allowed_prefixes):
        raise HTTPException(status_code=400, detail="Ruta no permitida. Usa un vídeo dentro de Google Drive (/content/drive).")
    if not os.path.isfile(resolved):
        raise HTTPException(status_code=404, detail="No se encontró el vídeo en Google Drive. Verifica que esté montado.")
    if not resolved.lower().endswith(ALLOWED_EXT):
        raise HTTPException(status_code=400, detail="Formato no soportado. Usa MP4, MOV, MKV, AVI o WEBM.")

    job_id = _enqueue_analysis_job(
        resolved,
        max_seconds,
        model,
        home_name,
        away_name,
        home_color,
        away_color,
        attack_direction,
        target_fps,
        enable_ocr,
        delete_parent_dir=False,  # JAMÁS borrar archivos del usuario en Google Drive
    )
    return {"jobId": job_id}


@app.post("/api/upload/init", dependencies=[Depends(require_token)])
def upload_init(filename: str = Form(default="partido.mp4")):
    name = (filename or "partido.mp4").lower()
    ext = os.path.splitext(name)[1]
    if ext not in ALLOWED_EXT:
        raise HTTPException(status_code=400, detail="Formato no soportado. Usa MP4, MOV, MKV, AVI o WEBM.")

    upload_id = uuid.uuid4().hex
    tmp_dir = tempfile.mkdtemp(prefix="camilytics_up_")
    path = os.path.join(tmp_dir, "input" + ext)
    open(path, "wb").close()
    with _lock:
        _uploads[upload_id] = {"dir": tmp_dir, "path": path, "bytes": 0, "next_chunk": 0}
    return {"uploadId": upload_id}


@app.post("/api/upload/chunk", dependencies=[Depends(require_token)])
async def upload_chunk(
    upload_id: str = Form(...),
    chunk_index: int = Form(...),
    chunk: UploadFile = File(...),
):
    with _lock:
        info = _uploads.get(upload_id)
    if not info:
        raise HTTPException(status_code=404, detail="Sesión de subida no encontrada o expirada.")

    data = await chunk.read()
    with _lock:
        info = _uploads.get(upload_id)
        if not info:
            raise HTTPException(status_code=404, detail="Sesión de subida no encontrada.")
        if chunk_index < info["next_chunk"]:
            return {"receivedBytes": info["bytes"], "nextChunk": info["next_chunk"]}
        if chunk_index > info["next_chunk"]:
            raise HTTPException(status_code=409, detail="Trozo fuera de orden.")
        if info["bytes"] + len(data) > MAX_UPLOAD_BYTES:
            shutil.rmtree(info["dir"], ignore_errors=True)
            _uploads.pop(upload_id, None)
            raise HTTPException(
                status_code=413,
                detail="El vídeo supera el límite de {} MB.".format(MAX_UPLOAD_BYTES // (1024 * 1024)),
            )
        with open(info["path"], "ab") as out:
            out.write(data)
        info["bytes"] += len(data)
        info["next_chunk"] += 1
        return {"receivedBytes": info["bytes"], "nextChunk": info["next_chunk"]}


@app.post("/api/upload/finish", dependencies=[Depends(require_token)])
def upload_finish(
    upload_id: str = Form(...),
    max_seconds: float = Form(default=None),
    model: str = Form(default=None),
    home_name: str = Form(default="Mi Equipo"),
    away_name: str = Form(default="Equipo Rival"),
    home_color: str = Form(default="#DC2626"),
    away_color: str = Form(default="#38BDF8"),
    attack_direction: str = Form(default="left-to-right"),
    target_fps: int = Form(default=5),
    enable_ocr: bool = Form(default=True),
):
    with _lock:
        info = _uploads.pop(upload_id, None)
    if not info or not os.path.exists(info["path"]):
        raise HTTPException(status_code=404, detail="No se encontró el archivo subido.")

    job_id = _enqueue_analysis_job(
        info["path"],
        max_seconds,
        model,
        home_name,
        away_name,
        home_color,
        away_color,
        attack_direction,
        target_fps,
        enable_ocr,
        delete_parent_dir=True,
    )
    return {"jobId": job_id}


@app.post("/api/analyze", dependencies=[Depends(require_token)])
async def analyze(
    file: UploadFile = File(...),
    max_seconds: float = Form(default=None),
    model: str = Form(default=None),
    home_name: str = Form(default="Mi Equipo"),
    away_name: str = Form(default="Equipo Rival"),
    home_color: str = Form(default="#DC2626"),
    away_color: str = Form(default="#38BDF8"),
    attack_direction: str = Form(default="left-to-right"),
    target_fps: int = Form(default=5),
    enable_ocr: bool = Form(default=True),
):
    name = (file.filename or "video.mp4").lower()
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

    job_id = _enqueue_analysis_job(
        path,
        max_seconds,
        model,
        home_name,
        away_name,
        home_color,
        away_color,
        attack_direction,
        target_fps,
        enable_ocr,
        delete_parent_dir=True,
    )
    return {"jobId": job_id}


@app.get("/api/jobs/{job_id}", dependencies=[Depends(require_token)])
def job_status(job_id: str):
    with _lock:
        job = _jobs.get(job_id)
        if not job:
            raise HTTPException(status_code=404, detail="Trabajo no encontrado (el servidor pudo reiniciarse).")
        return dict(job)
