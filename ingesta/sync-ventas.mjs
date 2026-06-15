// ============================================================================
// Auto-actualización de VENTAS + TRÁFICO → Supabase
// Centro de Mando · Top White
//
// Pensado para correr en un cron (GitHub Actions, Supabase, o cron local).
// Se loguea solo al ERP (UserName/Password) y trae las ventas NETAS de los
// últimos N días; y trae tráfico de Vemco (API key). Hace UPSERT idempotente.
//
// SECRETOS (en archivos gitignored o variables de entorno):
//   .erp_creds      -> JSON {"usuario":"...","password":"..."}   (o ERP_USER / ERP_PASS)
//   .vemco_key      -> API key de Vemco                          (o VEMCO_TOKEN)
//   .supabase_token -> Personal Access Token de Supabase         (o SUPABASE_TOKEN)
//
// USO:  node ingesta/sync-ventas.mjs [díasAtrás]     (default 4)
// ============================================================================

import { readFile } from "node:fs/promises";

const ERP = "https://topwhite.ninox.com.ar";
const SUPA_REF = "toimscvklistptntejqs";
const DIAS = Number(process.argv[2] || 4);
const MAP = { 8: 1, 7: 2, 5: 3, 4: 4 }; // ERP sucursal -> app sucursal_id
const VEMCO = { 35604: 1, 33839: 2, 35553: 3, 35525: 4 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function secret(file, env) {
  if (process.env[env]) return process.env[env].trim();
  return (await readFile(new URL(`../${file}`, import.meta.url), "utf8")).trim();
}

// ---- ERP: login (forms auth, sin antiforgery) ----------------------------
async function erpLogin() {
  const raw = await secret(".erp_creds", "ERP_CREDS");
  const { usuario, password } = JSON.parse(raw);
  const body = new URLSearchParams({ UserName: usuario, Password: password, RememberMe: "true" });
  const r = await fetch(`${ERP}/Account/Login`, {
    method: "POST", redirect: "manual",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const cookies = (r.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
  if (!cookies.includes("=")) throw new Error("Login ERP falló: no se recibió cookie de sesión.");
  console.log("[erp] login OK");
  return cookies;
}

// DataTables: param set completo que el endpoint exige (con los NOMBRES exactos de columna).
const VENTA_COLS = ["", "Fecha, FacturaId", "Fecha, Hora, FacturaId", "ComprobanteTipo", "Numero", "EntidadNombre", "Total", "Cantidad", "Estado", "appid", "", "", ""];
const VENTA_ORDER = [false, true, true, true, true, true, true, true, true, true, false, false, false];
function dtParams(extra) {
  const p = new URLSearchParams();
  for (let i = 0; i < 13; i++) {
    p.set(`columns[${i}][data]`, i < 12 ? String(i) : "");
    p.set(`columns[${i}][name]`, VENTA_COLS[i]);
    p.set(`columns[${i}][searchable]`, "true");
    p.set(`columns[${i}][orderable]`, String(VENTA_ORDER[i]));
    p.set(`columns[${i}][search][value]`, "");
    p.set(`columns[${i}][search][regex]`, "false");
  }
  p.set("order[0][column]", "1"); p.set("order[0][dir]", "asc"); p.set("order[0][name]", "");
  p.set("start", "0"); p.set("length", "100000");
  p.set("search[value]", ""); p.set("search[regex]", "false");
  for (const [k, v] of Object.entries(extra)) p.set(k, v);
  return p.toString();
}

// Venta NETA del ERP (campo `total`) por sucursal y día
async function erpVentasDia(cookies, erpSuc, fecha) {
  const filtro = JSON.stringify({ desde: fecha, hasta: fecha, sucursal: String(erpSuc) });
  const qs = dtParams({ filtro, draw: String(Date.now() % 100000) });
  const r = await fetch(`${ERP}/Venta/jsGetPagedVentas?${qs}`, {
    headers: { "X-Requested-With": "XMLHttpRequest", Cookie: cookies },
  });
  if (r.status === 409) { await sleep(500); return erpVentasDia(cookies, erpSuc, fecha); }
  if (!r.ok) throw new Error(`jsGetPagedVentas ${r.status}`);
  const j = await r.json();
  let tickets = 0;
  for (const row of j.data || []) if (!String(row[3] || "").trim().startsWith("NC")) tickets++;
  return { ventas: Math.round(j.total || 0), tickets, unidades: j.cantidad || 0 };
}

// ---- Vemco: tráfico diario ----------------------------------------------
async function vemcoVisitantes(desde, hasta) {
  const key = await secret(".vemco_key", "VEMCO_TOKEN");
  const tk = (await (await fetch("https://vemcount.app/api/v3/auth/login", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ api_key: key }),
  })).json()).access_token;
  const j = await (await fetch("https://vemcount.app/api/v3/report", {
    method: "POST", headers: { Authorization: `Bearer ${tk}`, "Content-Type": "application/json" },
    body: JSON.stringify({ source: "locations", data: Object.keys(VEMCO).map(Number), period: "date", period_step: "day", form_date_from: desde, form_date_to: hasta }),
  })).json();
  const out = [];
  const periodo = j.data[Object.keys(j.data)[0]];
  for (const [lid, loc] of Object.entries(periodo)) {
    for (const b of Object.values(loc.dates || {})) {
      const vis = Number(b.data.count_in) || 0;
      out.push({ sucursal_id: VEMCO[lid], fecha: b.data.dt.split(" ")[0], visitantes: vis, sin_dato: vis === 0 });
    }
  }
  return out;
}

// ---- Supabase upsert (vía Management API) --------------------------------
async function supaSQL(sql) {
  const token = await secret(".supabase_token", "SUPABASE_TOKEN");
  const r = await fetch(`https://api.supabase.com/v1/projects/${SUPA_REF}/database/query`, {
    method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: sql }),
  });
  if (!r.ok) throw new Error(`Supabase SQL ${r.status}: ${await r.text()}`);
  return r.json();
}

