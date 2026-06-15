// Versión compacta para subir a Google Drive / Sheets (xlsx liviano, conserva 3 hojas)
const ExcelJS = require('exceljs');
const fs = require('fs');
const path = require('path');
const DIR = __dirname;
const stock = JSON.parse(fs.readFileSync(path.join(DIR, 'datos-stock.json'), 'utf8'));
const fabrica = JSON.parse(fs.readFileSync(path.join(DIR, 'datos-fabrica.json'), 'utf8'));
const curvaRaw = fs.readFileSync(path.join(DIR, 'datos-curva.txt'), 'utf8').trim().split('\n');

const GOLD = 'FFC9A227', GOLDDK = 'FF9C7B1E', DARK = 'FF1D1D1F', LIGHT = 'FFF5F5F7', LINE = 'FFE5E5EA';
const wb = new ExcelJS.Workbook();

function hojaStock(nombre, titulo, data, fabAgg, tab) {
  const ws = wb.addWorksheet(nombre, { properties: { tabColor: { argb: tab } } });
  ws.columns = [{ width: 20 }, { width: 10 }, { width: 11 }, { width: 10 }, { width: 14 }, { width: 16 }, { width: 17 }, { width: 13 }, { width: 10 }, { width: 10 }];
  const cats = []; const seen = {};
  data.forEach(d => { seen[d.cat] = 1; cats.push(d.cat); });
  Object.keys(fabAgg).forEach(c => { if (!seen[c]) { seen[c] = 1; cats.push(c); } });
  const byCat = {}; data.forEach(d => byCat[d.cat] = d);
  let rows = cats.map(cat => {
    const d = byCat[cat] || { cat, arts: 0, Lomitas: 0, 'Palermo Off': 0, Armenia: 0, 'Villa del Parque': 0 };
    const f = fabAgg[cat] || { wsp: 0, tn: 0 };
    const total = (d.Lomitas||0)+(d['Palermo Off']||0)+(d.Armenia||0)+(d['Villa del Parque']||0)+f.wsp+f.tn;
    return { cat, Lom: d.Lomitas||0, Pal: d['Palermo Off']||0, Arm: d.Armenia||0, VdP: d['Villa del Parque']||0, wsp: f.wsp, tn: f.tn, total, arts: d.arts||0 };
  }).sort((a, b) => b.total - a.total);
  const grand = rows.reduce((a, b) => a + b.total, 0);
  ws.mergeCells('A1:J1'); const t = ws.getCell('A1'); t.value = titulo; t.font = { bold: true, size: 14, color: { argb: DARK } };
  const H = ['Categoría', 'Lomitas', 'Palermo Off', 'Armenia', 'Villa del Parque', 'WhatsApp (May.)', 'Tiendanube (T.min.)', 'Total', '% total', 'Artículos'];
  H.forEach((h, i) => { const c = ws.getCell(3, i + 1); c.value = h; c.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 9 }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: (i===5||i===6)?GOLDDK:GOLD } }; c.alignment = { wrapText: true, horizontal: i===0?'left':'center' }; });
  let r = 4;
  rows.forEach((d, idx) => {
    [d.cat, d.Lom, d.Pal, d.Arm, d.VdP, d.wsp, d.tn, d.total, d.total / grand, d.arts].forEach((v, i) => {
      const c = ws.getCell(r, i + 1); c.value = v; c.font = { size: 10, bold: i===0||i===7 };
      if (idx % 2) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: LIGHT } };
      if (i === 8) c.numFmt = '0.0%'; else if (i >= 1) c.numFmt = '#,##0';
      if (i !== 0) c.alignment = { horizontal: 'center' };
    });
    r++;
  });
  const sum = k => rows.reduce((a, b) => a + b[k], 0);
  ['TOTAL', sum('Lom'), sum('Pal'), sum('Arm'), sum('VdP'), sum('wsp'), sum('tn'), grand, 1, sum('arts')].forEach((v, i) => {
    const c = ws.getCell(r, i + 1); c.value = v; c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: DARK } };
    if (i === 8) c.numFmt = '0.0%'; else if (i >= 1) c.numFmt = '#,##0'; if (i !== 0) c.alignment = { horizontal: 'center' };
  });
  ws.views = [{ state: 'frozen', ySplit: 3 }];
}
hojaStock('1. Stock Invierno 2026', 'Stock Invierno 2026 (lanzados Mar-May 2026) · 4 sucursales + WhatsApp + Tiendanube', stock['Invierno 2026'], fabrica['Invierno 2026'], 'FF2E5BFF');
hojaStock('2. Stock Verano 2026', 'Stock Verano 2026 (lanzados Ago25-Feb26) · 4 sucursales + WhatsApp + Tiendanube', stock['Verano 2026'], fabrica['Verano 2026'], 'FFFF9500');

// Hoja 3 compacta: curva en una sola columna "talle: prod/vend"
const ws = wb.addWorksheet('3. Curva Prod vs Vend', { properties: { tabColor: { argb: GOLD } } });
ws.columns = [{ width: 16 }, { width: 13 }, { width: 32 }, { width: 11 }, { width: 10 }, { width: 12 }, { width: 52 }];
ws.mergeCells('A1:G1'); ws.getCell('A1').value = 'Curva Producido vs Vendido por talle · histórico · todos los canales'; ws.getCell('A1').font = { bold: true, size: 14, color: { argb: DARK } };
['Categoría', 'Código', 'Descripción', 'Producido', 'Vendido', 'Sell-through', 'Curva por talle  (talle: producido / vendido)'].forEach((h, i) => { const c = ws.getCell(3, i + 1); c.value = h; c.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 9 }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GOLD } }; c.alignment = { wrapText: true, horizontal: i<3?'left':'center' }; });
let r = 4;
curvaRaw.forEach((line, idx) => {
  const p = line.split(' ~ ');
  const toks = p[6].trim().split(/\s+/); const cv = [];
  for (let i = 0; i + 2 < toks.length + 1 && toks[i] !== undefined; i += 3) cv.push(`${toks[i]}: ${toks[i+1]}/${toks[i+2]}`);
  const vals = [p[0], p[1], p[2], +p[3], +p[4], p[5] === '' ? null : +p[5] / 100, cv.join('   ')];
  vals.forEach((v, i) => { const c = ws.getCell(r, i + 1); c.value = v; c.font = { size: 9.5, bold: i===1 }; if (idx % 2) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: LIGHT } }; if (i === 5) c.numFmt = '0.0%'; else if (i === 3 || i === 4) c.numFmt = '#,##0'; if (i >= 3 && i <= 5) c.alignment = { horizontal: 'center' }; });
  r++;
});
ws.views = [{ state: 'frozen', ySplit: 3 }];

const out = path.join(DIR, 'Informe_upload.xlsx');
wb.xlsx.writeFile(out).then(() => console.log('OK', out, fs.statSync(out).size, 'bytes'));
