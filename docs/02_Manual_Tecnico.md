# Manual Técnico y Guía de Desarrollo — DecisionTree Pro

**Versión:** `v5.0.0` (AIGENOTECH)  
**Audiencia:** Ingenieros de Software, Mantenedores y Desarrolladores

---

## 1. Stack Tecnológico y Estructura de Directorios

DecisionTree Pro está construido con **Vanilla JavaScript (ES6+)** sin empaquetadores ni sintaxis `import`/`export`, **HTML5**, **SVG** para el lienzo vectorial y **CSS3** modular. Esto garantiza ejecución inmediata mediante doble clic sobre `index.html` (`file:///`).

```text
decisionthree/
├── index.html                  # Documento principal, estructura DOM, modales y carga de scripts
├── tree_engine.js              # Motor matemático: Rollback, Bayes, VEIP, VEIM, validación y XLSX/CSV
├── canvas_ui.js                # Motor gráfico SVG, layout, eventos de ratón, zoom, minimapa e historial
├── styles.css                  # Estilos base, variables CSS, modales, barra multi-página y manual
├── ejemplo_veip_hillier.json   # Caso de prueba canónico de Hillier & Lieberman
├── src/
│   └── ui/
│       ├── ui.js               # Punto de entrada DecisionTreeUI.init() y observador setupStateSync()
│       ├── ribbon.js           # Definición y renderizado de las 5 pestañas del Ribbon
│       ├── tabs.js             # Navegación entre pestañas del Ribbon
│       ├── toolbar.js          # Sincronización visual de botones MAX/MIN y selección
│       ├── ui-events.js        # Despachador centralizado de acciones del Ribbon
│       ├── pages.js            # Gestor multi-página (sessionStorage), modales de página y ayuda
│       └── components/
│           ├── buttons.js      # Constructor de botones del Ribbon
│           └── tooltips.js     # Sistema de tooltips de interfaz
├── styles/
│   ├── layout.css              # Layout principal, Titlebar, Sidebar y modo presentación
│   ├── ribbon.css              # Estilos de la barra Ribbon superior
│   ├── toolbar.css             # Estilos de botones y grupos de herramientas
│   └── modals.css              # Estilos complementarios de modales
├── scratch/                    # Scripts de pruebas unitarias en Node.js
│   ├── test_bug04_and_veim.js
│   └── test_feat09_enhancements.js
└── docs/                       # Documentación técnica y evidencias de auditoría
```

---

## 2. Modelo de Datos y Gestión de Estado

### 2.1 Esquema del Objeto Árbol y Nodos
Cada árbol en `tree_engine.js` es una estructura recursiva JSON. A continuación se detalla el esquema real de un nodo:

```json
{
  "id": "C1",
  "type": "chance",
  "label": "Lanzar",
  "value": -50000,
  "prob": null,
  "cost": 0,
  "probLabel": "prior",
  "children": [
    {
      "id": "T1",
      "type": "terminal",
      "label": "Alta demanda",
      "value": 200000,
      "prob": 0.60,
      "children": []
    }
  ]
}
```

- **Propiedades persistentes:** `id` (string único), `type` (`"decision"` | `"chance"` | `"terminal"`), `label` (nombre visible), `value` (pago o costo base), `prob` (probabilidad $\in [0, 1]$ o `null`), `cost` (costo opcional de rama), `probLabel` (`"prior"` | `"likelihood"` | `"posterior"` | `"marginal"` | `null`), `children` (arreglo de nodos hijos).
- **Propiedades transitorias (calculadas en tiempo de ejecución):** `_ev` (Valor Esperado), `_ce` (Equivalente Cierto), `_optimal` (booleano de ruta óptima), `_isChosen` (rama elegida en decisión), `hasProbabilityError` y `probSum` (estado de validación en nodos de azar). Al serializar con `saveJSON()`, las propiedades con prefijo `_` se omiten automáticamente.

### 2.2 Gestión de Estado Multi-Página (`src/ui/pages.js`)
El módulo `DecisionTreeUI.Pages` mantiene un arreglo `pages` en memoria sincronizado con `sessionStorage` (`dtp_pages_session_v2`), lo que garantiza iniciar siempre limpio con `Página-1` al abrir una nueva sesión:
- Cada objeto de página almacena de forma **independiente**: `{ id, name, treeData, optimizeMode, utilityMode, vp, selectedNodeId, history, historyIdx }`.
- **Numeración sin huecos:** `getNextAvailablePageName()` inspecciona los nombres `Página-N` existentes y asigna el menor entero positivo disponible $k \ge 1$.
- **Independencia de criterios:** Al conmutar con `switchPage(targetPageId)`, se guarda el `optimizeMode` (`'max'` o `'min'`) y el árbol de la página saliente, y se restaura el de la página entrante invocando `setOptimizeMode()` y `window.setTree()`.

---

## 3. Fundamento Matemático y Algoritmos Implementados

### 3.1 Rollback (Inducción hacia Atrás) — `calcEV(node)` y `calcCE(node)`
1. **Validación previa (`validateNodeProbabilities`):** En todo nodo de azar, cada rama debe cumplir $0 \le p_i \le 1$ y la suma total debe satisfacer:
   $$\left| \sum_{i=1}^{k} p_i - 1.00 \right| \le 0.001$$
   Si existe error (`hasTreeProbabilityErrors`), el motor bloquea el cálculo (`_ev = null`) y limpia las banderas óptimas (`clearOptimalFlags`).
