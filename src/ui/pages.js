/**
 * ═══════════════════════════════════════════════════════════════════════════
 * DECISIONTREE PRO — UI MODULE: MULTI-PAGES & HELP SYSTEM (FEAT-09)
 * Módulo: src/ui/pages.js
 * Responsabilidad: Gestión de múltiples páginas/pestañas de trabajo en paralelo
 * (estilo Draw.io / Excel), persistencia en localStorage y controlador del manual
 * de usuario interactivo.
 * ═══════════════════════════════════════════════════════════════════════════
 */

(function(global) {
  'use strict';

  global.DecisionTreeUI = global.DecisionTreeUI || {};

  const STORAGE_KEY = 'dtp_pages_session_v1';

  // Estado interno de páginas
  let pages = [];
  let activePageId = 'page-1';
  let nextPageIndex = 2;
  let activeContextPageId = null;
  let pageIdCounter = 1;

  function generatePageId() {
    return 'page-' + Date.now() + '-' + (pageIdCounter++);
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
   * Carga el estado de las páginas desde localStorage si existe
   */
  function loadFromStorage() {
    try {
      if (typeof localStorage === 'undefined') return false;
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (data && Array.isArray(data.pages) && data.pages.length > 0) {
        pages = data.pages;
        activePageId = data.activePageId || pages[0].id;
        nextPageIndex = data.nextPageIndex || (pages.length + 1);

        // 1. Garantizar que Página-1 siempre exista y sea la hoja base
        let p1 = pages.find(p => p.name === 'Página-1');
        if (!p1) {
          // Si ninguna se llama 'Página-1', verificar si el primer elemento era la página base
          if (pages[0] && pages[0].id === 'page-1' && (!pages[0].name || pages[0].name.startsWith('Página-'))) {
            const hasDuplicateName = pages.slice(1).some(p => p.name === pages[0].name);
            if (!hasDuplicateName && pages.length === 1) {
              pages[0].name = 'Página-1';
              p1 = pages[0];
            } else {
              // Si ya existen Página-2, Página-3, etc., reinsertamos Página-1 al inicio
              pages.forEach((p, idx) => {
                if (p.id === 'page-1') p.id = 'page-prev-' + idx;
              });
              p1 = {
                id: 'page-1',
                name: 'Página-1',
                treeData: createDefaultTree('Página-1'),
                vp: { x: 40, y: 40, scale: 1 },
                selectedNodeId: null,
                history: [],
                historyIdx: -1
              };
              pages.unshift(p1);
            }
          } else {
            p1 = {
              id: 'page-1',
              name: 'Página-1',
              treeData: createDefaultTree('Página-1'),
              vp: { x: 40, y: 40, scale: 1 },
              selectedNodeId: null,
              history: [],
              historyIdx: -1
            };
            pages.forEach((p, idx) => {
              if (p.id === 'page-1') p.id = 'page-prev-' + idx;
            });
            pages.unshift(p1);
          }
        }

        // 2. Garantizar que Página-1 esté SIEMPRE en la primera posición (índice 0)
        const p1Index = pages.findIndex(p => p.name === 'Página-1');
        if (p1Index > 0) {
          const [foundP1] = pages.splice(p1Index, 1);
          pages.unshift(foundP1);
        }

        // 3. Garantizar que todos los IDs sean únicos
        const seenIds = new Set();
        pages.forEach((p, idx) => {
          if (!p.id || seenIds.has(p.id)) {
            p.id = 'page-' + Date.now() + '-' + idx;
          }
          seenIds.add(p.id);
        });

        // 4. Asegurar que activePageId apunte a una página existente
        if (!pages.some(p => p.id === activePageId)) {
          activePageId = pages[0].id;
        }

        // 5. Normalizar nextPageIndex al número consecutivo mayor
        let maxPageNum = 1;
        pages.forEach(p => {
          const match = p.name && p.name.match(/^Página-(\d+)$/i);
          if (match) {
            const num = parseInt(match[1], 10);
            if (!isNaN(num) && num > maxPageNum) maxPageNum = num;
          }
        });
        nextPageIndex = Math.max(nextPageIndex || 2, maxPageNum + 1);

        return true;
      }
    } catch (e) {
      console.warn('[DecisionTreeUI.Pages] Error cargando desde localStorage:', e);
    }
    return false;
  }

  /**
   * Guarda el estado de páginas en localStorage
   */
  function saveToStorage() {
    try {
      if (typeof localStorage === 'undefined') return;

      // Sincronizar estado en caliente de la página activa
      const current = pages.find(p => p.id === activePageId);
      const liveTree = (typeof window !== 'undefined' && window.tree) ? window.tree : ((typeof global !== 'undefined' && global.tree) ? global.tree : null);
      if (current && liveTree) {
        current.treeData = JSON.parse(JSON.stringify(liveTree));
        const liveVp = (typeof window !== 'undefined' && window.vp) ? window.vp : ((typeof global !== 'undefined' && global.vp) ? global.vp : null);
        if (liveVp) current.vp = { ...liveVp };
        const liveSel = (typeof window !== 'undefined' && window.selectedNode) ? window.selectedNode : ((typeof global !== 'undefined' && global.selectedNode) ? global.selectedNode : null);
        if (liveSel) current.selectedNodeId = liveSel.id;
        const liveHistory = (typeof window !== 'undefined' && window.history) ? window.history : ((typeof global !== 'undefined' && global.history) ? global.history : null);
        if (liveHistory) current.history = [...liveHistory];
        const liveIdx = (typeof window !== 'undefined' && typeof window.historyIdx !== 'undefined') ? window.historyIdx : ((typeof global !== 'undefined' && typeof global.historyIdx !== 'undefined') ? global.historyIdx : -1);
        if (liveIdx !== -1) current.historyIdx = liveIdx;
      }

      const payload = {
        pages: pages,
        activePageId: activePageId,
        nextPageIndex: nextPageIndex
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (e) {
      console.warn('[DecisionTreeUI.Pages] Error guardando en localStorage:', e);
    }
  }

  global.DecisionTreeUI.Pages = {
    /**
     * Inicializa la barra inferior de páginas y restaura la sesión
     */
    init: function() {
      const container = document.getElementById('pages-tabs-container');
      if (!container) return;

      const hasSession = loadFromStorage();

      if (!hasSession || pages.length === 0) {
        const liveTree = (typeof window !== 'undefined' && window.tree) ? window.tree : ((typeof global !== 'undefined' && global.tree) ? global.tree : null);
        const currentTree = liveTree
          ? JSON.parse(JSON.stringify(liveTree))
          : createDefaultTree('Página-1');

        pages = [{
          id: 'page-1',
          name: 'Página-1',
          treeData: currentTree,
          vp: (typeof global.vp !== 'undefined') ? { ...global.vp } : { x: 40, y: 40, scale: 1 },
          selectedNodeId: (typeof global.selectedNode !== 'undefined' && global.selectedNode) ? global.selectedNode.id : null,
          history: (typeof global.history !== 'undefined') ? [...global.history] : [JSON.stringify(currentTree)],
          historyIdx: (typeof global.historyIdx !== 'undefined') ? global.historyIdx : 0
        }];
        activePageId = 'page-1';
        nextPageIndex = 2;
        saveToStorage();
      } else {
        // Restaurar estado activo en memoria global
        const active = pages.find(p => p.id === activePageId) || pages[0];
        activePageId = active.id;
        if (active.treeData) {
          const restoredTree = JSON.parse(JSON.stringify(active.treeData));
          if (typeof window !== 'undefined') window.tree = restoredTree;
          if (typeof globalThis !== 'undefined') globalThis.tree = restoredTree;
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
        tabEl.title = p.name + (isActive ? ' (Página activa)' : ' (Clic para cambiar)');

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

        // Clic izquierdo: conmutar página
        tabEl.onclick = (e) => {
          if (e.target !== arrowBtn) {
            this.switchPage(p.id);
          }
        };

        // Clic derecho: menú contextual
        tabEl.oncontextmenu = (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.openContextMenu(e, p.id);
        };

        container.appendChild(tabEl);
      });

      // Asegurar que la pestaña activa quede visible automáticamente en la barra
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
     * Conmuta hacia otra página guardando el estado actual
     */
    switchPage: function(targetPageId) {
      if (!targetPageId || targetPageId === activePageId) return;

      // 1. Guardar estado de la página saliente
      const current = pages.find(p => p.id === activePageId);
      if (current) {
        current.treeData = (typeof global.tree !== 'undefined' && global.tree)
          ? JSON.parse(JSON.stringify(global.tree))
          : null;
        current.vp = (typeof global.vp !== 'undefined') ? { ...global.vp } : { x: 40, y: 40, scale: 1 };
        current.selectedNodeId = (typeof global.selectedNode !== 'undefined' && global.selectedNode) ? global.selectedNode.id : null;
        current.history = (typeof global.history !== 'undefined') ? [...global.history] : [];
        current.historyIdx = (typeof global.historyIdx !== 'undefined') ? global.historyIdx : -1;
      }

      // 2. Localizar página entrante
      const next = pages.find(p => p.id === targetPageId);
      if (!next) return;
      activePageId = targetPageId;

      // 3. Restaurar árbol en memoria global
      const targetTree = next.treeData ? JSON.parse(JSON.stringify(next.treeData)) : createDefaultTree(next.name);
      if (typeof window !== 'undefined') window.tree = targetTree;
      if (typeof globalThis !== 'undefined') globalThis.tree = targetTree;
      global.selectedNode = null;
      if (typeof window !== 'undefined') window.selectedNode = null;
      if (typeof globalThis !== 'undefined') globalThis.selectedNode = null;
      if (next.selectedNodeId && typeof global.findNodeById === 'function') {
        global.selectedNode = global.findNodeById(global.tree, next.selectedNodeId);
      }

      // 4. Restaurar Viewport
      if (next.vp && typeof global.vp !== 'undefined') {
        global.vp.x = next.vp.x;
        global.vp.y = next.vp.y;
        global.vp.scale = next.vp.scale;
        if (typeof global.applyViewport === 'function') global.applyViewport();
      }

      // 5. Restaurar Historial Undo/Redo
      if (typeof global.history !== 'undefined' && typeof global.historyIdx !== 'undefined') {
        global.history.length = 0;
        if (next.history && next.history.length > 0) {
          global.history.push(...next.history);
          global.historyIdx = next.historyIdx;
        } else {
          global.history.push(JSON.stringify(global.tree));
          global.historyIdx = 0;
        }
        if (typeof global.updateUndoRedoBtns === 'function') global.updateUndoRedoBtns();
      }

      // 6. Refrescar interfaz
      if (typeof global.render === 'function') global.render();
      if (typeof global.updateStats === 'function') global.updateStats();
      if (typeof global.refreshSelectedPanel === 'function') global.refreshSelectedPanel();
      if (typeof global.setStatus === 'function') global.setStatus('Página activa: ' + next.name);

      saveToStorage();
      this.render();
    },

    /**
     * Agrega una nueva página limpia y desplaza la vista para mostrarla
     */
    addNewPage: function(customName) {
      const newId = generatePageId();
      const name = customName || ('Página-' + nextPageIndex++);
      const newTree = createDefaultTree(name);

      const newPage = {
        id: newId,
        name: name,
        treeData: newTree,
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
     * Renombra la página especificada
     */
    renamePage: function(pageId, directName) {
      const target = pages.find(p => p.id === (pageId || activePageId));
      if (!target) return;

      const newName = (directName !== undefined && directName !== null)
        ? directName
        : (typeof window !== 'undefined' && typeof window.prompt === 'function'
            ? window.prompt('Ingrese el nuevo nombre para la página:', target.name)
            : (typeof global !== 'undefined' && typeof global.prompt === 'function'
                ? global.prompt('Ingrese el nuevo nombre para la página:', target.name)
                : target.name));
      if (newName && newName.trim()) {
        target.name = newName.trim();
        this.render();
        saveToStorage();
        if (typeof global.setStatus === 'function') {
          global.setStatus('✔ Página renombrada a: ' + target.name);
        }
      }
    },

    /**
     * Duplica la página especificada con todo su árbol y configuración
     */
    duplicatePage: function(pageId) {
      const target = pages.find(p => p.id === (pageId || activePageId));
      if (!target) return;

      // Sincronizar estado si es la página actual
      if (target.id === activePageId && global.tree) {
        target.treeData = JSON.parse(JSON.stringify(global.tree));
      }

      const dupId = generatePageId();
      const dupName = target.name + ' (Copia)';
      const clonedTree = target.treeData ? JSON.parse(JSON.stringify(target.treeData)) : null;

      const dupPage = {
        id: dupId,
        name: dupName,
        treeData: clonedTree,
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
     * Elimina la página especificada protegiendo siempre la primera pestaña (Página-1)
     */
    deletePage: function(pageId, skipConfirm) {
      if (pages.length <= 1) {
        if (typeof window !== 'undefined' && typeof window.alert === 'function') {
          alert('No es posible eliminar la única página de trabajo. El proyecto debe contener al menos una página.');
        } else if (typeof global.setStatus === 'function') {
          global.setStatus('⚠ Debe haber al menos una página de trabajo activa.');
        }
        return false;
      }

      const targetId = pageId || activePageId;
      const idx = pages.findIndex(p => p.id === targetId);
      if (idx === -1) return false;

      const target = pages[idx];

      // Protección explícita para la primera pestaña base
      if (target.id === 'page-1' || target.name === 'Página-1' || idx === 0) {
        const msg = 'La Página-1 es la hoja principal del proyecto y no se puede eliminar. Puedes renombrarla o limpiar su árbol.';
        if (typeof window !== 'undefined' && typeof window.alert === 'function') {
          alert(msg);
        } else if (typeof global.setStatus === 'function') {
          global.setStatus('⚠ ' + msg);
        }
        return false;
      }

      const confirmFn = (typeof window !== 'undefined' && typeof window.confirm === 'function')
        ? window.confirm
        : (typeof global !== 'undefined' && typeof global.confirm === 'function' ? global.confirm : () => true);

      const ok = skipConfirm ? true : confirmFn(`¿Deseas eliminar la "${target.name}"? Los datos no guardados se perderán.`);
      if (!ok) return false;

      pages.splice(idx, 1);

      // Si se eliminó la página activa, conmutar a una adyacente
      if (targetId === activePageId) {
        const nextIdx = Math.max(0, idx - 1);
        const nextTarget = pages[nextIdx];
        activePageId = null; // forzar conmutación
        this.switchPage(nextTarget.id);
      } else {
        this.render();
      }

      saveToStorage();

      if (typeof global.setStatus === 'function') {
        global.setStatus('✔ Página eliminada');
      }
      return true;
    },

    /**
     * Abre el menú contextual de opciones sobre una pestaña
     */
    openContextMenu: function(e, pageId) {
      activeContextPageId = pageId;
      const menu = document.getElementById('page-ctx-menu');
      if (!menu) return;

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
      let top = e.clientY - menuHeight - 6; // Desplegar encima de la barra inferior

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
      this.renamePage(id);
    },

    handleDuplicateActive: function() {
      const id = activeContextPageId || activePageId;
      this.closeContextMenu();
      this.duplicatePage(id);
    },

    handleDeleteActive: function() {
      const id = activeContextPageId || activePageId;
      this.closeContextMenu();
      this.deletePage(id);
    },

    /**
     * Despliega el menú de índice rápido (≡)
     */
    toggleIndexMenu: function(e) {
      if (e) e.stopPropagation();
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
            this.switchPage(p.id);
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
      document.addEventListener('click', (e) => {
        // Cerrar menú de pestaña si el clic fue afuera
        const ctxMenu = document.getElementById('page-ctx-menu');
        if (ctxMenu && ctxMenu.style.display === 'block' && !ctxMenu.contains(e.target)) {
          this.closeContextMenu();
        }

        // Cerrar menú de índice si el clic fue afuera
        const idxMenu = document.getElementById('pages-index-menu');
        const btnMenu = document.getElementById('btn-pages-menu');
        if (idxMenu && idxMenu.style.display === 'block' && !idxMenu.contains(e.target) && (!btnMenu || !btnMenu.contains(e.target))) {
          this.closeIndexMenu();
        }
      });

      // Persistir siempre antes de recargar o cerrar pestaña
      window.addEventListener('beforeunload', () => {
        saveToStorage();
      });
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

  /**
   * ═══════════════════════════════════════════════════════════════════════════
   * CONTROLADOR DEL MODAL DE AYUDA / MANUAL INTERACTIVO (FEAT-09)
   * ═══════════════════════════════════════════════════════════════════════════
   */
  global.openHelpModal = function(initialTab) {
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
    window.openHelpModal = global.openHelpModal;
    window.closeHelpModal = global.closeHelpModal;
    window.switchHelpTab = global.switchHelpTab;
  }

})(typeof window !== 'undefined' ? window : this);
