// Ingesta INTRADÍA: trae ventas (ERP) + tráfico (Vemco) de HOY (parcial, día en curso)
// y hace UPSERT a Supabase. Útil para ver el día en vivo. Reusa la misma lógica que sync-ventas.
// USO: node ingesta/sync-hoy.mjs            (hoy)
//      node ingesta/sync-hoy.mjs 2026-06-11 (una fecha puntual YYYY-MM-DD)
import { readFile } from "node:fs/promises";

const ERP = "https://topwhite.ninox.com.ar";
const SUPA_REF = "toimscvklistptntejqs";
const MAP = { 8: 1, 7: 2, 5: 3, 4: 4 };
const VEMCO = { 35604: 1, 33839: 2, 35553: 3, 35525: 4 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const arg = process.argv[2];
const hoy = arg ? new Date(arg + "T12:00:00") : new Date();
const yyyymmdd = `${hoy.getFullYear()}-${String(hoy.getMonth()+1).padStart(2,"0")}-${String(hoy.getDate()).padStart(2,"0")}`;
const ddmmyyyy = `${String(hoy.getDate()).padStart(2,"0")}/${String(hoy.getMonth()+1).padStart(2,"0")}/${hoy.getFullYear()}`;

async function secret(file, env) {
  if (process.env[env]) return process.env[env].trim();
  return (await readFile(new URL(`../${file}`, import.meta.url), "utf8")).trim();
}
async function erpLogin() {
  const { usuario, password } = JSON.parse(await secret(".erp_creds", "ERP_CREDS"));
  const body = new URLSearchParams({ UserName: usuario, Password: password, RememberMe: "true" });
  const r = await fetch(`${ERP}/Account/Login`, { method: "POST", redirect: "manual", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
  const cookies = (r.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
  if (!cookies.includes("=")) throw new Error("Login ERP falló");
  return cookies;
}
const VENTA_COLS = ["", "Fecha, FacturaId", "Fecha, Hora, FacturaId", "ComprobanteTipo", "Numero", "EntidadNombre", "Total", "Cantidad", "Estado", "appid", "", "", ""];
const VENTA_ORDER = [false, true, true, true, true, true, true, true, true, true, false, false, false];
function dtParams(extra) {
  const p = new URLSearchParams();
  for (let i = 0; i < 13; i++) {
    p.set(`columns[${i}][data]`, i < 12 ? String(i) : "");
    p.set(`columns[${i}][name]`, VENTA_COLS[i]);
    p.set(`columns[${i}][searchable]`, "true");
    p.set(`columns[${i}][orderable]`, String(VENTA_ORDER[i]));
    p.set(`columns[${i}][search][value]`, ""); p.set(`columns[${i}][search][regex]`, "false");
  }
  p.set("order[0][column]", "1"); p.set("order[0][dir]", "asc"); p.set("order[0][name]", "");
  p.set("start", "0"); p.set("length", "100000"); p.set("search[value]", ""); p.set("search[regex]", "false");
  for (const [k, v] of Object.entries(extra)) p.set(k, v);
  return p.toString();
}
async function erpVentasDia(cookies, erpSuc, fecha) {
  const filtro = JSON.stringify({ desde: fecha, hasta: fecha, sucursal: String(erpSuc) });
  const qs = dtParams({ filtro, draw: String(Date.now() % 100000) });
  const r = await fetch(`${ERP}/Venta/jsGetPagedVentas?${qs}`, { headers: { "X-Requested-With": "XMLHttpRequest", Cookie: cookies } });
  if (r.status === 409) { await sleep(500); return erpVentasDia(cookies, erpSuc, fecha); }
  if (!r.ok) throw new Error(`jsGetPagedVentas ${r.status}`);
  const j = await r.json();
  let tickets = 0;
  for (const row of j.data || []) if (!String(row[3] || "").trim().startsWith("NC")) tickets++;
  return { ventas: Math.round(j.total || 0), tickets, unidades: j.cantidad || 0 };
}
async function vemcoVisitantes(fecha) {
  const key = await secret(".vemco_key", "VEMCO_TOKEN");
  const tk = (await (await fetch("https://vemcount.app/api/v3/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ api_key: key }) })).json()).access_token;
  const j = await (await fetch("https://vemcount.app/api/v3/report", { method: "POST", headers: { Authorization: `Bearer ${tk}`, "Content-Type": "application/json" }, body: JSON.stringify({ source: "locations", data: Object.keys(VEMCO).map(Number), period: "date", period_step: "day", form_date_from: fecha, form_date_to: fecha }) })).json();
  const out = {};
  const periodo = j.data[Object.keys(j.data)[0]];
  for (const [lid, loc] of Object.entries(periodo)) for (const b of Object.values(loc.dates || {})) { const vis = Number(b.data.count_in) || 0; out[VEMCO[lid]] = vis; }
  return out;
}
async function supaSQL(sql) {
  const token = await secret(".supabase_token", "SUPABASE_TOKEN");
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(`https://api.supabase.com/v1/projects/${SUPA_REF}/database/query`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ query: sql }) });
      if (!r.ok) throw new Error(`Supabase ${r.status}: ${await r.text()}`);
      return r.json();
    } catch (e) { if (i === 2) throw e; await sleep(1500); }
  }
}

const NOM = { 1: "Lomitas", 2: "Palermo Off", 3: "Armenia", 4: "Villa del Parque" };
const cookies = await erpLogin();
console.log(`[hoy] día ${ddmmyyyy} (parcial, en curso)`);
const ventas = [];
for (const erpSuc of Object.keys(MAP).map(Number)) { ventas.push({ sucursal_id: MAP[erpSuc], ...(await erpVentasDia(cookies, erpSuc, ddmmyyyy)) }); await sleep(200); }
let vis = {}; try { vis = await vemcoVisitantes(yyyymmdd); } catch (e) { console.log("[vemco] aviso:", e.message); }

const vd = ventas.map((r) => `('${yyyymmdd}',${r.sucursal_id},${r.ventas},${r.unidades},${r.tickets},true)`).join(",");
const td = ventas.map((r) => { const v = vis[r.sucursal_id] ?? 0; return `('${yyyymmdd}',${r.sucursal_id},${v},${v === 0},true)`; }).join(",");
await supaSQL(`
  insert into venta_diaria (fecha,sucursal_id,monto_total,unidades,tickets,abierto) values ${vd}
    on conflict (fecha,sucursal_id) do update set monto_total=excluded.monto_total, unidades=excluded.unidades, tickets=excluded.tickets;
  insert into trafico_diario (fecha,sucursal_id,visitantes,sin_dato,abierto) values ${td}
    on conflict (fecha,sucursal_id) do update set visitantes=excluded.visitantes, sin_dato=excluded.sin_dato;`);

let tot = 0;
for (const r of ventas) { tot += r.ventas; console.log(`  ${NOM[r.sucursal_id].padEnd(18)} $${r.ventas.toLocaleString("es-AR").padStart(12)}  ${String(r.tickets).padStart(2)} tk  ${String(vis[r.sucursal_id] ?? 0).padStart(3)} vis`); }
console.log(`  TOTAL parcial: $${tot.toLocaleString("es-AR")}`);
console.log("[hoy] ✅ Supabase actualizado (día en curso).");