2. **Nodos Terminales:** $\text{VE}(n) = \text{value}(n)$.
3. **Nodos de Azar:** Descontando costos netos de ramas intermedias (`branchCost`), el valor esperado es:
   $$\text{VE}(n) = \text{value}(n) + \sum_{c \in \text{children}(n)} p_c \cdot (\text{VE}(c) - \text{cost}_c)$$
4. **Nodos de Decisión:** Selecciona la rama óptima según `optimizeMode`:
   $$\text{VE}(n) = \begin{cases} \max_{c} (\text{VE}(c) - \text{cost}_c) & \text{si } \text{optimizeMode} = \text{'max'} \\ \min_{c} (\text{VE}(c) - \text{cost}_c) & \text{si } \text{optimizeMode} = \text{'min'} \end{cases}$$
5. **Propagación de Ruta Óptima (`propagateOptimalPath`):** Propaga `_optimal = true` de forma continua desde la raíz únicamente por las ramas elegidas en nodos de decisión y todas las ramas activas de los nodos de azar alcanzados.

### 3.2 Análisis Bayesiano — `runBayes()`
Dadas las probabilidades *a priori* $P(\theta_i)$ y las verosimilitudes $P(z_j \mid \theta_i)$:
- **Probabilidad Conjunta:** $P(\theta_i \cap z_j) = P(\theta_i) \cdot P(z_j \mid \theta_i)$
- **Probabilidad Marginal de la Señal:** $P(z_j) = \sum_{i} P(\theta_i \cap z_j)$
- **Probabilidad a Posteriori:**
  $$P(\theta_i \mid z_j) = \frac{P(\theta_i) \cdot P(z_j \mid \theta_i)}{P(z_j)}$$

### 3.3 VEIP, VEIM y Eficiencia — `calculateVEIP()` y `calculateVEIM()`
- **Valor Esperado bajo Certidumbre ($\text{VEcIP}$):** Suma ponderada por $P(\theta_i)$ del mejor resultado posible en cada estado de la naturaleza $\theta_i$.
- **Valor Esperado de la Información Perfecta ($\text{VEIP}$):**
  $$\text{VEIP} = |\text{VEcIP} - \text{VE}_{\text{sin información}}|$$
- **Valor Esperado de la Información Muestral ($\text{VEIM}$):**
  $$\text{VEIM} = |\text{VE}_{\text{con muestreo (sin costo)}} - \text{VE}_{\text{sin información}}|$$
- **Eficiencia de la Información:**
  $$\eta = \frac{\text{VEIM}}{\text{VEIP}} \times 100\%$$

---

## 4. Motor Gráfico y Renderizado UI (`canvas_ui.js`)

1. **Cálculo de Layout (`calcLayout` en `tree_engine.js`):** Asigna coordenadas $(x, y)$ recursivamente usando constantes `NW = 110`, `NH = 48`, `NW_TERM = 128`, `HGAP = 110` y `VGAP = 22`.
2. **Dibujo SVG (`render`, `drawConnectors`, `drawNodes`):** Dibuja curvas cúbicas de Bézier entre nodos padre e hijo, aplicando estilos dorados continuos a las ramas con `_optimal === true` y líneas punteadas a las descartadas.
3. **Clamping del Menú Contextual (`openContextMenu`):** Mide `offsetWidth`, `offsetHeight`, la altura del Ribbon superior (`ribbonHeight`) y la barra inferior (`bottomMargin = 40`) para ajustar `(left, top)` y evitar desbordamientos fuera del viewport.
4. **Cierre Automático de Menús:** Los menús flotantes (`#ctx-menu`, `#page-ctx-menu`, `#pages-index-menu`) implementan cierre por `mouseleave` y captura global de clics (`capture: true`).

---

## 5. Flujo de Versiones (Git Flow) y Guía de Ejecución

### Ejecución Local
1. Clonar el repositorio.
2. Abrir `index.html` directamente con doble clic en cualquier navegador moderno (Chrome, Edge, Firefox) bajo protocolo `file:///`.
3. Para ejecutar pruebas unitarias en Node.js:
   ```powershell
   node scratch/test_feat09_enhancements.js
   ```

### Estructura de Ramas y Changelog Técnico
- **`main`:** Rama estable de producción.
- **`develop`:** Rama de integración continua.
- **`feature/*` y `bugfix/*`:** Ramas de desarrollo por funcionalidad o corrección.

**Resumen de Versiones:**
- **Sprint 1 (Modularización y Estabilización Matemática):**
  - `FEAT-01`: Desacoplamiento del monolito en `tree_engine.js`, `canvas_ui.js` y `styles.css`.
  - `BUG-01`: Validación estricta de probabilidades $[0, 1]$ y $\sum p_i = 1.00$.
  - `BUG-02`: Continuidad de ruta óptima (`propagateOptimalPath`) y deducción neta de costos intermedios.
  - `FEAT-02` & `FEAT-03`: Implementación de módulos automatizados para `VEIP` y `VEIM`.
- **Sprint 2 (Interfaz Ribbon, Bayes Avanzado y Multi-Página):**
  - `FEAT-04` & `FEAT-06`: Nueva interfaz Ribbon (`src/ui/`) con 5 pestañas y exportación Retina 2x.
  - `FEAT-07` & `FEAT-08`: Refinamiento visual del módulo bayesiano y exportación a Excel `.xlsx` (5 hojas) y `.csv`.
  - `FEAT-09`: Barra inferior multi-página independiente, modales estilizados de renombrar/eliminar, *clamping* del menú contextual y Manual de Usuario interactivo (`#modal-help`).
