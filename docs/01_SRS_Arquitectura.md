# Especificación de Requisitos de Software (SRS) y Arquitectura del Sistema — DecisionTree Pro

**Versión del Sistema:** `v5.0.0` (AIGENOTECH)  
**Estándares de Referencia:** IEEE 830 / ISO/IEC/IEEE 29148 & *Operations Research* (Eppen, Gould, Schmidt / Hillier & Lieberman / Taha)

---

## 1. Introducción y Propósito

**DecisionTree Pro** es una aplicación web interactiva de análisis cuantitativo diseñada para el modelado, resolución y evaluación financiera de problemas de decisión bajo incertidumbre mediante **Árboles de Decisión**.

### 1.1 Problema que resuelve
En la toma de decisiones estratégicas y operativas, los analistas enfrentan escenarios secuenciales con múltiples alternativas, eventos aleatorios y costos intermedios. DecisionTree Pro resuelve:
1. **Modelado visual estructurado:** Construcción jerárquica de nodos de Decisión ($\square$), Azar ($\bigcirc$) y Terminales ($\triangleright$).
2. **Validación probabilística estricta:** Garantiza el cumplimiento de los axiomas de Kolmogorov ($0 \le p_i \le 1$ y $\sum p_i = 1.00$) antes de ejecutar cualquier cálculo.
3. **Inducción hacia atrás (Rollback):** Cálculo automático del Valor Esperado ($\text{VE}$) o Equivalente Cierto ($\text{CE}$) con deducción neta de costos intermedios y resaltado de la ruta óptima.
4. **Análisis de Información:** Evaluación del **Teorema de Bayes** (revisión de probabilidades *a priori* mediante verosimilitudes), **VEIP** (Valor Esperado de la Información Perfecta) y **VEIM** (Valor Esperado de la Información Muestral y su eficiencia).

---

## 2. Alcance y Módulos del Sistema

El sistema opera 100% del lado del cliente (*Client-Side*) bajo una arquitectura modular desacoplada sin dependencias externas de compilación:

| Módulo / Archivo | Responsabilidad Principal |
| :--- | :--- |
| **`index.html`** | Estructura semántica del DOM: Titlebar, montaje del Ribbon, Sidebar de resultados, Lienzo SVG, Barra inferior multi-página y Modales (`#modal-help`, `#modal-rename-page`, `#modal-delete-page`, `#modal-value-info`, `#bayes-overlay`, etc.). |
| **`tree_engine.js`** | Motor matemático puro: estado del árbol (`tree`), validación de probabilidades (`validateNodeProbabilities`), cálculo de Rollback (`calcEV`, `calcCE`), Teorema de Bayes (`runBayes`), `calculateVEIP`, `calculateVEIM`, serialización JSON y exportación XLSX/CSV. |
| **`canvas_ui.js`** | Motor gráfico SVG y controlador de interacción: renderizado de nodos/curvas (`render`, `drawConnectors`, `drawNodes`), zoom/pan, minimapa (`updateMinimap`), menús contextuales con *clamping*, historial Undo/Redo (`snapshot`, `undo`, `redo`) y exportación PNG/SVG. |
| **`src/ui/ribbon.js`** | Definición declarativa y renderizado de la barra de herramientas superior tipo Ribbon con 5 pestañas (*Inicio*, *Modelado*, *Métodos Cuantitativos*, *Vista*, *Exportar*) y botón de Ayuda (`? Ayuda / Manual`). |
| **`src/ui/tabs.js`** | Controlador de navegación entre las 5 pestañas del Ribbon sin recargar el lienzo (`switchTo`). |
| **`src/ui/toolbar.js`** | Sincronización reactiva de botones de optimización (`syncOptimizeMode` para MAX/MIN) y estado de selección (`syncSelectionState`). |
| **`src/ui/ui-events.js`** | Delegación centralizada de eventos del Ribbon (`dispatchAction`), apertura de modales y enlace bidireccional de `optimizeMode`. |
| **`src/ui/pages.js`** | Gestor multi-página estilo Excel/Draw.io (`DecisionTreeUI.Pages`): creación sin huecos (`getNextAvailablePageName`), conmutación independiente (`switchPage`), persistencia en `sessionStorage` y controladores de modales de ayuda/renombrar/eliminar. |
| **`src/ui/ui.js`** | Orquestador de arranque (`DecisionTreeUI.init`) y observador de sincronización de estado con la Titlebar (`setupStateSync`). |
| **`src/ui/components/`** | Componentes reutilizables (`buttons.js`, `tooltips.js`) para la construcción consistente de controles del Ribbon. |
| **`styles.css` & `styles/`** | Hojas de estilo modulares (`layout.css`, `ribbon.css`, `toolbar.css`, `modals.css`) con tema oscuro corporativo (`#18181b`, `#141923`, `#3BA2A4`, `#38bdf8`). |

