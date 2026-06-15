const ExcelJS = require('exceljs');
const fs = require('fs');
const path = require('path');

const DIR = __dirname;
const stock = JSON.parse(fs.readFileSync(path.join(DIR, 'datos-stock.json'), 'utf8'));
const fabrica = JSON.parse(fs.readFileSync(path.join(DIR, 'datos-fabrica.json'), 'utf8'));
const curvaRaw = fs.readFileSync(path.join(DIR, 'datos-curva.txt'), 'utf8').trim().split('\n');

// ---------- estilos ----------
const GOLD = 'FFC9A227';
const GOLDDK = 'FF9C7B1E';
const DARK = 'FF1D1D1F';
const LIGHT = 'FFF5F5F7';
const LINE = 'FFE5E5EA';
const GREEN = 'FF2E7D32';
const GREENBG = 'FFE6F4EA';
const AMBER = 'FF9A6700';
const AMBERBG = 'FFFFF4E5';
const RED = 'FFB3261E';
const REDBG = 'FFFDECEA';

function thin() { return { style: 'thin', color: { argb: LINE } }; }
function borderAll() { return { top: thin(), left: thin(), bottom: thin(), right: thin() }; }

const wb = new ExcelJS.Workbook();
wb.creator = 'Centro de Mando · Top White';
wb.created = new Date('2026-06-10T12:00:00');

// ============================================================
// PORTADA
// ============================================================
(function portada() {
  const ws = wb.addWorksheet('Portada', { properties: { tabColor: { argb: GOLD } }, views: [{ showGridLines: false }] });
  ws.columns = [{ width: 3 }, { width: 26 }, { width: 90 }];
  let r = 2;
  ws.mergeCells(`B${r}:C${r}`);
  const t = ws.getCell(`B${r}`); t.value = 'TOP WHITE'; t.font = { name: 'Arial', size: 26, bold: true, color: { argb: DARK } };
  r++;
  ws.mergeCells(`B${r}:C${r}`);
  const s = ws.getCell(`B${r}`); s.value = 'Informe de Stock y Curvas de Producto'; s.font = { name: 'Arial', size: 14, color: { argb: GOLDDK }, bold: true };
  r += 2;
  const meta = [
    ['Generado', '10/06/2026'],
    ['Fuente', 'ERP Ninox Net (extracción directa)'],
    ['Sucursales', 'Palermo Off · Armenia · Villa del Parque · Lomitas'],
  ];
  meta.forEach(([k, v]) => {
    ws.getCell(`B${r}`).value = k; ws.getCell(`B${r}`).font = { name: 'Arial', size: 11, bold: true, color: { argb: DARK } };
    ws.getCell(`C${r}`).value = v; ws.getCell(`C${r}`).font = { name: 'Arial', size: 11, color: { argb: DARK } };
    r++;
  });
  r++;
  const secciones = [
    ['Hoja 1 · Stock Invierno 2026', 'Stock actual de los productos lanzados entre MARZO y MAYO 2026 (temporada Invierno 2026 del ERP), agrupado por categoría, con desglose por las 4 sucursales y los 2 canales de Fábrica (WhatsApp y Tiendanube).'],
    ['Hoja 2 · Stock Verano 2026', 'Stock actual de los productos lanzados entre AGOSTO 2025 y FEBRERO 2026 (temporada Verano 2026 del ERP), agrupado por categoría, con desglose por las 4 sucursales y los 2 canales de Fábrica (WhatsApp y Tiendanube).'],
    ['Hoja 3 · Curva Producido vs Vendido', 'Por cada producto: cuántas unidades se produjeron por talle (curva proyectada) vs. cuántas se vendieron por talle (curva real). Permite ver en qué talles se produjo de más o de menos.'],
  ];
  secciones.forEach(([h, d]) => {
    ws.mergeCells(`B${r}:C${r}`);
    const c = ws.getCell(`B${r}`); c.value = h; c.font = { name: 'Arial', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GOLD } };
    c.alignment = { vertical: 'middle', indent: 1 }; ws.getRow(r).height = 22;
    r++;
    ws.mergeCells(`B${r}:C${r}`);
    const cd = ws.getCell(`B${r}`); cd.value = d; cd.font = { name: 'Arial', size: 10, color: { argb: DARK } };
    cd.alignment = { wrapText: true, vertical: 'top', indent: 1 }; ws.getRow(r).height = 34;
    r += 2;
  });
  r++;
  ws.mergeCells(`B${r}:C${r}`);
  ws.getCell(`B${r}`).value = 'Notas metodológicas';
  ws.getCell(`B${r}`).font = { name: 'Arial', size: 12, bold: true, color: { argb: DARK } };
  r++;
  const notas = [
    '• "Lanzamiento" se determina por el tag de TEMPORADA del artículo en el ERP (Invierno 2026 / Verano 2026), que es la agrupación nativa de la marca para cada lanzamiento.',
    '• Stock (Hojas 1 y 2) = unidades físicas (columna Total del stock), tipo Producto. Incluye las 4 sucursales (Lomitas, Palermo Off, Armenia, Villa del Parque) MÁS los 2 canales de la sucursal Fábrica: WhatsApp = depósito "Mayorista" (ex Fabrica) y Tiendanube = depósito "Tienda minorista". El Total suma las 6 columnas.',
    '• "Producido" (Hoja 3) = ingresos de fábrica + compras por talle (todas las sucursales/canales). "Vendido" = unidades vendidas por talle. Sell-through = Vendido ÷ Producido.',
    '• La Hoja 3 considera todo el histórico de cada producto para reflejar la curva completa de producción vs. ventas.',
  ];
  notas.forEach(n => {
    ws.mergeCells(`B${r}:C${r}`);
    const c = ws.getCell(`B${r}`); c.value = n; c.font = { name: 'Arial', size: 9.5, color: { argb: '5A5A5E'.padStart(8, 'F').slice(0, 8) } };
    c.font = { name: 'Arial', size: 9.5, color: { argb: 'FF5A5A5E' } };
    c.alignment = { wrapText: true, vertical: 'top', indent: 1 }; ws.getRow(r).height = 26;
    r++;
  });
})();

