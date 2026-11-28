/**
 * ═══════════════════════════════════════════════════════════════════════════
 * DECISIONTREE PRO — UI MODULE: MULTI-PAGES & HELP SYSTEM (FEAT-09)
 * Módulo: src/ui/pages.js
 * Responsabilidad: Gestión de múltiples páginas/pestañas de trabajo en paralelo
 * (estilo Draw.io / Excel), renumeración inteligente consecutiva sin huecos,
 * modal interactivo de renombrado y eliminación, independencia total de configuración (MAX/MIN),
 * cierre automático infalible de menús contextuales y controlador del manual interactivo.
 * ═══════════════════════════════════════════════════════════════════════════
 */

(function(global) {
  'use strict';

  global.DecisionTreeUI = global.DecisionTreeUI || {};

  const SESSION_STORAGE_KEY = 'dtp_pages_session_v2';

  // Estado interno de páginas
  let pages = [];
  let activePageId = 'page-1';
  let activeContextPageId = null;
  let pageIdCounter = 1;
  let renamingPageId = null;
  let deletingPageId = null;

  function generatePageId() {
    return 'page-' + Date.now() + '-' + (pageIdCounter++);
  }

  /**
   * Genera el árbol canónico del ejemplo de Lanzamiento de Producto
   */
  function createLaunchTree() {
    return {
      id: 'D1',
      type: 'decision',
      label: '¿Lanzar?',
      value: 0,
      prob: null,
      children: [
        {
          id: 'C1',
          type: 'chance',
          label: 'Lanzar',
          value: -50000,
          prob: null,
          children: [
            { id: 'T1', type: 'terminal', label: 'Alta demanda', value: 200000, prob: 0.60, children: [] },
            { id: 'T2', type: 'terminal', label: 'Baja demanda', value: 30000, prob: 0.40, children: [] }
          ]
        },
        { id: 'T3', type: 'terminal', label: 'No lanzar', value: 0, prob: null, children: [] }
      ]
    };
  }

  /**
   * Crea una estructura de árbol inicial limpia para nuevas páginas
   */
  function createDefaultTree(name) {
    return {
      id: 'D1',
      type: 'decision',
      label: name || 'Decisión Principal',
      value: 0,
      prob: null,
      children: [
        { id: 'T1', type: 'terminal', label: 'Alternativa 1', value: 1000, prob: null, children: [] },
        { id: 'T2', type: 'terminal', label: 'Alternativa 2', value: 0, prob: null, children: [] }
      ]
    };
  }

  /**
   * Calcula el menor número entero positivo disponible k >= 1 para "Página-k"
   * garantizando que nunca queden huecos de numeración tras eliminar o renombrar páginas.
   */
  function getNextAvailablePageName() {
    const used = new Set();
    pages.forEach(p => {
      if (!p.name) return;
      const m = p.name.trim().match(/^P[áa]gina-(\d+)$/i);
      if (m) {
        const num = parseInt(m[1], 10);
        if (!isNaN(num) && num > 0) {
          used.add(num);
        }
      }
    });
    let n = 1;
    while (used.has(n)) {
      n++;
    }
    return 'Página-' + n;
  }

  /**
   * Carga el estado de las páginas desde sessionStorage si existe en la sesión activa
   */
  function loadFromStorage() {
    try {
      if (typeof sessionStorage === 'undefined') return false;
      const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (data && Array.isArray(data.pages) && data.pages.length > 0) {
        pages = data.pages;
        // Al abrir index.html fresco, la página número 1 es siempre la activa por defecto
        activePageId = 'page-1';

        // 1. Garantizar que Página-1 siempre exista y sea la hoja base con el ejemplo de lanzamiento
        let p1 = pages.find(p => p.name === 'Página-1');
        let restoredP1 = false;
        if (!p1) {
          restoredP1 = true;
          if (pages[0] && (!pages[0].name || (pages[0].name === 'Página-2' && pages.length === 1))) {
            pages[0].name = 'Página-1';
            pages[0].id = 'page-1';
            p1 = pages[0];
          } else {
            pages.forEach((p, idx) => {
              if (p.id === 'page-1') p.id = 'page-prev-' + idx;
            });
            p1 = {
              id: 'page-1',
              name: 'Página-1',
              treeData: createLaunchTree(),
              optimizeMode: 'max',
              utilityMode: 'none',
              vp: { x: 40, y: 40, scale: 1 },
              selectedNodeId: null,
              history: [],
              historyIdx: -1
            };
            pages.unshift(p1);
          }
        }

        // 2. Garantizar que Página-1 esté SIEMPRE en la primera posición (índice 0)
        const p1Index = pages.findIndex(p => p.name === 'Página-1');
        if (p1Index > 0) {
          const [foundP1] = pages.splice(p1Index, 1);
          pages.unshift(foundP1);
        }

        // Si Página-1 no tiene árbol cargado o tiene un dummy vacío, asignarle el ejemplo canónico de lanzamiento
        if (!pages[0].treeData || (pages[0].treeData.label === 'Decisión Principal' && (!pages[0].treeData.children || pages[0].treeData.children.length <= 2))) {
          pages[0].treeData = createLaunchTree();
        }

        // Asegurar que todas las páginas tengan optimizeMode y utilityMode definidos
        pages.forEach(p => {
          if (!p.optimizeMode) p.optimizeMode = 'max';
          if (!p.utilityMode) p.utilityMode = 'none';
        });

        // Al abrir index.html, siempre activar Página-1
        activePageId = pages[0].id;

        // 3. Garantizar que todos los IDs sean únicos
        const seenIds = new Set();
        pages.forEach((p, idx) => {
          if (!p.id || seenIds.has(p.id)) {
            p.id = 'page-' + Date.now() + '-' + idx;
          }
          seenIds.add(p.id);
        });

        return true;
      }
    } catch (e) {
      console.warn('[DecisionTreeUI.Pages] Error cargando desde sessionStorage:', e);
    }
    return false;
  }

  /**
   * Guarda el estado de páginas en sessionStorage
   */
  function saveToStorage() {
    try {
      if (typeof sessionStorage === 'undefined') return;

      // Sincronizar estado en caliente de la página activa
      const current = pages.find(p => p.id === activePageId);
      const liveTree = (typeof window !== 'undefined' && typeof window.getTree === 'function')
        ? window.getTree()
        : ((typeof window !== 'undefined' && window.tree) ? window.tree : null);
      if (current && liveTree) {
        current.treeData = JSON.parse(JSON.stringify(liveTree));
        const liveVp = (typeof window !== 'undefined' && window.vp) ? window.vp : null;
        if (liveVp) current.vp = { ...liveVp };
        const liveSel = (typeof window !== 'undefined' && window.selectedNode) ? window.selectedNode : null;
        current.selectedNodeId = liveSel ? liveSel.id : null;
        if (typeof window !== 'undefined' && typeof window.getHistory === 'function') {
          current.history = [...window.getHistory()];
        }
        current.historyIdx = (typeof window !== 'undefined' && typeof window.historyIdx !== 'undefined') ? window.historyIdx : -1;

        // Persistir modo de optimización independiente
        const curOpt = (typeof optimizeMode !== 'undefined') ? optimizeMode : (global.optimizeMode || 'max');
        current.optimizeMode = curOpt;
        if (typeof utilityMode !== 'undefined') {
          current.utilityMode = utilityMode;
        } else if (typeof global.utilityMode !== 'undefined') {
          current.utilityMode = global.utilityMode;
        }
      }

      const payload = {
        pages: pages,
        activePageId: activePageId
      };
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(payload));
    } catch (e) {
      console.warn('[DecisionTreeUI.Pages] Error guardando en sessionStorage:', e);
    }
  }

  const PagesAPI = {
    /**
     * Inicializa la barra inferior de páginas y restaura la sesión
     */
    init: function() {
      const container = document.getElementById('pages-tabs-container');
      if (!container) return;

      // Limpiar datos obsoletos de versiones previas en localStorage para evitar acumulación residual
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem('dtp_pages_session_v1');
          localStorage.removeItem('dtp_pages_session_v2');
        }
      } catch (e) {}

      const hasSession = loadFromStorage();

      if (!hasSession || pages.length === 0) {
        const liveTree = (typeof window !== 'undefined' && window.tree) ? window.tree : ((typeof global !== 'undefined' && global.tree) ? global.tree : null);
        const currentTree = liveTree
          ? JSON.parse(JSON.stringify(liveTree))
          : createLaunchTree();

        pages = [{
          id: 'page-1',
          name: 'Página-1',
          treeData: currentTree,
          optimizeMode: (typeof optimizeMode !== 'undefined') ? optimizeMode : (global.optimizeMode || 'max'),
          utilityMode: (typeof utilityMode !== 'undefined') ? utilityMode : 'none',
          vp: (typeof global.vp !== 'undefined') ? { ...global.vp } : { x: 40, y: 40, scale: 1 },
          selectedNodeId: (typeof global.selectedNode !== 'undefined' && global.selectedNode) ? global.selectedNode.id : null,
          history: (typeof global.history !== 'undefined') ? [...global.history] : [JSON.stringify(currentTree)],
          historyIdx: (typeof global.historyIdx !== 'undefined') ? global.historyIdx : 0
        }];
        activePageId = 'page-1';
        saveToStorage();
      } else {
        // Al abrir index.html, siempre iniciar activando la Página-1 como página principal
        activePageId = 'page-1';
        const active = pages.find(p => p.id === activePageId) || pages[0];
        activePageId = active.id;

        // Restaurar optimización independiente
        const restoredOpt = active.optimizeMode || 'max';
        if (typeof global.setOptimizeMode === 'function') {
          global.setOptimizeMode(restoredOpt);
        } else {
          if (typeof optimizeMode !== 'undefined') optimizeMode = restoredOpt;
          if (typeof global.optimizeMode !== 'undefined') global.optimizeMode = restoredOpt;
          if (global.DecisionTreeUI && global.DecisionTreeUI.Toolbar) {
            global.DecisionTreeUI.Toolbar.syncOptimizeMode(restoredOpt);
          }
          const tbMode = document.getElementById('titlebar-mode');
          if (tbMode) {
            tbMode.textContent = restoredOpt === 'max' ? 'MAX' : 'MIN';
            tbMode.className = `titlebar-badge badge-mode ${restoredOpt}`;
          }
        }

        if (active.treeData) {
          const restoredTree = JSON.parse(JSON.stringify(active.treeData));
          if (typeof window !== 'undefined' && typeof window.setTree === 'function') {
            window.setTree(restoredTree);
          } else {
            if (typeof window !== 'undefined') window.tree = restoredTree;
            if (typeof globalThis !== 'undefined') globalThis.tree = restoredTree;
          }
        }
        if (active.vp && typeof global.vp !== 'undefined') {
          global.vp.x = active.vp.x;
          global.vp.y = active.vp.y;
          global.vp.scale = active.vp.scale;
          if (typeof global.applyViewport === 'function') global.applyViewport();
        }
        if (active.history && active.history.length > 0 && typeof global.history !== 'undefined') {
          global.history.length = 0;
          global.history.push(...active.history);
          global.historyIdx = active.historyIdx;
          if (typeof global.updateUndoRedoBtns === 'function') global.updateUndoRedoBtns();
        }
        if (typeof global.render === 'function') global.render();
        if (typeof global.updateStats === 'function') global.updateStats();
      }

      this.render();
      this.bindGlobalEvents();
    },

    /**
     * Sincroniza el árbol activo en caliente (invocado desde snapshot/edición)
     */
    syncActiveTree: function() {
      saveToStorage();
    },

    saveToStorage: function() {
      saveToStorage();
    },

    /**
     * Renderiza las pestañas de páginas en la barra inferior
     */
    render: function() {
      const container = document.getElementById('pages-tabs-container');
      if (!container) return;

      container.innerHTML = '';

      pages.forEach(p => {
        const isActive = p.id === activePageId;
        const tabEl = document.createElement('div');
        tabEl.className = 'page-tab' + (isActive ? ' active' : '');
        tabEl.setAttribute('data-page-id', p.id);
        tabEl.setAttribute('role', 'tab');
        tabEl.setAttribute('aria-selected', isActive ? 'true' : 'false');
        tabEl.title = p.name + (isActive ? ' (Página activa — doble clic para renombrar)' : ' (Clic para cambiar — doble clic para renombrar)');

        const nameSpan = document.createElement('span');
        nameSpan.className = 'page-tab-name';
        nameSpan.textContent = p.name;
        tabEl.appendChild(nameSpan);

        // Flecha de menú contextual de pestaña
        const arrowBtn = document.createElement('span');
        arrowBtn.className = 'page-tab-arrow';
        arrowBtn.innerHTML = '&#9662;'; // ▾
        arrowBtn.title = 'Opciones de página';
        arrowBtn.onclick = (e) => {
          e.stopPropagation();
          this.openContextMenu(e, p.id);
        };
        tabEl.appendChild(arrowBtn);

        // Clic izquierdo: conmutar página y cerrar cualquier menú flotante
        tabEl.onclick = (e) => {
          this.closeContextMenu();
          this.closeIndexMenu();
          if (!arrowBtn.contains(e.target)) {
            PagesAPI.switchPage(p.id);
          }
        };

        // Doble clic: abrir modal de renombrar directamente
        tabEl.ondblclick = (e) => {
          e.stopPropagation();
          this.closeContextMenu();
          global.openRenameModal(p.id);
        };

        // Clic derecho: desplegar menú contextual
        tabEl.oncontextmenu = (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.openContextMenu(e, p.id);
        };

        container.appendChild(tabEl);
      });

      // Asegurar que la pestaña activa quede visible automáticamente
      const activeEl = container.querySelector('.page-tab.active');
      if (activeEl) {
        try {
          activeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
        } catch (e) {}
      }

      // Sincronizar título en la barra superior
      const activePage = pages.find(p => p.id === activePageId);
      if (activePage) {
        const docTitle = document.getElementById('ribbon-doc-title');
        if (docTitle) docTitle.textContent = activePage.name;
      }
    },

    /**
     * Conmuta hacia otra página guardando el estado actual de forma independiente
     */
    switchPage: function(targetPageId) {
      if (!targetPageId || targetPageId === activePageId) return;

      this.closeContextMenu();
      this.closeIndexMenu();

      // 1. Guardar estado de la página saliente
      const current = pages.find(p => p.id === activePageId);
      if (current) {
        const liveTree = (typeof window !== 'undefined' && typeof window.getTree === 'function')
          ? window.getTree()
          : ((typeof window !== 'undefined' && window.tree) ? window.tree : null);
        if (liveTree) {
          current.treeData = JSON.parse(JSON.stringify(liveTree));
        }
        const liveVp = (typeof window !== 'undefined' && window.vp) ? window.vp : null;
        if (liveVp) current.vp = { ...liveVp };
        const liveSel = (typeof window !== 'undefined' && window.selectedNode) ? window.selectedNode : null;
        current.selectedNodeId = liveSel ? liveSel.id : null;
        if (typeof window !== 'undefined' && typeof window.getHistory === 'function') {
          current.history = [...window.getHistory()];
        }
        current.historyIdx = (typeof window !== 'undefined' && typeof window.historyIdx !== 'undefined') ? window.historyIdx : -1;

        // Persistir criterio de optimización independiente
        const curOpt = (typeof optimizeMode !== 'undefined') ? optimizeMode : (global.optimizeMode || 'max');
        current.optimizeMode = curOpt;
        if (typeof utilityMode !== 'undefined') {
          current.utilityMode = utilityMode;
        } else if (typeof global.utilityMode !== 'undefined') {
          current.utilityMode = global.utilityMode;
        }
      }

      // 2. Localizar página entrante
      const next = pages.find(p => p.id === targetPageId);
      if (!next) return;
      activePageId = targetPageId;

      // 3. Restaurar criterio de optimización independiente (MAX / MIN)
      const nextOpt = next.optimizeMode || 'max';
      if (typeof global.setOptimizeMode === 'function') {
        global.setOptimizeMode(nextOpt);
      } else {
        if (typeof optimizeMode !== 'undefined') optimizeMode = nextOpt;
        if (typeof global.optimizeMode !== 'undefined') global.optimizeMode = nextOpt;
        if (global.DecisionTreeUI && global.DecisionTreeUI.Toolbar) {
          global.DecisionTreeUI.Toolbar.syncOptimizeMode(nextOpt);
        }
        const tbMode = document.getElementById('titlebar-mode');
        if (tbMode) {
          tbMode.textContent = nextOpt === 'max' ? 'MAX' : 'MIN';
          tbMode.className = `titlebar-badge badge-mode ${nextOpt}`;
        }
      }
      if (next.utilityMode) {
        if (typeof utilityMode !== 'undefined') utilityMode = next.utilityMode;
        if (typeof global.utilityMode !== 'undefined') global.utilityMode = next.utilityMode;
      }

      // 4. Restaurar árbol en memoria global
      const targetTree = next.treeData ? JSON.parse(JSON.stringify(next.treeData)) : createDefaultTree(next.name);
      if (typeof window !== 'undefined' && typeof window.setTree === 'function') {
        window.setTree(targetTree);
      } else if (typeof window !== 'undefined') {
        window.tree = targetTree;
      }

      // 5. Restaurar selección
      if (typeof window !== 'undefined') {
        window.selectedNode = null;
        if (next.selectedNodeId && typeof findNodeById === 'function') {
          window.selectedNode = findNodeById(targetTree, next.selectedNodeId);
        }
      }

      // 6. Restaurar Viewport independiente
      if (next.vp && typeof window !== 'undefined' && window.vp) {
        window.vp.x = next.vp.x;
        window.vp.y = next.vp.y;
        window.vp.scale = next.vp.scale;
      }

      // 7. Restaurar Historial Undo/Redo independiente
      if (typeof window !== 'undefined' && typeof window.setHistory === 'function') {
        const hist = (next.history && next.history.length > 0) ? next.history : [JSON.stringify(targetTree)];
        const idx = (typeof next.historyIdx === 'number' && next.historyIdx >= 0) ? next.historyIdx : (hist.length - 1);
        window.setHistory(hist, idx);
      }

      // 8. Refrescar interfaz y encuadrar vista
      if (typeof window !== 'undefined' && typeof window.render === 'function') {
        window.render();
      } else if (typeof render === 'function') {
        render();
      }

      if (typeof window !== 'undefined' && typeof window.applyViewport === 'function') {
        window.applyViewport();
      } else if (typeof applyViewport === 'function') {
        applyViewport();
      }

      // Solo encuadrar automáticamente si el viewport no tenía posición personalizada
      if (!next.vp || (next.vp.x === 40 && next.vp.y === 40 && next.vp.scale === 1)) {
        if (typeof window !== 'undefined' && typeof window.fitToScreen === 'function') {
          window.fitToScreen();
        } else if (typeof fitToScreen === 'function') {
          fitToScreen();
        }
      }

      if (typeof window !== 'undefined' && typeof window.updateStats === 'function') {
        window.updateStats();
      }
      if (typeof window !== 'undefined' && typeof window.refreshSelectedPanel === 'function') {
        window.refreshSelectedPanel();
      }
      if (typeof setStatus === 'function') {
        setStatus('Página activa: ' + next.name + ' (' + (nextOpt === 'min' ? 'Minimizar ↓' : 'Maximizar ↑') + ')');
      }

      saveToStorage();
      this.render();
    },

    /**
     * Agrega una nueva página limpia rellenando huecos de numeración
     */
    addNewPage: function(customName) {
      this.closeContextMenu();
      this.closeIndexMenu();

      const newId = generatePageId();
      const name = customName || getNextAvailablePageName();
      const newTree = createDefaultTree(name);

      const newPage = {
        id: newId,
        name: name,
        treeData: newTree,
        optimizeMode: 'max', // Por defecto inicia con criterio MAX independiente
        utilityMode: 'none',
        vp: { x: 40, y: 40, scale: 1 },
        selectedNodeId: null,
        history: [JSON.stringify(newTree)],
        historyIdx: 0
      };
      pages.push(newPage);

      this.switchPage(newId);
      saveToStorage();

      // Desplazar contenedor hacia la derecha para que la nueva pestaña quede visible
      const wrapper = document.getElementById('pages-tabs-wrapper');
      if (wrapper) {
        setTimeout(() => {
          wrapper.scrollLeft = wrapper.scrollWidth;
        }, 40);
      }

      if (typeof global.setStatus === 'function') {
        global.setStatus('✔ Nueva página creada: ' + name);
      }
      return newPage;
    },

    /**
     * Renombra la página especificada.
     * Si no se provee directName, abre el modal interactivo `#modal-rename-page`.
     */
    renamePage: function(pageId, directName) {
      this.closeContextMenu();
      const target = pages.find(p => p.id === (pageId || activePageId));
      if (!target) return;

      if (directName !== undefined && directName !== null) {
        const clean = directName.trim();
        if (clean) {
          target.name = clean;
          this.render();
          saveToStorage();
          if (typeof global.setStatus === 'function') {
            global.setStatus('✔ Página renombrada a: ' + target.name);
          }
        }
        return;
      }

      // Abrir modal interactivo
      global.openRenameModal(target.id);
    },

    /**
     * Duplica la página especificada con todo su árbol y configuración
     */
    duplicatePage: function(pageId) {
      this.closeContextMenu();
      this.closeIndexMenu();

      const target = pages.find(p => p.id === (pageId || activePageId));
      if (!target) return;

      // Sincronizar estado si es la página actual
      if (target.id === activePageId) {
        const liveTree = (typeof window !== 'undefined' && typeof window.getTree === 'function')
          ? window.getTree()
          : ((typeof window !== 'undefined' && window.tree) ? window.tree : null);
        if (liveTree) {
          target.treeData = JSON.parse(JSON.stringify(liveTree));
        }
        const curOpt = (typeof optimizeMode !== 'undefined') ? optimizeMode : (global.optimizeMode || 'max');
        target.optimizeMode = curOpt;
      }

      const dupId = generatePageId();
      const dupName = target.name + ' (Copia)';
      const clonedTree = target.treeData ? JSON.parse(JSON.stringify(target.treeData)) : null;

      const dupPage = {
        id: dupId,
        name: dupName,
        treeData: clonedTree,
        optimizeMode: target.optimizeMode || 'max',
        utilityMode: target.utilityMode || 'none',
        vp: target.vp ? { ...target.vp } : { x: 40, y: 40, scale: 1 },
        selectedNodeId: target.selectedNodeId,
        history: target.history ? [...target.history] : (clonedTree ? [JSON.stringify(clonedTree)] : []),
        historyIdx: target.historyIdx >= 0 ? target.historyIdx : 0
      };
      pages.push(dupPage);

      this.switchPage(dupId);
      saveToStorage();

      const wrapper = document.getElementById('pages-tabs-wrapper');
      if (wrapper) {
        setTimeout(() => {
          wrapper.scrollLeft = wrapper.scrollWidth;
        }, 40);
      }

      if (typeof global.setStatus === 'function') {
        global.setStatus('✔ Página duplicada con éxito: ' + dupName);
      }
      return dupPage;
    },

    /**
     * Elimina la página especificada protegiendo siempre la primera pestaña base (Página-1)
     */
    deletePage: function(pageId, skipConfirm) {
      this.closeContextMenu();
      this.closeIndexMenu();

      const targetId = pageId || activePageId;
      const idx = pages.findIndex(p => p.id === targetId);
      if (idx === -1) return false;

      const target = pages[idx];

      // 1. Protección de la única página de trabajo
      if (pages.length <= 1) {
        if (typeof global.showAlertPageModal === 'function') {
          global.showAlertPageModal('No es posible eliminar la única página de trabajo. El proyecto debe contener al menos una página.');
        } else if (typeof global.setStatus === 'function') {
          global.setStatus('⚠ Debe haber al menos una página de trabajo activa.');
        }
        return false;
      }

      // 2. Protección estricta de la primera pestaña base (Página-1)
      if (target.id === 'page-1' || target.name === 'Página-1' || idx === 0) {
        if (typeof global.showAlertPageModal === 'function') {
          global.showAlertPageModal('La <strong>Página-1</strong> es la hoja principal del proyecto y no se puede eliminar. Puedes renombrarla o duplicarla.');
        } else if (typeof global.setStatus === 'function') {
          global.setStatus('⚠ La Página-1 no se puede eliminar.');
        }
        return false;
      }

      // 3. Confirmación: Si no viene confirmado, abrir modal interactivo elegante
      if (!skipConfirm) {
        if (typeof global.openDeleteModal === 'function') {
          global.openDeleteModal(target.id);
        }
        return false;
      }

      // 4. Eliminación efectiva
      pages.splice(idx, 1);

      // Si se eliminó la página activa, conmutar a la adyacente anterior
      if (targetId === activePageId) {
        const nextIdx = Math.max(0, idx - 1);
        const nextTarget = pages[nextIdx];
        activePageId = null;
        this.switchPage(nextTarget.id);
      } else {
        this.render();
      }

      saveToStorage();

      if (typeof global.setStatus === 'function') {
        global.setStatus('✔ Página eliminada: ' + target.name);
      }
      return true;
    },

    /**
     * Abre el menú contextual de opciones sobre una pestaña
     */
    openContextMenu: function(e, pageId) {
      if (e) {
        if (typeof e.preventDefault === 'function') e.preventDefault();
        if (typeof e.stopPropagation === 'function') e.stopPropagation();
      }

      const menu = document.getElementById('page-ctx-menu');
      if (!menu) return;

      // Si ya está abierto para esta misma página, actuar como toggle y cerrar
      if (menu.style.display === 'block' && activeContextPageId === pageId) {
        this.closeContextMenu();
        return;
      }

      this.closeIndexMenu();

      // Cerrar menú de nodo de lienzo si estuviera abierto
      if (typeof closeContextMenu === 'function') {
        try { closeContextMenu(); } catch (err) {}
      }

      activeContextPageId = pageId;

      // Ocultar opción de eliminar si es la primera página base
      const deleteItem = menu.querySelector('.page-ctx-item.danger');
      if (deleteItem) {
        const target = pages.find(p => p.id === pageId);
        const isBasePage = (pageId === 'page-1' || (target && (target.name === 'Página-1' || pages.indexOf(target) === 0)));
        deleteItem.style.display = isBasePage ? 'none' : 'block';
      }

      menu.style.display = 'block';
      const menuWidth = menu.offsetWidth || 160;
      const menuHeight = menu.offsetHeight || 100;

      let left = e.clientX;
      let top = e.clientY - menuHeight - 6;

      if (left + menuWidth > window.innerWidth - 8) {
        left = window.innerWidth - menuWidth - 8;
      }
      if (top < 10) {
        top = e.clientY + 6;
      }

      menu.style.left = left + 'px';
      menu.style.top = top + 'px';
    },

    closeContextMenu: function() {
      const menu = document.getElementById('page-ctx-menu');
      if (menu) menu.style.display = 'none';
      activeContextPageId = null;
    },

    handleRenameActive: function() {
      const id = activeContextPageId || activePageId;
      this.closeContextMenu();
      global.openRenameModal(id);
    },

    handleDuplicateActive: function() {
      const id = activeContextPageId || activePageId;
      this.closeContextMenu();
      this.duplicatePage(id);
    },

    handleDeleteActive: function() {
      const id = activeContextPageId || activePageId;
      this.closeContextMenu();
      global.openDeleteModal(id);
    },

    /**
     * Despliega el menú de índice rápido (≡)
     */
    toggleIndexMenu: function(e) {
      if (e) e.stopPropagation();
      this.closeContextMenu();
      const menu = document.getElementById('pages-index-menu');
      if (!menu) return;

      if (menu.style.display === 'block') {
        menu.style.display = 'none';
        return;
      }

      const listContainer = document.getElementById('pages-index-list');
      if (listContainer) {
        listContainer.innerHTML = '';
        pages.forEach(p => {
          const item = document.createElement('div');
          item.className = 'pages-index-item' + (p.id === activePageId ? ' active' : '');
          item.innerHTML = `<span>${p.id === activePageId ? '✔ ' : '&nbsp;&nbsp;'} ${p.name}</span>`;
          item.onclick = () => {
            menu.style.display = 'none';
            PagesAPI.switchPage(p.id);
          };
          listContainer.appendChild(item);
        });
      }

      menu.style.display = 'block';
      const btn = document.getElementById('btn-pages-menu');
      if (btn) {
        const rect = btn.getBoundingClientRect();
        menu.style.left = rect.left + 'px';
        menu.style.bottom = (window.innerHeight - rect.top + 6) + 'px';
      }
    },

    closeIndexMenu: function() {
      const menu = document.getElementById('pages-index-menu');
      if (menu) menu.style.display = 'none';
    },

    bindGlobalEvents: function() {
      // Manejador global con fase de captura para cerrar menús contextuales de inmediato
      const handleGlobalDismiss = (e) => {
        const ctxMenu = document.getElementById('page-ctx-menu');
        if (ctxMenu && ctxMenu.style.display === 'block') {
          if (!ctxMenu.contains(e.target)) {
            PagesAPI.closeContextMenu();
          }
        }

        const idxMenu = document.getElementById('pages-index-menu');
        const btnMenu = document.getElementById('btn-pages-menu');
        if (idxMenu && idxMenu.style.display === 'block') {
          if (!idxMenu.contains(e.target) && (!btnMenu || !btnMenu.contains(e.target))) {
            PagesAPI.closeIndexMenu();
          }
        }
      };

      // Cierre automático al salir el cursor del recuadro del menú (mouseleave)
      const ctxMenu = document.getElementById('page-ctx-menu');
      if (ctxMenu) {
        let ctxLeaveTimer = null;
        ctxMenu.addEventListener('mouseleave', () => {
          ctxLeaveTimer = setTimeout(() => {
            PagesAPI.closeContextMenu();
          }, 180);
        });
        ctxMenu.addEventListener('mouseenter', () => {
          if (ctxLeaveTimer) {
            clearTimeout(ctxLeaveTimer);
            ctxLeaveTimer = null;
          }
        });
      }

      const idxMenu = document.getElementById('pages-index-menu');
      if (idxMenu) {
        let idxLeaveTimer = null;
        idxMenu.addEventListener('mouseleave', () => {
          idxLeaveTimer = setTimeout(() => {
            PagesAPI.closeIndexMenu();
          }, 180);
        });
        idxMenu.addEventListener('mouseenter', () => {
          if (idxLeaveTimer) {
            clearTimeout(idxLeaveTimer);
            idxLeaveTimer = null;
          }
        });
      }

      // Captura antes de que cualquier otro elemento pueda llamar a stopPropagation()
      ['pointerdown', 'mousedown', 'click', 'touchstart'].forEach(evt => {
        window.addEventListener(evt, handleGlobalDismiss, true);
        document.addEventListener(evt, handleGlobalDismiss, true);
      });
      window.addEventListener('wheel', () => {
        PagesAPI.closeContextMenu();
        PagesAPI.closeIndexMenu();
      }, { capture: true, passive: true });
      window.addEventListener('resize', () => {
        PagesAPI.closeContextMenu();
        PagesAPI.closeIndexMenu();
      }, true);

      // Cerrar al hacer clic derecho en otra parte
      window.addEventListener('contextmenu', (e) => {
        const tab = e.target && e.target.closest && e.target.closest('.page-tab');
        if (!tab) {
          PagesAPI.closeContextMenu();
        }
      }, true);

      // Teclado para modal de renombrar
      const renameInput = document.getElementById('inp-rename-page');
      if (renameInput) {
        renameInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            global.submitRenamePage();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            global.closeRenameModal();
          }
        });
      }

      // Tecla Escape global para cerrar cualquier modal o menú abierto
      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          PagesAPI.closeContextMenu();
          PagesAPI.closeIndexMenu();
          if (typeof global.closeRenameModal === 'function') global.closeRenameModal();
          if (typeof global.closeDeleteModal === 'function') global.closeDeleteModal();
          if (typeof global.closeAlertPageModal === 'function') global.closeAlertPageModal();
          if (typeof global.closeHelpModal === 'function') global.closeHelpModal();
        }
      }, true);

      // Persistir siempre antes de recargar o cerrar pestaña
      if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        window.addEventListener('beforeunload', () => {
          saveToStorage();
        });
      }
    },

    /**
     * Retorna la lista de páginas activas (para exportación o inspección)
     */
    getPages: function() {
      return pages;
    },

    getActivePageId: function() {
      return activePageId;
    }
  };

  global.DecisionTreeUI.Pages = PagesAPI;

  /**
   * ═══════════════════════════════════════════════════════════════════════════
   * CONTROLADOR DEL MODAL DE RENOMBRAR PÁGINA (FEAT-09)
   * ═══════════════════════════════════════════════════════════════════════════
   */
  global.openRenameModal = function(pageId) {
    PagesAPI.closeContextMenu();
    const target = pages.find(p => p.id === (pageId || activePageId));
    if (!target) return;
    renamingPageId = target.id;

    const modal = document.getElementById('modal-rename-page');
    const input = document.getElementById('inp-rename-page');
    if (modal && input) {
      input.value = target.name || '';
      modal.classList.add('open');
      setTimeout(() => {
        input.focus();
        input.select();
      }, 50);
    }
  };

  global.closeRenameModal = function() {
    const modal = document.getElementById('modal-rename-page');
    if (modal) modal.classList.remove('open');
    renamingPageId = null;
  };

  global.submitRenamePage = function() {
    if (!renamingPageId) return;
    const input = document.getElementById('inp-rename-page');
    const newName = input ? input.value.trim() : '';
    if (!newName) {
      if (typeof global.setStatus === 'function') {
        global.setStatus('⚠ Ingrese un nombre válido para la página.');
      }
      return;
    }

    PagesAPI.renamePage(renamingPageId, newName);
    global.closeRenameModal();
  };

  /**
   * ═══════════════════════════════════════════════════════════════════════════
   * CONTROLADOR DEL MODAL DE ELIMINAR PÁGINA (FEAT-09)
   * ═══════════════════════════════════════════════════════════════════════════
   */
  global.openDeleteModal = function(pageId) {
    PagesAPI.closeContextMenu();
    const targetId = pageId || activePageId;
    const target = pages.find(p => p.id === targetId);
    if (!target) return;

    if (pages.length <= 1) {
      global.showAlertPageModal('No es posible eliminar la única página de trabajo. El proyecto debe contener al menos una página activa.');
      return;
    }

    if (target.id === 'page-1' || target.name === 'Página-1' || pages.indexOf(target) === 0) {
      global.showAlertPageModal('La <strong>Página-1</strong> es la hoja principal del proyecto y no se puede eliminar. Puedes renombrarla o duplicarla.');
      return;
    }

    deletingPageId = target.id;
    const modal = document.getElementById('modal-delete-page');
    const nameEl = document.getElementById('delete-page-target-name');
    if (nameEl) nameEl.textContent = `"${target.name}"`;
    if (modal) modal.classList.add('open');
  };

  global.closeDeleteModal = function() {
    const modal = document.getElementById('modal-delete-page');
    if (modal) modal.classList.remove('open');
    deletingPageId = null;
  };

  global.confirmDeletePage = function() {
    if (!deletingPageId) return;
    const idToDelete = deletingPageId;
    global.closeDeleteModal();
    PagesAPI.deletePage(idToDelete, true);
  };

  global.showAlertPageModal = function(msg) {
    PagesAPI.closeContextMenu();
    const modal = document.getElementById('modal-alert-page');
    const msgEl = document.getElementById('alert-page-modal-msg');
    if (msgEl) msgEl.innerHTML = msg;
    if (modal) modal.classList.add('open');
  };

  global.closeAlertPageModal = function() {
    const modal = document.getElementById('modal-alert-page');
    if (modal) modal.classList.remove('open');
  };

  /**
   * ═══════════════════════════════════════════════════════════════════════════
   * CONTROLADOR DEL MODAL DE AYUDA / MANUAL INTERACTIVO (FEAT-09)
   * ═══════════════════════════════════════════════════════════════════════════
   */
  global.openHelpModal = function(initialTab) {
    PagesAPI.closeContextMenu();
    PagesAPI.closeIndexMenu();
    const modal = document.getElementById('modal-help');
    if (!modal) return;
    modal.classList.add('open');
    global.switchHelpTab(initialTab || 'help-tab-arbol');
  };

  global.closeHelpModal = function() {
    const modal = document.getElementById('modal-help');
    if (modal) modal.classList.remove('open');
  };

  global.switchHelpTab = function(tabId) {
    const tabs = document.querySelectorAll('.help-tab-btn');
    const sections = document.querySelectorAll('.help-tab-content');

    tabs.forEach(t => {
      const isTarget = t.getAttribute('data-help-tab') === tabId;
      t.classList.toggle('active', isTarget);
    });

    sections.forEach(s => {
      const isTarget = s.id === tabId;
      s.classList.toggle('active', isTarget);
    });
  };

  // Exposición en espacio de nombres
  if (typeof window !== 'undefined') {
    window.openRenameModal = global.openRenameModal;
    window.closeRenameModal = global.closeRenameModal;
    window.submitRenamePage = global.submitRenamePage;
    window.openDeleteModal = global.openDeleteModal;
    window.closeDeleteModal = global.closeDeleteModal;
    window.confirmDeletePage = global.confirmDeletePage;
    window.showAlertPageModal = global.showAlertPageModal;
    window.closeAlertPageModal = global.closeAlertPageModal;
    window.openHelpModal = global.openHelpModal;
    window.closeHelpModal = global.closeHelpModal;
    window.switchHelpTab = global.switchHelpTab;
  }

})(typeof window !== 'undefined' ? window : this);