// ---- main ----------------------------------------------------------------
function fechas(n) {
  const out = []; const hoy = new Date();
  for (let i = n; i >= 1; i--) { const d = new Date(hoy); d.setDate(d.getDate() - i); out.push(d); }
  return out;
}
const ddmmyyyy = (d) => `${String(d.getDate()).padStart(2,"0")}/${String(d.getMonth()+1).padStart(2,"0")}/${d.getFullYear()}`;
const yyyymmdd = (d) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;

async function main() {
  const dias = fechas(DIAS);
  const desde = yyyymmdd(dias[0]), hasta = yyyymmdd(dias[dias.length - 1]);
  console.log(`[sync] últimos ${DIAS} días: ${desde} .. ${hasta}`);

  // 1) Ventas (ERP)
  const cookies = await erpLogin();
  const ventas = [];
  for (const erpSuc of Object.keys(MAP).map(Number)) {
    for (const d of dias) {
      const v = await erpVentasDia(cookies, erpSuc, ddmmyyyy(d));
      ventas.push({ sucursal_id: MAP[erpSuc], fecha: yyyymmdd(d), ...v });
      await sleep(200);
    }
  }
  console.log(`[erp] ${ventas.length} filas de venta`);

  // 2) Tráfico (Vemco)
  const trafico = await vemcoVisitantes(desde, hasta);
  console.log(`[vemco] ${trafico.length} filas de tráfico`);

  // 3) UPSERT a Supabase
  const vd = ventas.map((r) => `('${r.fecha}',${r.sucursal_id},${r.ventas},${r.unidades},${r.tickets},true)`).join(",");
  const td = trafico.map((r) => `('${r.fecha}',${r.sucursal_id},${r.visitantes},${String(r.sin_dato)},true)`).join(",");
  await supaSQL(`
    insert into venta_diaria (fecha,sucursal_id,monto_total,unidades,tickets,abierto) values ${vd}
      on conflict (fecha,sucursal_id) do update set monto_total=excluded.monto_total, unidades=excluded.unidades, tickets=excluded.tickets;
    insert into trafico_diario (fecha,sucursal_id,visitantes,sin_dato,abierto) values ${td}
      on conflict (fecha,sucursal_id) do update set visitantes=excluded.visitantes, sin_dato=excluded.sin_dato;
  `);
  console.log("[sync] ✅ Supabase actualizado.");
}

main().catch((e) => { console.error("ERROR:", e.message); process.exit(1); });