// ============================================================
// HOJAS 1 y 2 — Stock por categoría
// ============================================================
function hojaStock(nombre, titulo, subtitulo, data, fabAgg, tabColor) {
  const ws = wb.addWorksheet(nombre, { properties: { tabColor: { argb: tabColor } }, views: [{ showGridLines: false, state: 'frozen', ySplit: 5 }] });
  ws.columns = [
    { width: 20 }, { width: 11 }, { width: 12 }, { width: 11 }, { width: 15 },
    { width: 17 }, { width: 18 }, { width: 14 }, { width: 11 }, { width: 11 },
  ];
  // merge 4 sucursales + canales fábrica por categoría
  const cats = []; const seen = {};
  data.forEach(d => { seen[d.cat] = true; cats.push(d.cat); });
  Object.keys(fabAgg).forEach(c => { if (!seen[c]) { seen[c] = true; cats.push(c); } });
  const byCat = {}; data.forEach(d => byCat[d.cat] = d);
  const rows = cats.map(cat => {
    const d = byCat[cat] || { cat, arts: 0, Lomitas: 0, 'Palermo Off': 0, Armenia: 0, 'Villa del Parque': 0 };
    const f = fabAgg[cat] || { wsp: 0, tn: 0 };
    const total = (d.Lomitas || 0) + (d['Palermo Off'] || 0) + (d.Armenia || 0) + (d['Villa del Parque'] || 0) + f.wsp + f.tn;
    return { cat, Lom: d.Lomitas || 0, Pal: d['Palermo Off'] || 0, Arm: d.Armenia || 0, VdP: d['Villa del Parque'] || 0, wsp: f.wsp, tn: f.tn, total, arts: d.arts || 0 };
  });
  rows.sort((a, b) => b.total - a.total);
  const grand = rows.reduce((a, b) => a + b.total, 0);

  ws.mergeCells('A1:J1');
  const t = ws.getCell('A1'); t.value = titulo; t.font = { name: 'Arial', size: 16, bold: true, color: { argb: DARK } };
  ws.getRow(1).height = 24;
  ws.mergeCells('A2:J2');
  const s = ws.getCell('A2'); s.value = subtitulo; s.font = { name: 'Arial', size: 10.5, color: { argb: GOLDDK }, italic: true };
  ws.getRow(2).height = 16;
  ws.getRow(3).height = 6;

  const headers = ['Categoría', 'Lomitas', 'Palermo Off', 'Armenia', 'Villa del Parque', 'WhatsApp\n(dep. Mayorista)', 'Tiendanube\n(dep. T. minorista)', 'Total unidades', '% del total', 'Artículos'];
  const hr = 4;
  headers.forEach((h, i) => {
    const c = ws.getCell(hr, i + 1);
    c.value = h;
    c.font = { name: 'Arial', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
    // canales Fábrica con un tono distinto
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: (i === 5 || i === 6) ? GOLDDK : GOLD } };
    c.alignment = { vertical: 'middle', horizontal: i === 0 ? 'left' : 'center', wrapText: true };
    c.border = borderAll();
  });
  ws.getRow(hr).height = 34;

  let row = hr + 1;
  rows.forEach((d, idx) => {
    const vals = [d.cat, d.Lom, d.Pal, d.Arm, d.VdP, d.wsp, d.tn, d.total, d.total / grand, d.arts];
    vals.forEach((v, i) => {
      const c = ws.getCell(row, i + 1);
      c.value = v;
      c.border = borderAll();
      c.font = { name: 'Arial', size: 10, color: { argb: DARK }, bold: i === 0 || i === 7 };
      if (idx % 2 === 1) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: LIGHT } };
      if (i === 5 || i === 6) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: idx % 2 === 1 ? 'FFF3ECD6' : 'FFFAF4E2' } };
      if (i === 0) c.alignment = { vertical: 'middle', indent: 1 };
      else c.alignment = { vertical: 'middle', horizontal: 'center' };
      if (i === 8) c.numFmt = '0.0%';
      else if (i >= 1) c.numFmt = '#,##0';
    });
    ws.getRow(row).height = 18;
    row++;
  });
  // total
  const sum = k => rows.reduce((a, b) => a + b[k], 0);
  const totVals = ['TOTAL', sum('Lom'), sum('Pal'), sum('Arm'), sum('VdP'), sum('wsp'), sum('tn'), grand, 1, sum('arts')];
  totVals.forEach((v, i) => {
    const c = ws.getCell(row, i + 1);
    c.value = v;
    c.font = { name: 'Arial', size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: DARK } };
    c.alignment = { vertical: 'middle', horizontal: i === 0 ? 'left' : 'center', indent: i === 0 ? 1 : 0 };
    c.border = borderAll();
    if (i === 8) c.numFmt = '0.0%';
    else if (i >= 1) c.numFmt = '#,##0';
  });
  ws.getRow(row).height = 20;
}