---

## 3. Requerimientos Funcionales (RF) y No Funcionales (RNF)

### 3.1 Requerimientos Funcionales

| ID | Nombre | Descripción | Prioridad | Estado |
| :--- | :--- | :--- | :--- | :--- |
| **RF-01** | Gestión de Nodos | Crear, editar, insertar en rama, copiar/pegar subárboles, cambiar tipo (Decisión `□`, Azar `○`, Terminal `▷`) y eliminar nodos del árbol. | Alta | Implementado |
| **RF-02** | Validación Probabilística | Validar que cada probabilidad cumpla $p_i \in [0, 1]$ y que la suma por nodo de azar sea $\sum p_i = 1.00 \pm 0.001$, bloqueando el Rollback en caso de error. | Alta | Implementado |
| **RF-03** | Cálculo de Rollback | Ejecutar inducción hacia atrás (`calcEV`) soportando criterios **Maximizar (MAX)** y **Minimizar (MIN)**, descontando costos intermedios y marcando la ruta óptima en dorado. | Alta | Implementado |
| **RF-04** | Teoría de Utilidad | Permitir alternar entre Valor Esperado ($\text{VE}$) y Equivalente Cierto ($\text{CE}$) mediante función exponencial de tolerancia al riesgo $R$ (`calcCE`). | Media | Implementado |
| **RF-05** | Calculadora Bayesiana | Calcular matrices de probabilidad conjunta, marginal $P(z_j)$ y *a posteriori* $P(\theta_i \mid z_j)$ aplicando el Teorema de Bayes (`runBayes`). | Alta | Implementado |
| **RF-06** | Cálculo de VEIP | Calcular automáticamente el Valor Esperado bajo Certidumbre ($\text{VEcIP}$), $\text{VEIP} = |\text{VEcIP} - \text{VE}_{\text{óptimo}}|$ y mostrar desglose por estado (`calculateVEIP`). | Alta | Implementado |
| **RF-07** | Cálculo de VEIM y Eficiencia | Calcular $\text{VEIM}$ y Eficiencia $\eta = (\text{VEIM}/\text{VEIP}) \times 100\%$ vinculando matrices bayesianas con el árbol (`calculateVEIM`). | Alta | Implementado |
| **RF-08** | Análisis de Sensibilidad | Evaluar cómo varía la decisión óptima al modificar la probabilidad de una rama en el rango $[0, 1]$ (`runSensitivity`). | Media | Implementado |
| **RF-09** | Gestión Multi-Página | Permitir trabajar con múltiples árboles en pestañas inferiores independientes (árbol, zoom, historial y criterio MAX/MIN por página) con numeración sin huecos. | Alta | Implementado |
| **RF-10** | Exportación Multiformato | Exportar árboles a `.json`, `.png` (Retina 2x), `.svg` y resultados bayesianos a `.xlsx` (5 hojas) y `.csv`. | Media | Implementado |
| **RF-11** | Manual Interactivo | Proveer un modal de ayuda (`#modal-help`) accesible desde el Ribbon con 5 pestañas metodológicas y guía de atajos. | Media | Implementado |

