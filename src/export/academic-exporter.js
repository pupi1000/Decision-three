/**
 * ═══════════════════════════════════════════════════════════════════════════
 * DECISIONTREE PRO — FEAT-06: EXPORTACIÓN ACADÉMICA PDF / PNG LIMPIO
 * Módulo: src/export/academic-exporter.js
 * Responsabilidad:
 *   1) Exportar el árbol resuelto a PNG de alta resolución limpio (sin controles UI,
 *      con ruta óptima destacada, dimensiones ajustadas y tema académico legible).
 *   2) Generar documento PDF académico (nativo sin dependencias externas) con
 *      encabezado de materia, gráfico del árbol resuelto, leyenda de ruta óptima,
 *      tabla de alternativas evaluadas y resumen explicativo sin alterar estado.
 * ═══════════════════════════════════════════════════════════════════════════
 */

(function(global) {
  'use strict';

  const THEMES = {
    light: {
      name: 'light',
      bg: '#ffffff',
      frameBg: '#f8fafc',
      surface: '#ffffff',
      border: '#cbd5e1',
      text: '#0f172a',
      muted: '#475569',
      gold: '#d97706',
      goldSoft: '#fef3c7',
      dec: '#1d4ed8',
      decBg: '#eff6ff',
      cha: '#0f766e',
      chaBg: '#f0fdfa',
      ter: '#6d28d9',
      terBg: '#f5f3ff',
      ce: '#7e22ce',
      conn: '#64748b',
      connOpt: '#d97706',
      val: '#9a3412',
      pillBg: '#f1f5f9',
      pillOptBg: '#fef3c7',
      pillOptText: '#92400e',
    },
    dark: {
      name: 'dark',
      bg: '#0d1118',
      frameBg: '#111827',
      surface: '#1c2232',
      border: '#263040',
      text: '#e8eaf0',
      muted: '#94a3b8',
      gold: '#f5c842',
      goldSoft: 'rgba(245,200,66,0.16)',
      dec: '#4f8ef7',
      decBg: 'rgba(79,142,247,0.15)',
      cha: '#3BA2A4',
      chaBg: 'rgba(59,162,164,0.15)',
      ter: '#9b7ff4',
      terBg: 'rgba(155,127,244,0.15)',
      ce: '#c97ef7',
      conn: '#475569',
      connOpt: '#f5c842',
      val: '#e8916a',
      pillBg: '#1c2232',
      pillOptBg: 'rgba(245,200,66,0.18)',
      pillOptText: '#f5c842',
    }
  };

  function getFmtFn() {
    if (typeof fmt === 'function') return fmt;
    return (n) => (n === null || n === undefined || isNaN(n)) ? '—' : Number(n).toLocaleString('es-BO', { maximumFractionDigits: 2 });
  }

  function escSvg(s) {
    if (typeof escXml === 'function') return escXml(s);
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function safeFilename(rootNode, ext) {
    if (typeof getExportFilename === 'function') return getExportFilename(rootNode, ext);
    const base = String((rootNode && rootNode.label) || 'arbol').replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase() || 'arbol';
    return `DTP_${base}_${new Date().toISOString().slice(0, 10)}${ext}`;
  }

  function notifyStatus(msg) {
    if (typeof setStatus === 'function') setStatus(msg);
  }

  /**
   * Clona y evalúa el árbol sin mutar el estado vivo de la aplicación.
   */
  function buildSolvedSnapshot() {
    const srcTree = (typeof tree !== 'undefined' && tree) ? tree : global.tree;
    if (!srcTree) return null;

    const clone = JSON.parse(JSON.stringify(srcTree));
    const isCe = (typeof utilityMode !== 'undefined' && !!utilityMode);
    const optMode = (typeof optimizeMode !== 'undefined') ? optimizeMode : (global.optimizeMode || 'max');
    const riskR = (typeof R !== 'undefined') ? R : (global.R || 100000);

    // Calcular EV/CE sobre la copia aislada (el motor evalúa sin mutar la vista del usuario)
    const probErrors = [];
    if (typeof collectProbErrors === 'function') collectProbErrors(clone, probErrors);
    const hasProbErr = probErrors.length > 0;

    if (typeof calcEV === 'function') calcEV(clone);
    if (isCe && typeof calcCE === 'function') calcCE(clone);
    if (hasProbErr && typeof clearOptimalFlags === 'function') clearOptimalFlags(clone);

    const posMap = {};
    const counter = { val: 0 };
    if (typeof calcLayout === 'function') {
      calcLayout(clone, 0, posMap, counter);
    }

    const nodeW = (typeof NW !== 'undefined' ? NW : 110);
    const termW = (typeof NW_TERM !== 'undefined' ? NW_TERM : 124);
    const nodeH = (typeof NH !== 'undefined' ? NH : 48);

    // Calcular límites exactos incluyendo etiquetas de probabilidad/valor y triángulos terminales
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    (function walkBounds(node) {
      const pos = posMap[node.id];
      if (pos) {
        const w = node.type === 'terminal' ? Math.max(nodeW, termW) : nodeW;
        if (pos.x < minX) minX = pos.x;
        if (pos.y - 24 < minY) minY = pos.y - 24;
        if (pos.x + w > maxX) maxX = pos.x + w;
        if (pos.y + nodeH + 24 > maxY) maxY = pos.y + nodeH + 24;
      }
      if (node.children) node.children.forEach(walkBounds);
    })(clone);

    if (!isFinite(minX)) { minX = 0; minY = 0; maxX = 400; maxY = 200; }

    // Construir resumen de decisión óptima y ruta completa
    const fmtFn = getFmtFn();
    const totalNodes = (typeof countNodes === 'function') ? countNodes(clone) : Object.keys(posMap).length;
    const depth = (typeof countDepth === 'function') ? countDepth(clone) : 1;
    const rootVal = isCe ? clone._ce : clone._ev;

    const optimalSteps = [];
    (function traceOptimal(node, stepIdx) {
      if (!node) return;
      const valNum = isCe ? node._ce : node._ev;
      const valStr = node.type === 'terminal' ? fmtFn(node.value) : (valNum !== undefined && valNum !== null ? fmtFn(valNum) : '—');
      optimalSteps.push({
        step: stepIdx,
        id: node.id,
        label: node.label || node.id,
        type: node.type,
        prob: node.prob,
        cost: node.value || 0,
        metric: valStr,
      });
      if (!hasProbErr && node.children && node.children.length > 0) {
        const optChildren = node.children.filter(c => c._optimal === true);
        if (node.type === 'decision' && optChildren.length > 0) {
          traceOptimal(optChildren[0], stepIdx + 1);
        } else if (node.type === 'chance' && optChildren.length > 0) {
          // Mostrar la rama de azar óptima más probable/representativa si todas pertenecen a la estrategia óptima
          const sorted = [...optChildren].sort((a, b) => (b.prob || 0) - (a.prob || 0));
          traceOptimal(sorted[0], stepIdx + 1);
        }
      }
    })(clone, 1);

    const alternatives = (clone.children || []).map((c) => {
      const cVal = isCe ? c._ce : (c.type === 'terminal' ? c.value : c._ev);
      const isOpt = !hasProbErr && c._optimal === true;
      return {
        label: c.label || c.id,
        type: c.type,
        prob: c.prob,
        cost: c.type !== 'terminal' ? (c.value || 0) : 0,
        valueNum: cVal,
        valueText: (cVal !== undefined && cVal !== null && !isNaN(cVal)) ? fmtFn(cVal) : '—',
        optimal: isOpt,
      };
    });

    const optChild = alternatives.find(a => a.optimal);
    const bestBranch = optChild ? optChild.label : (typeof findOptimalLabel === 'function' && !hasProbErr ? findOptimalLabel(clone) : '—');

    return {
      tree: clone,
      posMap,
      bounds: { minX, minY, w: Math.max(220, maxX - minX), h: Math.max(120, maxY - minY) },
      geometry: { NW: nodeW, NH: nodeH, NW_TERM: termW },
      meta: {
        title: clone.label || 'Árbol de Decisión',
        optimizeMode: optMode,
        optimizeLabel: optMode === 'min' ? 'Minimización (Costo / Riesgo)' : 'Maximización (Beneficio / Utilidad)',
        utilityMode: isCe,
        metricName: isCe ? 'Equivalente Cierto (CE)' : 'Valor Esperado (VE)',
        metricShort: isCe ? 'CE' : 'VE',
        R: riskR,
        totalNodes,
        depth,
        hasProbErr,
        probErrorCount: probErrors.length,
        bestBranch,
        bestValueText: (rootVal !== undefined && rootVal !== null && !isNaN(rootVal) && !hasProbErr) ? fmtFn(rootVal) : '—',
        alternatives,
        optimalSteps,
      }
    };
  }

  /**
   * Genera SVG limpio sin controles de interfaz ni desbordamientos.
   */
  function buildCleanSVG(snapshot, options = {}) {
    const theme = THEMES[options.theme === 'dark' ? 'dark' : 'light'];
    const pad = options.pad !== undefined ? options.pad : 44;
    const { tree: root, posMap, bounds, geometry, meta } = snapshot;
    const W = Math.ceil(bounds.w + pad * 2);
    const H = Math.ceil(bounds.h + pad * 2);
    const offsetX = pad - bounds.minX;
    const offsetY = pad - bounds.minY;
    const fmtFn = getFmtFn();

    const lines = [];
    lines.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`);
    lines.push(`<defs>
      <marker id="clean-arr-opt" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
        <path d="M1 1L9 5L1 9" fill="none" stroke="${theme.connOpt}" stroke-width="1.8"/>
      </marker>
      <marker id="clean-arr-nor" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
        <path d="M1 1L9 5L1 9" fill="none" stroke="${theme.conn}" stroke-width="1.5"/>
      </marker>
    </defs>`);

    lines.push(`<rect width="${W}" height="${H}" fill="${theme.bg}"/>`);
    if (options.showWatermark !== false) {
      lines.push(`<text x="${W - 14}" y="${H - 12}" text-anchor="end" font-size="9" font-weight="600" fill="${theme.muted}" opacity="0.7" font-family="Arial, Helvetica, sans-serif">AIGENOTECH · DecisionTree Pro (${meta.metricShort} · ${meta.optimizeMode.toUpperCase()})</text>`);
    }
    lines.push(`<g transform="translate(${offsetX},${offsetY})">`);

    // 1. Conectores limpios
    (function drawConn(node) {
      if (!node.children || node.children.length === 0) return;
      const p = posMap[node.id];
      if (!p) return;
      const px = p.x + geometry.NW;
      const py = p.y + geometry.NH / 2;

      for (const child of node.children) {
        const cp = posMap[child.id];
        if (!cp) continue;
        const cx = cp.x;
        const cy = cp.y + geometry.NH / 2;
        const isOpt = !meta.hasProbErr && child._optimal === true;
        const stroke = isOpt ? theme.connOpt : theme.conn;
        const sw = isOpt ? 2.6 : 1.3;
        const dash = (!isOpt && node.type === 'decision') ? ' stroke-dasharray="5,3"' : '';
        const marker = isOpt ? 'clean-arr-opt' : 'clean-arr-nor';
        const midX = px + (cx - px) * 0.5;
        const pathD = `M${px},${py} C${midX},${py} ${midX},${cy} ${cx},${cy}`;

        lines.push(`  <path d="${pathD}" fill="none" stroke="${stroke}" stroke-width="${sw}"${dash} marker-end="url(#${marker})"/>`);

        const labelX = (px + cx) / 2;
        if (child.prob !== null && child.prob !== undefined) {
          const pctStr = (child.prob * 100).toFixed(1).replace(/\.0$/, '');
          const txt = `p=${pctStr}%`;
          const tw = Math.max(38, txt.length * 6.2 + 10);
          const lx = labelX - tw / 2;
          const ly = cy - 20;
          const pBg = isOpt ? theme.pillOptBg : theme.pillBg;
          const pStroke = isOpt ? theme.connOpt : theme.border;
          const pTxt = isOpt ? theme.pillOptText : theme.muted;
          lines.push(`  <rect x="${lx}" y="${ly}" width="${tw}" height="15" rx="3" fill="${pBg}" stroke="${pStroke}" stroke-width="0.8"/>`);
          lines.push(`  <text x="${labelX}" y="${ly + 10.5}" text-anchor="middle" font-size="9" font-weight="600" fill="${pTxt}" font-family="'Courier New', monospace">${escSvg(txt)}</text>`);
        }

        if (child.type !== 'terminal' && child.value !== null && child.value !== undefined && Number(child.value) !== 0) {
          const vtxt = fmtFn(child.value);
          const tw2 = Math.max(38, vtxt.length * 6.2 + 10);
          const vx = labelX - tw2 / 2;
          const vy = cy + 6;
          lines.push(`  <rect x="${vx}" y="${vy}" width="${tw2}" height="15" rx="3" fill="${theme.pillBg}" stroke="${theme.border}" stroke-width="0.8"/>`);
          lines.push(`  <text x="${labelX}" y="${vy + 10.5}" text-anchor="middle" font-size="9" font-weight="600" fill="${theme.val}" font-family="'Courier New', monospace">${escSvg(vtxt)}</text>`);
        }

        drawConn(child);
      }
    })(root);

    // 2. Nodos limpios
    (function drawNode(node) {
      const pos = posMap[node.id];
      if (!pos) return;
      const { x, y } = pos;
      const isOpt = !meta.hasProbErr && node._optimal === true;
      const isTerm = node.type === 'terminal';

      const baseColor = node.type === 'decision' ? theme.dec : node.type === 'chance' ? theme.cha : theme.ter;
      const baseBg = node.type === 'decision' ? theme.decBg : node.type === 'chance' ? theme.chaBg : theme.terBg;
      const stroke = isOpt ? theme.gold : baseColor;
      const fill = isOpt && theme.name === 'light' ? theme.goldSoft : baseBg;
      const sw = isOpt ? 2.5 : 1.5;

      if (node.type === 'decision') {
        lines.push(`  <rect x="${x}" y="${y}" width="${geometry.NW}" height="${geometry.NH}" rx="5" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`);
      } else if (node.type === 'chance') {
        lines.push(`  <ellipse cx="${x + geometry.NW / 2}" cy="${y + geometry.NH / 2}" rx="${geometry.NW / 2 - 1}" ry="${geometry.NH / 2 - 1}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`);
      } else {
        lines.push(`  <polygon points="${x},${y} ${x + geometry.NW_TERM},${y + geometry.NH / 2} ${x},${y + geometry.NH}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`);
      }

      const rawLabel = String(node.label || '');
      const maxChars = isTerm ? 15 : 18;
      const shortLabel = rawLabel.length > maxChars ? rawLabel.substring(0, maxChars - 1) + '…' : rawLabel;
      const textX = isTerm ? x + 42 : x + geometry.NW / 2;
      const labelY = isTerm ? y + geometry.NH / 2 - 6 : y + geometry.NH / 2 - 6;
      const valY = isTerm ? y + geometry.NH / 2 + 7 : y + geometry.NH / 2 + 10;

      let lfs = 10.5;
      if (isTerm) {
        lfs = shortLabel.length >= 13 ? 8.0 : shortLabel.length >= 10 ? 8.8 : 9.6;
      } else if (shortLabel.length >= 14) {
        lfs = 9.0;
      }

      lines.push(`  <text x="${textX}" y="${labelY}" text-anchor="middle" dominant-baseline="central" font-size="${lfs}" font-weight="700" fill="${theme.text}" font-family="Arial, Helvetica, sans-serif">${escSvg(shortLabel)}</text>`);

      let metricTxt;
      let metricColor;
      if (isTerm) {
        metricTxt = fmtFn(node.value);
        metricColor = isOpt ? theme.pillOptText : theme.ter;
      } else if (meta.utilityMode) {
        metricTxt = (node._ce !== undefined && node._ce !== null) ? `CE: ${fmtFn(node._ce)}` : 'CE: —';
        metricColor = theme.ce;
      } else {
        metricTxt = (node._ev !== undefined && node._ev !== null) ? `VE: ${fmtFn(node._ev)}` : 'VE: —';
        metricColor = isOpt && theme.name === 'light' ? theme.pillOptText : baseColor;
      }

      const vfs = metricTxt.length >= 11 ? 8.0 : metricTxt.length >= 8 ? 8.8 : 9.5;
      lines.push(`  <text x="${textX}" y="${valY}" text-anchor="middle" dominant-baseline="central" font-size="${vfs}" font-weight="700" fill="${metricColor}" font-family="'Courier New', monospace">${escSvg(metricTxt)}</text>`);

      if (node.children) node.children.forEach(drawNode);
    })(root);

    lines.push('</g></svg>');
    return { svg: lines.join('\n'), width: W, height: H };
  }

  /**
   * Rasteriza el SVG limpio a un HTMLCanvasElement con protección de límites de memoria.
   */
  function renderCleanTreeCanvas(snapshot, options = {}) {
    return new Promise((resolve, reject) => {
      try {
        const { svg, width, height } = buildCleanSVG(snapshot, options);
        const desiredScale = options.scale || 2;
        const maxDim = 10000;
        const clampedScale = Math.min(desiredScale, maxDim / Math.max(width, height, 1));
        const finalScale = Math.max(1, clampedScale);

        const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(svgBlob);
        const img = new Image();

        img.onload = () => {
          try {
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(width * finalScale);
            canvas.height = Math.round(height * finalScale);
            const ctx = canvas.getContext('2d');
            const bgColor = (THEMES[options.theme === 'dark' ? 'dark' : 'light']).bg;
            ctx.fillStyle = bgColor;
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.scale(finalScale, finalScale);
            ctx.drawImage(img, 0, 0);
            URL.revokeObjectURL(url);
            resolve({ canvas, logicalWidth: width, logicalHeight: height, scale: finalScale });
          } catch (err) {
            try { URL.revokeObjectURL(url); } catch (_) {}
            reject(err);
          }
        };

        img.onerror = () => {
          try { URL.revokeObjectURL(url); } catch (_) {}
          reject(new Error('No se pudo rasterizar el SVG del árbol'));
        };

        img.src = url;
      } catch (err) {
        reject(err);
      }
    });
  }

  function triggerDownload(blob, filename) {
    const a = document.createElement('a');
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => {
      try { URL.revokeObjectURL(url); } catch (_) {}
    }, 1500);
  }

  // ═════════════════════════════════════════════════════════════════════════
  // REQUERIMIENTO 1 — EXPORTACIÓN PNG LIMPIA DE ALTA RESOLUCIÓN
  // ═════════════════════════════════════════════════════════════════════════
  function exportCleanPNG(options = {}) {
    const snapshot = buildSolvedSnapshot();
    if (!snapshot) {
      notifyStatus('⚠ No hay árbol para exportar');
      return Promise.resolve(null);
    }

    const theme = options.theme || 'light';
    const scale = options.scale || 2;
    const filename = options.filename || safeFilename(snapshot.tree, '@2x.png');

    return renderCleanTreeCanvas(snapshot, { theme, scale, pad: 48, showWatermark: true })
      .then(({ canvas }) => new Promise((resolve, reject) => {
        canvas.toBlob((blob) => {
          if (!blob) {
            notifyStatus('⚠ Error al generar archivo PNG');
            reject(new Error('Canvas toBlob devolvió vacío'));
            return;
          }
          if (options.download !== false) {
            triggerDownload(blob, filename);
          }
          notifyStatus(`✓ PNG limpio exportado (${theme === 'light' ? 'Académico' : 'Oscuro'} 2x)`);
          resolve({ filename, blob, width: canvas.width, height: canvas.height, meta: snapshot.meta });
        }, 'image/png');
      }))
      .catch((err) => {
        notifyStatus('⚠ Error al exportar PNG limpio');
        console.error('[AcademicExporter.exportCleanPNG]', err);
        throw err;
      });
  }

  // ═════════════════════════════════════════════════════════════════════════
  // MOTOR PDF 1.4 NATIVO SIN DEPENDENCIAS EXTERNAS (SimplePDF)
  // ═════════════════════════════════════════════════════════════════════════
  const WINANSI_MAP = {
    0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85,
    0x2020: 0x86, 0x2021: 0x87, 0x02C6: 0x88, 0x2030: 0x89, 0x0160: 0x8A,
    0x2039: 0x8B, 0x0152: 0x8C, 0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92,
    0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97,
    0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B, 0x0153: 0x9C,
    0x017E: 0x9E, 0x0178: 0x9F,
  };

  function encodeWinAnsi(str) {
    const text = String(str ?? '')
      .replace(/−/g, '-')
      .replace(/≤/g, '<=')
      .replace(/≥/g, '>=')
      .replace(/≠/g, '!=')
      .replace(/→/g, '->')
      .replace(/★/g, '*')
      .replace(/▶/g, '>')
      .replace(/●/g, 'o')
      .replace(/■/g, '#')
      .replace(/⚠/g, '[!]')
      .replace(/✓/g, '[OK]');
    const bytes = [];
    for (let i = 0; i < text.length; i++) {
      const cp = text.charCodeAt(i);
      if (cp <= 0xFF) {
        bytes.push(cp);
      } else if (WINANSI_MAP[cp] !== undefined) {
        bytes.push(WINANSI_MAP[cp]);
      } else {
        bytes.push(0x3F); // '?'
      }
    }
    return bytes;
  }

  function pdfStrHex(str) {
    const bytes = encodeWinAnsi(str);
    let hex = '<';
    for (let i = 0; i < bytes.length; i++) {
      hex += bytes[i].toString(16).padStart(2, '0').toUpperCase();
    }
    return hex + '>';
  }

  function dataUrlToUint8(dataUrl) {
    const b64 = dataUrl.split(',')[1];
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  }

  function wrapPdfText(str, maxChars) {
    const words = String(str ?? '').split(/\s+/).filter(Boolean);
    if (words.length === 0) return [''];
    const lines = [];
    let cur = '';
    for (const w of words) {
      if (!cur) {
        cur = w;
      } else if (cur.length + 1 + w.length <= maxChars) {
        cur += ' ' + w;
      } else {
        lines.push(cur);
        cur = w;
      }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  /**
   * Construye el archivo PDF binario en memoria con objetos Type1, WinAnsi y XObject JPEG.
   */
  function buildAcademicPdfBytes(snapshot, imgData, cfg) {
    const { meta } = snapshot;
    const isLandscape = cfg.orientation === 'landscape'
      || (cfg.orientation === 'auto' && imgData.width >= imgData.height * 1.15);

    const pageW = isLandscape ? 792 : 612;
    const pageH = isLandscape ? 612 : 792;
    const margin = 34;
    const contentW = pageW - margin * 2;

    const jpegBytes = dataUrlToUint8(imgData.jpegUrl);

    // Helper de comandos de dibujo PDF por página (origen arriba-izquierda convertido a Y abajo-arriba)
    function createPageStream() {
      const cmds = [];
      const py = (topY) => (pageH - topY).toFixed(2);
      return {
        cmds,
        setFill(r, g, b) { cmds.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg`); },
        setStroke(r, g, b, lw = 0.7) {
          cmds.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} RG ${lw.toFixed(2)} w`);
        },
        rect(x, topY, w, h, mode = 'S') {
          cmds.push(`${x.toFixed(2)} ${(pageH - topY - h).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re ${mode}`);
        },
        line(x1, y1, x2, y2) {
          cmds.push(`${x1.toFixed(2)} ${py(y1)} m ${x2.toFixed(2)} ${py(y2)} l S`);
        },
        text(str, x, topY, size = 10, bold = false) {
          const fontRef = bold ? '/F2' : '/F1';
          cmds.push(`BT ${fontRef} ${size.toFixed(1)} Tf ${x.toFixed(2)} ${py(topY)} Td ${pdfStrHex(str)} Tj ET`);
        },
        textRight(str, rightX, topY, size = 10, bold = false) {
          const estW = String(str ?? '').length * size * 0.50;
          this.text(str, rightX - estW, topY, size, bold);
        },
        drawImage(x, topY, w, h) {
          cmds.push(`q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${x.toFixed(2)} ${(pageH - topY - h).toFixed(2)} cm /Im1 Do Q`);
        },
        toString() { return cmds.join('\n'); }
      };
    }

    const pages = [];
    const p1 = createPageStream();
    let curY = margin;

    // ── Encabezado Académico ──
    const hdrH = 56;
    p1.setFill(0.953, 0.965, 0.984);
    p1.setStroke(0.796, 0.835, 0.882, 0.9);
    p1.rect(margin, curY, contentW, hdrH, 'B');

    // Franja lateral izquierda institucional
    p1.setFill(0.114, 0.306, 0.847);
    p1.rect(margin, curY, 5, hdrH, 'f');

    p1.setFill(0.114, 0.306, 0.847);
    p1.text(`MATERIA: ${cfg.subject}`, margin + 14, curY + 16, 10.5, true);
    p1.setFill(0.059, 0.090, 0.165);
    p1.text(`MODELO: ${meta.title}`, margin + 14, curY + 32, 12.0, true);
    const subParts = [`Fecha: ${cfg.dateLabel}`, `Criterio: ${meta.optimizeLabel}`, `Modo: ${meta.metricName}`];
    if (cfg.author) subParts.unshift(`Estudiante: ${cfg.author}`);
    p1.setFill(0.278, 0.333, 0.412);
    p1.text(subParts.join('   |   '), margin + 14, curY + 46, 8.2, false);

    // Badge derecho con valor óptimo destacado
    p1.setFill(0.996, 0.953, 0.780);
    p1.setStroke(0.851, 0.467, 0.024, 1.0);
    const badgeW = 148;
    p1.rect(margin + contentW - badgeW - 8, curY + 8, badgeW, 40, 'B');
    p1.setFill(0.573, 0.251, 0.055);
    p1.text(`${meta.metricShort} OPTIMO`, margin + contentW - badgeW, curY + 21, 7.8, true);
    p1.setFill(0.059, 0.090, 0.165);
    p1.text(meta.bestValueText, margin + contentW - badgeW, curY + 38, 12.5, true);

    curY += hdrH + 8;

    // ── Barra de Leyenda visual de Ruta Óptima ──
    const legH = 20;
    p1.setFill(0.973, 0.980, 0.988);
    p1.setStroke(0.820, 0.855, 0.898, 0.6);
    p1.rect(margin, curY, contentW, legH, 'B');
    p1.setFill(0.114, 0.306, 0.847);
    p1.text('LEYENDA:', margin + 10, curY + 13, 8.0, true);
    p1.setFill(0.15, 0.20, 0.28);
    p1.text('[#] Decision   (o) Azar   [>] Terminal', margin + 62, curY + 13, 8.0, false);
    p1.setFill(0.706, 0.325, 0.035);
    p1.text(`--- Ruta Optima Resuelta: ${meta.bestBranch}`, margin + 235, curY + 13, 8.2, true);
    curY += legH + 10;

    // ── Determinar espacio para árbol y tabla resumen ──
    const footerSpace = 24;
    const maxAvailH = pageH - curY - margin - footerSpace;
    const imgRatio = imgData.width / Math.max(1, imgData.height);

    // Calcular dimensiones del marco del gráfico
    const maxSamePageTableH = 110 + Math.min(meta.alternatives.length, 4) * 18 + 42;
    const availForChartSamePage = maxAvailH - maxSamePageTableH;
    let boxW = contentW;
    let boxH = boxW / imgRatio;
    let splitSummaryPage2 = false;

    if (meta.alternatives.length <= 4 && meta.totalNodes <= 9 && availForChartSamePage >= 180) {
      // Árbol compacto: ajustar altura para que diagrama y tabla resumen quepan nítidos en la Página 1
      splitSummaryPage2 = false;
      if (boxH > availForChartSamePage - 14) {
        boxH = availForChartSamePage - 14;
        boxW = Math.min(contentW, boxH * imgRatio);
      }
    } else {
      // Árbol mediano/grande: aprovechar toda la Página 1 para legibilidad del gráfico y Página 2 para el resumen
      splitSummaryPage2 = true;
      const targetH = Math.min(maxAvailH - 20, boxH);
      boxH = targetH;
      const scaledW = boxH * imgRatio;
      if (scaledW <= contentW) {
        boxW = scaledW;
      } else {
        boxW = contentW;
        boxH = boxW / imgRatio;
      }
    }

    // Encerrar imagen en recuadro limpio (pintar imagen y trazar borde encima para evitar cortes visuales)
    const frameH = boxH + 14;
    p1.setFill(1, 1, 1);
    p1.rect(margin, curY, contentW, frameH, 'f');
    const imgX = margin + (contentW - boxW) / 2;
    p1.drawImage(imgX, curY + 7, boxW, boxH);
    p1.setStroke(0.796, 0.835, 0.882, 0.9);
    p1.rect(margin, curY, contentW, frameH, 'S');
    curY += frameH + 10;

    // ── Sección Resumen y Tabla de Decisión Óptima ──
    let targetPage = p1;
    let tblY = curY;
    if (splitSummaryPage2) {
      pages.push(p1);
      const p2 = createPageStream();
      // Mini encabezado página 2
      p2.setFill(0.953, 0.965, 0.984);
      p2.setStroke(0.796, 0.835, 0.882, 0.8);
      p2.rect(margin, margin, contentW, 28, 'B');
      p2.setFill(0.114, 0.306, 0.847);
      p2.text(`${cfg.subject} — ${meta.title}`, margin + 10, margin + 18, 9.5, true);
      targetPage = p2;
      tblY = margin + 38;
    }

    // Título sección resumen
    targetPage.setFill(0.059, 0.090, 0.165);
    targetPage.text('RESUMEN DE DECISION OPTIMA Y ALTERNATIVAS EVALUADAS', margin, tblY + 11, 10.0, true);
    tblY += 18;

    if (meta.hasProbErr) {
      targetPage.setFill(0.996, 0.949, 0.949);
      targetPage.setStroke(0.863, 0.149, 0.149, 0.9);
      targetPage.rect(margin, tblY, contentW, 20, 'B');
      targetPage.setFill(0.725, 0.110, 0.110);
      targetPage.text(`[!] Advertencia: ${meta.probErrorCount} nodo(s) de azar no suman probabilidad = 100%. Corrige las probabilidades para habilitar la ruta optima.`, margin + 8, tblY + 13, 8.0, true);
      tblY += 25;
    }

    // Caja de Resumen Ejecutivo (2 filas x 2 columnas)
    const sumBoxH = 44;
    targetPage.setFill(0.973, 0.980, 0.988);
    targetPage.setStroke(0.796, 0.835, 0.882, 0.8);
    targetPage.rect(margin, tblY, contentW, sumBoxH, 'B');
    const colMid = margin + contentW * 0.55;
    targetPage.line(colMid, tblY, colMid, tblY + sumBoxH);
    targetPage.line(margin, tblY + 22, margin + contentW, tblY + 22);

    targetPage.setFill(0.278, 0.333, 0.412);
    targetPage.text('Decision Optima:', margin + 8, tblY + 14, 8.5, true);
    targetPage.setFill(0.573, 0.251, 0.055);
    targetPage.text(meta.bestBranch, margin + 90, tblY + 14, 8.8, true);

    targetPage.setFill(0.278, 0.333, 0.412);
    targetPage.text(`${meta.metricShort} Optimo:`, colMid + 8, tblY + 14, 8.5, true);
    targetPage.setFill(0.059, 0.090, 0.165);
    targetPage.text(meta.bestValueText, colMid + 72, tblY + 14, 8.8, true);

    targetPage.setFill(0.278, 0.333, 0.412);
    targetPage.text('Estructura:', margin + 8, tblY + 36, 8.5, true);
    targetPage.setFill(0.059, 0.090, 0.165);
    targetPage.text(`${meta.totalNodes} nodos | ${meta.depth} niveles`, margin + 68, tblY + 36, 8.5, false);

    targetPage.setFill(0.278, 0.333, 0.412);
    targetPage.text('Criterio:', colMid + 8, tblY + 36, 8.5, true);
    targetPage.setFill(0.059, 0.090, 0.165);
    targetPage.text(meta.utilityMode ? `CE (R = ${meta.R})` : `${meta.optimizeMode.toUpperCase()} (${meta.metricShort})`, colMid + 55, tblY + 36, 8.5, false);

    tblY += sumBoxH + 10;

    // Tabla de Alternativas Evaluadas desde la Decisión Raíz
    const col1W = contentW * 0.40;
    const col2W = contentW * 0.16;
    const col3W = contentW * 0.15;
    const col4W = contentW * 0.16;
    const col5W = contentW * 0.13;
    const rowH = 18;

    // Encabezado de tabla
    targetPage.setFill(0.886, 0.910, 0.941);
    targetPage.setStroke(0.580, 0.639, 0.722, 0.8);
    targetPage.rect(margin, tblY, contentW, rowH, 'B');
    targetPage.setFill(0.059, 0.090, 0.165);
    targetPage.text('Alternativa (Raiz)', margin + 6, tblY + 12, 8.2, true);
    targetPage.text('Tipo Nodo', margin + col1W + 6, tblY + 12, 8.2, true);
    targetPage.text('Costo Parcial', margin + col1W + col2W + 6, tblY + 12, 8.2, true);
    targetPage.text(`${meta.metricShort} Calculado`, margin + col1W + col2W + col3W + 6, tblY + 12, 8.2, true);
    targetPage.text('Estado', margin + col1W + col2W + col3W + col4W + 6, tblY + 12, 8.2, true);
    tblY += rowH;

    const fmtFn = getFmtFn();
    const maxRows = Math.min(meta.alternatives.length, 10);
    for (let i = 0; i < maxRows; i++) {
      const alt = meta.alternatives[i];
      if (alt.optimal) {
        targetPage.setFill(0.996, 0.969, 0.878);
      } else {
        targetPage.setFill(i % 2 === 0 ? 1 : 0.980, i % 2 === 0 ? 1 : 0.984, i % 2 === 0 ? 1 : 0.992);
      }
      targetPage.setStroke(0.796, 0.835, 0.882, 0.6);
      targetPage.rect(margin, tblY, contentW, rowH, 'B');
      targetPage.setFill(0.059, 0.090, 0.165);
      const lbl = alt.label.length > 34 ? alt.label.substring(0, 33) + '...' : alt.label;
      targetPage.text(lbl, margin + 6, tblY + 12, 8.2, alt.optimal);
      const tName = alt.type === 'chance' ? 'Azar' : alt.type === 'decision' ? 'Decision' : 'Terminal';
      targetPage.text(tName, margin + col1W + 6, tblY + 12, 8.0, false);
      targetPage.text(alt.cost ? fmtFn(alt.cost) : '0', margin + col1W + col2W + 6, tblY + 12, 8.0, false);
      targetPage.text(alt.valueText, margin + col1W + col2W + col3W + 6, tblY + 12, 8.2, alt.optimal);
      targetPage.setFill(alt.optimal ? 0.573 : 0.392, alt.optimal ? 0.251 : 0.455, alt.optimal ? 0.055 : 0.545);
      targetPage.text(alt.optimal ? '* OPTIMA' : 'Descartada', margin + col1W + col2W + col3W + col4W + 6, tblY + 12, 8.0, alt.optimal);
      tblY += rowH;
    }

    // Secuencia explicativa de la ruta óptima e interpretación académica
    if (meta.optimalSteps.length > 1 && tblY + 26 < pageH - margin - 20) {
      tblY += 8;
      const routeLabels = meta.optimalSteps.map(s => `${s.label} (${s.metric})`).join(' -> ');
      const wrapped = wrapPdfText(`Ruta optima principal: ${routeLabels}`, Math.floor(contentW / 4.8));
      targetPage.setFill(0.059, 0.090, 0.165);
      for (const line of wrapped.slice(0, 3)) {
        targetPage.text(line, margin, tblY + 10, 8.0, false);
        tblY += 12;
      }
    }
    if (!meta.hasProbErr && tblY + 22 < pageH - margin - 18) {
      tblY += 4;
      const interp = `Interpretacion: Bajo el criterio de ${meta.optimizeLabel} evaluado por ${meta.metricName}, la alternativa recomendada es "${meta.bestBranch}" con un valor esperado optimo de ${meta.bestValueText}.`;
      const iLines = wrapPdfText(interp, Math.floor(contentW / 4.7));
      targetPage.setFill(0.278, 0.333, 0.412);
      for (const line of iLines.slice(0, 2)) {
        targetPage.text(line, margin, tblY + 10, 7.8, false);
        tblY += 11;
      }
    }

    pages.push(targetPage);

    // Añadir pie de página a todas las páginas
    for (let i = 0; i < pages.length; i++) {
      pages[i].setFill(0.45, 0.50, 0.58);
      pages[i].text(`DecisionTree Pro · AIGENOTECH SRL   |   Exportacion academica limpia`, margin, pageH - 18, 7.5, false);
      pages[i].textRight(`Pagina ${i + 1} de ${pages.length}`, margin + contentW, pageH - 18, 7.5, false);
    }

    // ── Serialización binaria PDF 1.4 con tabla xref exacta en bytes ──
    const enc = new TextEncoder();
    const parts = [];
    let byteOffset = 0;
    const offsets = [0]; // obj 0 libre

    function pushBytes(u8) {
      parts.push(u8);
      byteOffset += u8.length;
    }
    function pushAscii(s) {
      pushBytes(enc.encode(s));
    }

    pushAscii('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

    // Reservamos IDs:
    // 1 = Catalog, 2 = Pages, 3 = Font F1 (Helvetica), 4 = Font F2 (Helvetica-Bold), 5 = Image Im1
    // Luego pares (Page, Content) desde obj 6
    const pageObjIds = pages.map((_, i) => 6 + i * 2);

    function startObj(id) {
      offsets[id] = byteOffset;
      pushAscii(`${id} 0 obj\n`);
    }
    function endObj() {
      pushAscii('\nendobj\n');
    }

    startObj(1);
    pushAscii('<< /Type /Catalog /Pages 2 0 R >>');
    endObj();

    startObj(2);
    pushAscii(`<< /Type /Pages /Kids [${pageObjIds.map(id => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`);
    endObj();

    startObj(3);
    pushAscii('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    endObj();

    startObj(4);
    pushAscii('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    endObj();

    startObj(5);
    pushAscii(`<< /Type /XObject /Subtype /Image /Width ${imgData.pixelW} /Height ${imgData.pixelH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`);
    pushBytes(jpegBytes);
    pushAscii('\nendstream');
    endObj();

    for (let i = 0; i < pages.length; i++) {
      const pObjId = 6 + i * 2;
      const cObjId = pObjId + 1;
      const streamBytes = enc.encode(pages[i].toString());

      startObj(pObjId);
      pushAscii(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << /Im1 5 0 R >> >> /Contents ${cObjId} 0 R >>`);
      endObj();

      startObj(cObjId);
      pushAscii(`<< /Length ${streamBytes.length} >>\nstream\n`);
      pushBytes(streamBytes);
      pushAscii('\nendstream');
      endObj();
    }

    const xrefStart = byteOffset;
    const objCount = offsets.length;
    pushAscii(`xref\n0 ${objCount}\n0000000000 65535 f \n`);
    for (let id = 1; id < objCount; id++) {
      pushAscii(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
    }
    pushAscii(`trailer\n<< /Size ${objCount} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);

    const totalLen = parts.reduce((acc, a) => acc + a.length, 0);
    const out = new Uint8Array(totalLen);
    let pos = 0;
    for (const chunk of parts) {
      out.set(chunk, pos);
      pos += chunk.length;
    }
    return { pdfBytes: out, pageCount: pages.length };
  }

  // ═════════════════════════════════════════════════════════════════════════
  // REQUERIMIENTO 2 — EXPORTACIÓN A PDF ACADÉMICO
  // ═════════════════════════════════════════════════════════════════════════
  function exportPDF(options = {}) {
    const snapshot = buildSolvedSnapshot();
    if (!snapshot) {
      notifyStatus('⚠ No hay árbol para exportar a PDF');
      return Promise.resolve(null);
    }

    const cfg = {
      subject: (options.subject || 'Investigación de Operaciones / Teoría de Decisiones').trim(),
      author: (options.author || '').trim(),
      theme: options.theme === 'dark' ? 'dark' : 'light',
      orientation: options.orientation || 'auto',
      dateLabel: new Date().toLocaleDateString('es-BO', { year: 'numeric', month: '2-digit', day: '2-digit' }),
    };
    const filename = options.filename || safeFilename(snapshot.tree, '.pdf');

    return renderCleanTreeCanvas(snapshot, { theme: cfg.theme, scale: 2.5, pad: 44, showWatermark: false })
      .then(({ canvas, logicalWidth, logicalHeight }) => {
        const jpegUrl = canvas.toDataURL('image/jpeg', 0.94);
        const { pdfBytes, pageCount } = buildAcademicPdfBytes(snapshot, {
          jpegUrl,
          width: logicalWidth,
          height: logicalHeight,
          pixelW: canvas.width,
          pixelH: canvas.height,
        }, cfg);

        const blob = new Blob([pdfBytes], { type: 'application/pdf' });
        if (options.download !== false) {
          triggerDownload(blob, filename);
        }
        notifyStatus(`✓ PDF académico exportado (${pageCount} pág.)`);
        return { filename, blob, bytes: pdfBytes, pageCount, meta: snapshot.meta };
      })
      .catch((err) => {
        notifyStatus('⚠ Error al generar documento PDF');
        console.error('[AcademicExporter.exportPDF]', err);
        throw err;
      });
  }

  // ═════════════════════════════════════════════════════════════════════════
  // MODAL DE EXPORTACIÓN PDF ACADÉMICO
  // ═════════════════════════════════════════════════════════════════════════
  function openPdfExportModal() {
    const snapshot = buildSolvedSnapshot();
    if (!snapshot) {
      notifyStatus('⚠ Carga o construye un árbol antes de exportar a PDF');
      return;
    }
    const overlay = document.getElementById('modal-pdf-export');
    if (!overlay) {
      exportPDF();
      return;
    }
    const subEl = document.getElementById('pdf-subject');
    const modEl = document.getElementById('pdf-model-preview');
    const decEl = document.getElementById('pdf-decision-preview');
    if (subEl && !subEl.value) subEl.value = 'Investigación de Operaciones / Teoría de Decisiones';
    if (modEl) modEl.textContent = snapshot.meta.title;
    if (decEl) decEl.textContent = `${snapshot.meta.bestBranch} (${snapshot.meta.metricShort}: ${snapshot.meta.bestValueText})`;
    overlay.classList.add('open');
  }

  function closePdfExportModal() {
    const overlay = document.getElementById('modal-pdf-export');
    if (overlay) overlay.classList.remove('open');
  }

  function confirmPdfExport() {
    const subject = document.getElementById('pdf-subject')?.value || 'Investigación de Operaciones / Teoría de Decisiones';
    const author = document.getElementById('pdf-author')?.value || '';
    const theme = document.getElementById('pdf-theme')?.value || 'light';
    const orientation = document.getElementById('pdf-orientation')?.value || 'auto';
    closePdfExportModal();
    return exportPDF({ subject, author, theme, orientation });
  }

  // API pública integrada con el proyecto
  const api = {
    buildSolvedSnapshot,
    buildCleanSVG,
    renderCleanTreeCanvas,
    exportCleanPNG,
    exportPDF,
    openPdfExportModal,
    closePdfExportModal,
    confirmPdfExport,
  };

  global.AcademicExporter = api;
  global.exportPNG = exportCleanPNG;
  global.exportPDF = exportPDF;
  global.openPdfExportModal = openPdfExportModal;
  global.closePdfExportModal = closePdfExportModal;
  global.confirmPdfExport = confirmPdfExport;
})(typeof window !== 'undefined' ? window : this);
