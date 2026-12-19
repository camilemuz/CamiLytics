"""
Despliegue Serverless GPU GRATUITO (Plan Starter con $30/mes de créditos gratis) en Modal.com.

Ventajas frente a Colab:
  - $0 cuando nadie está analizando (se apaga sola a los 3 minutos de terminar).
  - URL HTTPS FIJA y permanente (ej. https://<tu-usuario>--camilytics-gpu-fastapi-app.modal.run).
  - GPU NVIDIA T4 (16 GB VRAM) con 5 FPS, detector de balón por cuadrantes y EasyOCR pre-descargados.
  - Lista para comercializar CamiLytics 24/7 sin pestañas abiertas ni límites diarios de Colab.

Instalación y despliegue en 3 comandos (desde la carpeta python_pipeline):
  1) pip install modal
  2) modal setup
  3) modal deploy modal_app.py
"""

import os
import sys

import modal

APP_DIR = os.path.dirname(os.path.abspath(__file__))

image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("ffmpeg", "libgl1", "libglib2.0-0", "libsm6", "libxext6")
    .pip_install(
        "torch",
        "torchvision",
        "ultralytics>=8.2.0",
        "opencv-python-headless>=4.8.0",
        "fastapi>=0.110.0",
        "uvicorn[standard]>=0.27.0",
        "python-multipart>=0.0.9",
        "numpy>=1.24.0",
        "scikit-learn>=1.3.0",
        "scipy>=1.11.0",
        "easyocr>=1.7.1",
    )
    # Pre-descargar pesos de YOLOv8m y EasyOCR en la imagen para arranques en ~5 segundos
    .run_commands(
        "python -c \"from ultralytics import YOLO; YOLO('yolov8m.pt')\"",
        "python -c \"import easyocr; easyocr.Reader(['en'], gpu=False, verbose=False)\"",
    )
    .add_local_dir(APP_DIR, remote_path="/app", ignore=["__pycache__", "*.pyc", "*.ipynb"])
)

app = modal.App("camilytics-gpu")


@app.function(
    image=image,
    gpu="T4",
    timeout=3600,
    scaledown_window=180,
    min_containers=0,
    max_containers=1,
)
@modal.concurrent(max_inputs=16)
@modal.asgi_app()
def fastapi_app():
    if "/app" not in sys.path:
        sys.path.insert(0, "/app")
    os.environ.setdefault("YOLO_MODEL", "yolov8m.pt")
    os.environ.setdefault("MAX_UPLOAD_MB", "4500")
    from api_server import app as camilytics_api

    return camilytics_api