hojaStock(
  '1. Stock Invierno 2026',
  'Stock actual · Productos lanzados Mar–May 2026',
  'Temporada Invierno 2026 · por categoría · 4 sucursales + canales Fábrica (WhatsApp / Tiendanube) · datos al 10/06/2026',
  stock['Invierno 2026'], fabrica['Invierno 2026'], 'FF2E5BFF'
);
hojaStock(
  '2. Stock Verano 2026',
  'Stock actual · Productos lanzados Ago 2025 – Feb 2026',
  'Temporada Verano 2026 · por categoría · 4 sucursales + canales Fábrica (WhatsApp / Tiendanube) · datos al 10/06/2026',
  stock['Verano 2026'], fabrica['Verano 2026'], 'FFFF9500'
);

// ============================================================
// HOJA 3 — Curva producido vs vendido
// ============================================================
function parseCurva(line) {
  const p = line.split(' ~ ');
  const cat = p[0], cod = p[1], desc = p[2];
  const prod = +p[3], vend = +p[4], pct = p[5] === '' ? null : +p[5];
  const toks = p[6].trim().split(/\s+/);
  const curve = [];
  for (let i = 0; i + 2 < toks.length + 1; i += 3) {
    if (toks[i] === undefined) break;
    curve.push({ t: toks[i], prod: +toks[i + 1], vend: +toks[i + 2] });
  }
  return { cat, cod, desc, prod, vend, pct, curve };
}
const arts = curvaRaw.map(parseCurva);
// agrupar por categoría preservando orden
const cats = [];
const byCat = {};
arts.forEach(a => { if (!byCat[a.cat]) { byCat[a.cat] = []; cats.push(a.cat); } byCat[a.cat].push(a); });

const ws = wb.addWorksheet('3. Curva Prod vs Vend', { properties: { tabColor: { argb: GOLD } }, views: [{ showGridLines: false, state: 'frozen', ySplit: 5 }] });
ws.columns = [
  { width: 13 }, { width: 34 }, { width: 11 }, { width: 11 }, { width: 13 },
  { width: 30 }, { width: 30 }, { width: 17 }, { width: 17 },
];
ws.mergeCells('A1:I1');
ws.getCell('A1').value = 'Curva de producto · Producido vs. Vendido (por talle)';
ws.getCell('A1').font = { name: 'Arial', size: 16, bold: true, color: { argb: DARK } };
ws.getRow(1).height = 24;
ws.mergeCells('A2:I2');
ws.getCell('A2').value = 'Proyección (lo producido por talle) vs. realidad (lo vendido por talle) · todos los canales · histórico del producto';
ws.getCell('A2').font = { name: 'Arial', size: 10.5, color: { argb: GOLDDK }, italic: true };
ws.getRow(2).height = 16;
ws.getRow(3).height = 6;