### 3.2 Requerimientos No Funcionales

| ID | Nombre | Descripción | Prioridad | Estado |
| :--- | :--- | :--- | :--- | :--- |
| **RNF-01** | Ejecución Local Autónoma | Compatibilidad total con protocolo `file:///` mediante JavaScript estándar (IIFE / `window`) sin `import`/`export` de ES Modules ni servidores obligatorios. | Crítica | Implementado |
| **RNF-02** | Rendimiento en Tiempo Real | Recálculo y re-renderizado SVG fluido ante ediciones, zoom y arrastre de nodos en árboles de decisión medianos y complejos. | Alta | Implementado |
| **RNF-03** | Modularidad y Mantenibilidad | Separación estricta entre motor matemático (`tree_engine.js`), motor gráfico (`canvas_ui.js`) y capa de interfaz (`src/ui/`). | Alta | Implementado |
| **RNF-04** | Usabilidad Tipo Ribbon | Interfaz inspirada en herramientas profesionales (Office / Draw.io) con barra Ribbon colapsable, menús contextuales con *clamping* y cierre automático (`mouseleave`). | Alta | Implementado |

---

## 4. Arquitectura Actual del Sistema (Client-Side Modular)

La arquitectura sigue un patrón **MVC / Capas Desacopladas en el Cliente**, donde el estado del modelo reside en `tree_engine.js`, la vista y eventos del lienzo en `canvas_ui.js`, y la orquestación de controles modernos en `src/ui/`.

```mermaid
flowchart TB
    subgraph UI["Capa de Interfaz (src/ui/ & styles/)"]
        RIB["ribbon.js / tabs.js\n(Pestañas y Controles)"]
        EVT["ui-events.js\n(Delegación de Acciones)"]
        PAG["pages.js\n(Multi-Página y Modales)"]
        UIORCH["ui.js\n(Orquestador y StateSync)"]
    end

    subgraph VIEW["Motor Gráfico SVG (canvas_ui.js)"]
        RENDER["render() / drawNodes()\n/ drawConnectors()"]
        INTER["Zoom, Pan, Minimapa\nMenú Contextual (Clamping)"]
        HIST["Historial Undo/Redo\nExportación PNG/SVG"]
    end

    subgraph ENGINE["Motor Matemático (tree_engine.js)"]
        STATE["Estado Global: tree,\noptimizeMode, utilityMode"]
        MATH["calcEV() / calcCE()\nvalidateNodeProbabilities()"]
        INFO["runBayes() / calculateVEIP()\ncalculateVEIM()"]
        EXPORT["saveJSON() / downloadBayesXLSX()\ndownloadCurrentBayesCSV()"]
    end

    HTML["index.html (DOM & Contenedores)"] --> UI
    HTML --> VIEW
    HTML --> ENGINE

    EVT -->|"Dispara acciones"| ENGINE
    EVT -->|"Invoca modales/zoom"| VIEW
    PAG <-->|"Guarda/Restaura estado\npor página (sessionStorage)"| STATE
    PAG -->|"Re-renderiza al cambiar pestaña"| RENDER
    VIEW -->|"Consulta cálculos y layout"| MATH
    UIORCH -->|"Sincroniza Titlebar y Ribbon"| STATE
```

### Separación de Responsabilidades
1. **Motor Matemático (`tree_engine.js`):** No manipula el SVG del lienzo; opera exclusivamente sobre estructuras de datos JSON en memoria y ejecuta algoritmos de Investigación Operativa.
2. **Motor Gráfico (`canvas_ui.js`):** Lee el árbol resuelto (`_ev`, `_optimal`, `hasProbabilityError`) y lo traduce a coordenadas cartesianas y curvas cúbicas de Bézier en SVG.
3. **Controladores UI (`src/ui/`):** Gestionan la barra Ribbon, la navegación multi-página y la sincronización reactiva sin acoplarse a la lógica matemática interna.
