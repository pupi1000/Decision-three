# Informe de Implementación y Validación — FEAT-06 (Exportación Académica PDF / PNG Limpio)

**Identificador:** `FEAT-06`  
**Actividad en Anexo 3:** Actividad 13 — Módulo de exportación de árbol resuelto a PDF y PNG limpio  
**Fecha de ejecución:** `01/12/2026`  
**Repositorio:** `C:\Users\Viviana\Documents\GitHub\Decision-three` (rama `develop`)

---

## 1. Resumen de Auditoría Inicial (Fase 1)

- `canvas_ui.js` ya disponía de `exportPNG()` y `exportSVG()` mediante construcción offscreen (`renderConnectorsEx`, `renderNodesEx`), pero:
  1. `exportPNG()` exportaba únicamente en tema oscuro (`#0d1118`) inadecuado para tareas o exámenes impresos, usaba `HGAP * 0.38` fijo y redondeaba probabilidades a `.toFixed(0)%` sin verificar `hasTreeProbabilityErrors(tree)`.
  2. No existía ningún mecanismo de exportación a documento **PDF** ni configuración de encabezado académico con nombre de materia.
  3. No existía tabla de alternativas evaluadas ni trayectoria paso a paso en documento descargable.

---

## 2. Cambios Técnicos Implementados (Fase 2)

1. **Nuevo módulo dedicado [src/export/academic-exporter.js](file:///C:/Users/Viviana/Documents/GitHub/Decision-three/src/export/academic-exporter.js):**
   - `buildSolvedSnapshot()`: clona el árbol con `JSON.parse(JSON.stringify(tree))`, ejecuta `calcEV` / `calcCE` y `calcLayout` sobre el clon sin alterar zoom, selección ni árbol vivo, y calcula límites exactos `(minX, minY, maxX, maxY)` evitando recortes.
   - `exportCleanPNG()`: genera PNG limpio de alta resolución (`2x`, con tope seguro para árboles grandes) sobre tema claro académico por defecto (u oscuro opcional), excluyendo Ribbon, barra lateral, minimapa y controles flotantes, destacando la ruta óptima.
   - `buildAcademicPdfBytes()` / `exportPDF()`: generador binario PDF 1.4 nativo sin dependencias externas (codificación WinAnsi completa para tildes/ñ, tabla `xref` exacta en bytes y XObject JPEG de `2.5x`) que incluye encabezado con nombre de materia, leyenda de simbología, gráfico limpio del árbol resuelto, resumen ejecutivo, tabla de alternativas evaluadas, trayectoria paso a paso e interpretación académica, paginando automáticamente en 1 página para árboles compactos y 2 páginas para árboles grandes.
2. **Integración UI en Ribbon y Modal:**
   - [src/ui/components/buttons.js](file:///C:/Users/Viviana/Documents/GitHub/Decision-three/src/ui/components/buttons.js): icono `export-pdf`.
   - [src/ui/toolbar.js](file:///C:/Users/Viviana/Documents/GitHub/Decision-three/src/ui/toolbar.js): acciones `PNG Limpio` (`export-png`) y `Documento PDF` (`export-pdf`) en `tab-exportar`.
   - [src/ui/ui-events.js](file:///C:/Users/Viviana/Documents/GitHub/Decision-three/src/ui/ui-events.js): despacho hacia `openPdfExportModal()` / `exportPDF()`.
   - [index.html](file:///C:/Users/Viviana/Documents/GitHub/Decision-three/index.html): modal `#modal-pdf-export` y carga de `src/export/academic-exporter.js`.

---

## 3. Resultados de Pruebas E2E y Evidencias (Fase 3)

Ejecutadas en Microsoft Edge headless vía Chrome DevTools Protocol (`0` errores de consola):

- **Prueba 1 — Árbol pequeño (`¿Lanzar?`, 5 nodos, 3 niveles):**
  - `EVIDENCIA_02_PNG_Limpio_Arbol_Pequeno.png` (`1320x664 px`): árbol limpio sin controles UI, ruta óptima `Lanzar` (`VE: $82.000`).
  - `EVIDENCIA_04_PDF_Academico_Arbol_Pequeno.pdf` (`85,999 bytes`, `1 página`): encabezado con materia, gráfico limpio con marco completo, tabla de alternativas y ruta óptima coherentes, estado vivo (`vp`, `tree`, `utilityMode`, `optimizeMode`) preservado al 100 %.
- **Prueba 2 — Árbol complejo (`Expansión Planta Industrial`, 18 nodos, 5 niveles):**
  - `EVIDENCIA_05_PNG_Limpio_Arbol_Grande.png` (`2200x1784 px`): legible sin superposiciones ni recortes.
  - `EVIDENCIA_06_PDF_Academico_Arbol_Grande.pdf` (`351,804 bytes`, `2 páginas`): página 1 dedicada íntegramente al árbol legible y página 2 al resumen y tabla (`Planta Automatizada`, `VE: $126.850`).
- **Prueba 3 — Regresión:** `exportSVG`, `handleExportSummary`, `openBayes`/`BayesEngine` y `openVEIP` verificados operativos (`true`).