const H = ['Código', 'Descripción', 'Producido', 'Vendido', 'Sell-through', 'Curva PRODUCIDA (talle: u.)', 'Curva VENDIDA (talle: u.)', 'Talle sobre-stock', 'Talle más fuerte'];
const hr = 4;
H.forEach((h, i) => {
  const c = ws.getCell(hr, i + 1);
  c.value = h;
  c.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
  c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GOLD } };
  c.alignment = { vertical: 'middle', horizontal: i === 0 || i === 1 ? 'left' : 'center', wrapText: true };
  c.border = borderAll();
});
ws.getRow(hr).height = 30;

function pctColor(pct) {
  if (pct == null) return null;
  if (pct < 35) return { fg: REDBG, font: RED };
  if (pct < 65) return { fg: AMBERBG, font: AMBER };
  if (pct >= 80) return { fg: GREENBG, font: GREEN };
  return null;
}
function curveStr(curve, key) {
  return curve.map(c => `${c.t}: ${c[key]}`).join('   ');
}
// talle más flojo/fuerte por sell-through (sólo talles con prod>=10 para evitar ruido)
function extremos(curve) {
  const elig = curve.filter(c => c.prod >= 10);
  if (!elig.length) return { flojo: '—', fuerte: '—' };
  const withSt = elig.map(c => ({ t: c.t, st: c.vend / c.prod }));
  withSt.sort((a, b) => a.st - b.st);
  const flojo = withSt[0], fuerte = withSt[withSt.length - 1];
  return {
    flojo: `${flojo.t} (${Math.round(flojo.st * 100)}%)`,
    fuerte: `${fuerte.t} (${Math.round(fuerte.st * 100)}%)`,
  };
}

let row = hr + 1;
cats.forEach(cat => {
  const items = byCat[cat];
  const cprod = items.reduce((a, b) => a + b.prod, 0);
  const cvend = items.reduce((a, b) => a + b.vend, 0);
  // banner categoría
  ws.mergeCells(`A${row}:I${row}`);
  const bc = ws.getCell(`A${row}`);
  bc.value = `${cat}   ·   ${items.length} art.   ·   producido ${cprod.toLocaleString('es-AR')}   ·   vendido ${cvend.toLocaleString('es-AR')}   ·   sell-through ${Math.round(cvend / cprod * 100)}%`;
  bc.font = { name: 'Arial', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
  bc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: DARK } };
  bc.alignment = { vertical: 'middle', indent: 1 };
  ws.getRow(row).height = 22;
  row++;
  items.forEach((a, idx) => {
    const ext = extremos(a.curve);
    const vals = [a.cod, a.desc, a.prod, a.vend, a.pct == null ? null : a.pct / 100,
      curveStr(a.curve, 'prod'), curveStr(a.curve, 'vend'), ext.flojo, ext.fuerte];
    vals.forEach((v, i) => {
      const c = ws.getCell(row, i + 1);
      c.value = v;
      c.border = borderAll();
      c.font = { name: 'Arial', size: 9.5, color: { argb: DARK }, bold: i === 0 };
      if (idx % 2 === 1) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: LIGHT } };
      if (i === 1 || i === 5 || i === 6) c.alignment = { vertical: 'middle', horizontal: 'left', indent: 1, wrapText: false };
      else c.alignment = { vertical: 'middle', horizontal: i === 0 ? 'left' : 'center', indent: i === 0 ? 1 : 0 };
      if (i === 2 || i === 3) c.numFmt = '#,##0';
      if (i === 4) {
        c.numFmt = '0.0%';
        const col = pctColor(a.pct);
        if (col) { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: col.fg } }; c.font = { name: 'Arial', size: 9.5, bold: true, color: { argb: col.font } }; }
      }
    });
    ws.getRow(row).height = 16;
    row++;
  });
});

// ============================================================
const out = path.join(DIR, 'Informe_Stock_TopWhite.xlsx');
wb.xlsx.writeFile(out).then(() => {
  console.log('OK ->', out);
  console.log('Hojas:', wb.worksheets.map(w => w.name).join(' | '));
  console.log('Artículos curva:', arts.length, '· Categorías:', cats.length);
});
