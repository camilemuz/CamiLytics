# ⚡ CamiLytics AI | Plataforma Global de Videoanálisis Deportivo con IA

> **Suite profesional de videoanálisis táctico, tracking automático de 22 jugadores, detección de faltas y goles, radar 2D y telestrator interactivo inspirada en Veo Analytics y Hudl Sportscode.**

---

## 🚀 Características Principales

1. **Visión por Computador e IA en Tiempo Real**:
   - Tracking multi-objetivo de 22 jugadores, árbitros y balón.
   - Identificación automática de dorsales y colores de camiseta.
   - Cálculo de velocidad instantánea en km/h y distancias recorridas en km.
2. **Pizarra Táctica (Telestrator Profesional)**:
   - Flechas dinámicas de desmarque y pase.
   - Foco de luz (Spotlight) para destacar jugadores en charlas técnicas.
   - Medidor de distancia en metros reales entre jugadores y líneas defensivas.
   - Captura de fotogramas en alta definición.
3. **Radar Táctico 2D (Homografía de Campo)**:
   - Proyección de coordenadas de cámara al plano métrico reglamentario (105m x 68m).
   - Altura de línea defensiva y compacidad en tiempo real.
4. **Detección Automática de Eventos (Clips & Highlights)**:
   - Detección de Faltas, Tarjetas, Goles, Tiros a puerta y Pérdidas.
   - Reproducción instantánea en 1 clic de clips con buffer ajustable.
5. **Mapas de Calor (Heatmaps) y Estadísticas Avanzadas**:
   - Heatmaps de densidad gaussiana por jugador o equipo.
   - xG (Goles Esperados), posesión de balón y precisión de pases.
6. **Asistente Táctico de IA**:
   - Generación de informes automáticos de partido y chat táctico para entrenadores.
7. **Grado de Auditoría ISO/IEC 25010 (> 9.5/10)**:
   - Arquitectura limpia (Clean Architecture), 100% TypeScript estricto, pruebas unitarias automatizadas con Vitest.

---

## 🛠️ Instalación y Puesta en Marcha

### 1. Iniciar la Aplicación Web (Frontend)
```bash
# 1. Acceder al directorio
cd E:\Camilnet\CamiLytics

# 2. Instalar dependencias
npm install

# 3. Iniciar el servidor interactivo
npm run dev
```

### 2. Ejecutar Pruebas Automatizadas de Auditoría
```bash
# Ejecutar suite de tests unitarios
npm run test

# Verificar tipos TypeScript
npm run typecheck
```

### 3. Pipeline de Python con YOLOv8 (Opcional para procesamiento masivo)
```bash
cd python_pipeline
pip install -r requirements.txt
python main_pipeline.py --video partido.mp4
```

---

## 📁 Estructura del Proyecto

```
E:\Camilnet\CamiLytics/
├── docs/                       # Reporte de Auditoría ISO/IEC 25010 y Manuales
├── python_pipeline/            # Motor de IA con YOLOv8 + ByteTrack + OpenCV
├── src/
│   ├── components/             # Componentes modulares en React
│   ├── engine/                 # Motores matemáticos de homografía, tracking y eventos
│   ├── data/                   # Datos demo de partido 22 jugadores
│   ├── types/                  # Tipado TypeScript estricto
│   └── App.tsx                 # Aplicación principal
└── tests/                      # Suite de tests unitarios automatizados
```
