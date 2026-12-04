/**
 * scratch/test_feat09_enhancements.js
 * Test suite para validar:
 * 1. Inicialización siempre en Página-1 al abrir index.html.
 * 2. Cierre infalible de menú contextual de pestañas al interactuar fuera.
 * 3. Modal interactivo y estilizado para eliminar página (#modal-delete-page).
 * 4. Modal de alerta para página protegida (#modal-alert-page).
 * 5. Numeración consecutiva sin huecos al crear/borrar páginas.
 * 6. Independencia total de criterio MAX/MIN entre páginas.
 * 7. Modal interactivo de renombrar páginas (#modal-rename-page).
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

// Mock básico del DOM y Storage
const mockSessionStorage = {
  store: {},
  getItem(k) { return this.store[k] || null; },
  setItem(k, v) { this.store[k] = String(v); },
  removeItem(k) { delete this.store[k]; },
  clear() { this.store = {}; }
};

const mockLocalStorage = {
  store: {},
  getItem(k) { return this.store[k] || null; },
  setItem(k, v) { this.store[k] = String(v); },
  removeItem(k) { delete this.store[k]; },
  clear() { this.store = {}; }
};

const elements = {};
function createMockElement(id, tag = 'div') {
  return {
    id,
    tagName: tag.toUpperCase(),
    className: '',
    classList: {
      add(c) { if (!this.contains(c)) elements[id].className += ' ' + c; },
      remove(c) { elements[id].className = elements[id].className.replace(new RegExp('\\b' + c + '\\b', 'g'), '').trim(); },
      toggle(c, force) { if (force) this.add(c); else this.remove(c); },
      contains(c) { return elements[id].className.includes(c); }
    },
    value: '',
    textContent: '',
    innerHTML: '',
    children: [],
    style: {},
    setAttribute() {},
    getAttribute() { return null; },
    appendChild(child) { this.children.push(child); },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    addEventListener() {},
    focus() {},
    select() {}
  };
}

[
  'pages-tabs-container', 'pages-tabs-wrapper', 'ribbon-doc-title', 'titlebar-mode',
  'modal-rename-page', 'inp-rename-page', 'modal-delete-page', 'delete-page-target-name',
  'modal-alert-page', 'alert-page-modal-msg', 'btn-pages-menu', 'pages-index-menu',
  'pages-index-list', 'page-ctx-menu', 'modal-help'
].forEach(id => {
  elements[id] = createMockElement(id);
});

global.window = global;
global.window.addEventListener = function() {};
global.document = {
  getElementById(id) { return elements[id] || null; },
  createElement(tag) { return createMockElement('el-' + Math.random(), tag); },
  addEventListener() {},
  querySelectorAll() { return []; }
};
global.sessionStorage = mockSessionStorage;
global.localStorage = mockLocalStorage;

// Mock del motor
global.optimizeMode = 'max';
global.tree = { id: 'D1', type: 'decision', label: '¿Lanzar?', value: 0, children: [] };
global.vp = { x: 40, y: 40, scale: 1 };
global.selectedNode = null;
global.history = [];
global.historyIdx = -1;
global.setStatus = function(msg) {};
global.render = function() {};
global.applyViewport = function() {};
global.fitToScreen = function() {};
global.updateStats = function() {};
global.refreshSelectedPanel = function() {};
global.setOptimizeMode = function(m) {
  global.optimizeMode = m;
  const tb = elements['titlebar-mode'];
  if (tb) {
    tb.textContent = m === 'max' ? 'MAX' : 'MIN';
  }
};
global.DecisionTreeUI = {
  Toolbar: {
    syncOptimizeMode(m) {}
  }
};

// Cargar pages.js
const code = fs.readFileSync(path.join(__dirname, '../src/ui/pages.js'), 'utf8');
eval(code);

console.log('--- INICIANDO SUITE DE PRUEBAS FEAT-09 ENHANCEMENTS V2 ---');

const Pages = global.DecisionTreeUI.Pages;
assert(Pages, 'DecisionTreeUI.Pages debe estar definido');

// 1. Inicialización siempre en Página-1
Pages.init();
let pagesList = Pages.getPages();
assert.strictEqual(pagesList.length, 1, 'Debe inicializarse con exactamente 1 página');
assert.strictEqual(pagesList[0].name, 'Página-1', 'La primera página debe ser Página-1');
assert.strictEqual(Pages.getActivePageId(), 'page-1', 'Al abrir la app, la página activa debe ser page-1');
assert.strictEqual(pagesList[0].optimizeMode, 'max', 'Página-1 debe iniciar en modo MAX');
console.log('✔ Test 1 Pasado: Al abrir index.html cuenta e inicia siempre en Página-1 activa');

// 2. Creación consecutiva de páginas
const p2 = Pages.addNewPage();
assert.strictEqual(p2.name, 'Página-2', 'La segunda página debe ser Página-2');
const p3 = Pages.addNewPage();
assert.strictEqual(p3.name, 'Página-3', 'La tercera página debe ser Página-3');
const p4 = Pages.addNewPage();
assert.strictEqual(p4.name, 'Página-4', 'La cuarta página debe ser Página-4');
console.log('✔ Test 2 Pasado: Creación consecutiva Página-2, Página-3, Página-4');

// 3. Menú contextual de pestañas: apertura y cierre automático
Pages.openContextMenu({ clientX: 100, clientY: 700 }, p2.id);
assert.strictEqual(elements['page-ctx-menu'].style.display, 'block', 'El menú debe abrirse');
Pages.closeContextMenu();
assert.strictEqual(elements['page-ctx-menu'].style.display, 'none', 'El menú debe cerrarse al llamar a closeContextMenu');
console.log('✔ Test 3 Pasado: Menú contextual de pestañas se abre y cierra de inmediato');

// 4. Modal estilizado para eliminar página (#modal-delete-page)
// Abrir modal para eliminar Página-2
global.openDeleteModal(p2.id);
assert(elements['modal-delete-page'].classList.contains('open'), 'Debe abrir el modal de confirmación de eliminación');
assert(elements['delete-page-target-name'].textContent.includes('Página-2'), 'El modal debe mostrar el nombre de la página');

// Confirmar eliminación
global.confirmDeletePage();
assert(!elements['modal-delete-page'].classList.contains('open'), 'El modal de eliminación debe cerrarse tras confirmar');
let currentNames = Pages.getPages().map(p => p.name);
assert(!currentNames.includes('Página-2'), 'Página-2 debe haber sido eliminada');
console.log('✔ Test 4 Pasado: Modal estilizado de eliminación (#modal-delete-page) confirma y elimina la página');

// 5. Alerta estilizada al intentar eliminar Página-1 protegida (#modal-alert-page)
global.openDeleteModal('page-1');
assert(elements['modal-alert-page'].classList.contains('open'), 'Debe abrir el modal de alerta de página protegida');
assert(elements['alert-page-modal-msg'].innerHTML.includes('Página-1'), 'Debe informar que Página-1 no se puede eliminar');
global.closeAlertPageModal();
assert(!elements['modal-alert-page'].classList.contains('open'), 'El modal de alerta debe cerrarse');
console.log('✔ Test 5 Pasado: Alerta estilizada protege Página-1 sin usar alert nativo');

// 6. Relleno automático de huecos (el número 2 quedó libre al eliminar Página-2)
const p2Nuevo = Pages.addNewPage();
assert.strictEqual(p2Nuevo.name, 'Página-2', 'Al crear nueva página debe reutilizar el número 2 libre para evitar huecos');
console.log('✔ Test 6 Pasado: Relleno automático de hueco al eliminar Página-2 -> nueva es Página-2');

// 7. Independencia del Criterio MAX / MIN
// En Página-2 nueva cambiamos el criterio a 'min'
global.setOptimizeMode('min');
assert.strictEqual(global.optimizeMode, 'min');

// Conmutamos a Página-1
Pages.switchPage('page-1');
assert.strictEqual(global.optimizeMode, 'max', 'Al volver a Página-1, el modo debe ser MAX');

// Conmutamos de regreso a Página-2
Pages.switchPage(p2Nuevo.id);
assert.strictEqual(global.optimizeMode, 'min', 'Al volver a Página-2, el modo debe preservarse independientemente como MIN');
console.log('✔ Test 7 Pasado: Independencia total de MAX/MIN entre páginas');

// 8. Modal estilizado de renombrar
global.openRenameModal(p2Nuevo.id);
assert(elements['modal-rename-page'].classList.contains('open'), 'El modal de renombrar debe tener la clase open');
elements['inp-rename-page'].value = 'Plan Estratégico B';
global.submitRenamePage();
assert(!elements['modal-rename-page'].classList.contains('open'), 'El modal de renombrar debe cerrarse tras guardar');
assert.strictEqual(p2Nuevo.name, 'Plan Estratégico B', 'La página debe tener el nuevo nombre');
console.log('✔ Test 8 Pasado: Modal interactivo de renombrar página funciona correctamente');

console.log('--- TODOS LOS TESTS UNITARIOS PASARON SATISFACTORIAMENTE (8/8) ---');
