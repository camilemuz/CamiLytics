# 📘 Manual de Uso de CamiLytics AI (Explicación Paso a Paso)

¡Bienvenido a **CamiLytics AI**! Esta guía te explica de forma muy sencilla ("con peras y manzanas") cómo funciona cada parte del programa para que puedas sacarle el máximo provecho y presentarlo a clientes de todo el mundo.

---

## 1. ¿Qué es CamiLytics AI?
Es un programa inteligente que mira un vídeo de fútbol y automáticamente:
1. **Sigue a los 22 jugadores y la pelota** en todo momento (les pone una caja y su dorsal).
2. **Dibuja un Radar 2D en vivo** (un minimapa del campo de fútbol visto desde arriba).
3. **Encuentra automáticamente las mejores jugadas**:
   - ⚽ Goles y disparos a puerta.
   - ⚠️ Faltas y tarjetas.
   - 🛡️ Recuperaciones y pérdidas de balón.
4. **Calcula estadísticas físicas y tácticas**: Cuántos kilómetros corrió cada jugador, su velocidad máxima (km/h) y sus mapas de calor (dónde estuvo parado).
5. **Pizarra táctica (Telestrator)**: Te permite dibujar flechas, focos de luz sobre los jugadores y medir la distancia exacta en metros entre líneas.

---

## 2. Cómo Usar la Interfaz Paso a Paso

### 🎬 A. El Reproductor de Vídeo Inteligente
- **Espacio**: Pausa o reproduce el vídeo.
- **Flechas Izquierda / Derecha**: Avanza o retrocede cuadro a cuadro para ver faltas polémicas o jugadas al milímetro.
- **Botones de Zoom**: Te permiten acercar la cámara panorámica a una zona específica del campo (como hace la cámara Veo).

### ✏️ B. La Pizarra de Dibujo (Telestrator)
En la barra de herramientas arriba del vídeo tienes:
- **Flecha (`A`)**: Haz clic en un jugador y arrastra hacia donde dio el pase o hizo el desmarque.
- **Foco / Spotlight (`S`)**: Haz clic sobre un jugador para iluminarlo y oscurecer el resto del campo. ¡Ideal para charlas técnicas con los futbolistas!
- **Medidor de Metros (`D`)**: Haz clic en dos jugadores para ver la distancia exacta en metros entre ellos (ej: `14.2 m`).
- **Captura HD (`Cámara`)**: Toma una foto del fotograma con tus dibujos para enviársela por WhatsApp o imprimirla.

### 🎯 C. Clips y Highlights Automáticos
A la derecha tienes la lista de todos los momentos clave detectados por la IA:
- Pulsa el botón **"Ver Clip"** de cualquier evento (por ejemplo, *⚽ Gol de Vinicius* o *⚠️ Falta de Walker*) y el reproductor saltará automáticamente a ese segundo exacto para mostrártelo en bucle.
- Puedes filtrar por: **Todos**, **Goles & Tiros**, **Faltas** o **Pérdidas**.

### 🔥 D. Mapas de Calor (Heatmaps)
Haz clic en **"Radar 2D & Heatmaps"** en la barra superior o en **"Ver Heatmaps"**:
- Selecciona cualquier jugador de la lista.
- Verás un mapa térmico en el campo 2D que muestra con colores rojo/amarillo por qué zonas del campo se movió más, cuántos kilómetros corrió y cuántos sprints hizo a más de 24 km/h.

### 🤖 E. Asistente Táctico de IA
En la pestaña **"Asistente Táctico IA"** encontrarás:
- Un informe automático con las fortalezas, errores defensivos y consejos para el segundo tiempo.
- Un **Chat interactivo** donde puedes escribir preguntas como *"¿Cómo estuvo la defensa?"* o *"¿Quién fue el mejor jugador?"* y la IA te responderá al instante.

### 📥 F. Exportar Informes
Haz clic en el botón superior **"Exportar Informe"**:
- Puedes descargar el **JSON completo** para sistemas profesionales o el **CSV para Excel** con las notas y distancias de cada jugador.

---

## 3. Cómo Ejecutar el Programa en tu Ordenador

1. Abre una terminal en la carpeta `E:\Camilnet\CamiLytics`.
2. Instala las dependencias:
   ```bash
   npm install
   ```
3. Inicia el servidor de desarrollo:
   ```bash
   npm run dev
   ```
4. Se abrirá automáticamente tu navegador en `http://localhost:3000`. ¡Listo!
