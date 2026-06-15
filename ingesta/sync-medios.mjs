// ============================================================================
// Ingesta de MEDIOS DE PAGO (cobros de caja) → Supabase (tabla cobranza_medio)
// Centro de Mando · Top White
//
// Fuente: API web interna del ERP Ninox Net, módulo Caja.
//   GET /Cajas/jsGetPaged?...&filtro={"caja":<id>,"desde":"DD/MM/YYYY","hasta":"DD/MM/YYYY"}
//   La respuesta trae `formaspago`: agregado por medio de pago (Ingresos, CantidadIngresos, ...).
//
// ALCANCE (definido con el negocio):
//   · SOLO las 4 cajas RETAIL principales (una por sucursal). Se excluyen Fábrica,
//     Campana, Outlet y las cajas RESERVA (señas).
//   · Se EXCLUYE el cheque (no se acepta en retail): Tipo 2 (CHEQUE) y 3 (CHEQUE PROPIO).
//   · El "mix" es por INGRESOS de caja por medio (cobros), no por venta neta del ERP.
//
// SECRETOS (gitignored o env): .erp_creds {"usuario","password"} · .supabase_token
//
// USO:
//   node ingesta/sync-medios.mjs --init                 # crea la tabla cobranza_medio
//   node ingesta/sync-medios.mjs --from 2026-04-01 --to 2026-06-13   # backfill de un rango
//   node ingesta/sync-medios.mjs [díasAtrás]            # default: últimos 4 días (para cron)
// ============================================================================
import { readFile } from "node:fs/promises";

const ERP = "https://topwhite.ninox.com.ar";
const SUPA_REF = "toimscvklistptntejqs";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const secret = async (file, env) => process.env[env]?.trim() ?? (await readFile(new URL(`../${file}`, import.meta.url), "utf8")).trim();

// Caja principal RETAIL por sucursal (app sucursal_id). Excluye Fábrica/Campana/Outlet/Reservas.
const RETAIL = [
  { sucursal_id: 1, caja: 18, suc: "Lomitas" },
  { sucursal_id: 2, caja: 13, suc: "Palermo Off" },
  { sucursal_id: 3, caja: 11, suc: "Armenia" },
  { sucursal_id: 4, caja: 10, suc: "Villa del Parque" },
];

// Medio de pago canónico por Tipo del ERP. 2 y 3 (cheques) NO se incluyen.
const MEDIO = { 1: "Efectivo", 5: "Tarjeta", 6: "Cuenta corriente", 9: "Depósito / Transferencia", 11: "Mercado Pago" };
const EXCLUIDOS = new Set([2, 3]); // CHEQUE, CHEQUE PROPIO
// Normaliza un nombre cuando el Tipo no está mapeado (fallback defensivo).
function canonical(tipo, nombre) {
  if (EXCLUIDOS.has(Number(tipo))) return null;
  if (MEDIO[tipo]) return MEDIO[tipo];
  const n = (nombre || "").toLowerCase();
  if (/cheque/.test(n)) return null;
  if (/transfer|dep[oó]sito|banc/.test(n)) return "Depósito / Transferencia";
  if (/mercado/.test(n)) return "Mercado Pago";
  if (/efectiv/.test(n)) return "Efectivo";
  if (/tarjeta|d[eé]bito|cr[eé]dito/.test(n)) return "Tarjeta";
  if (/cuenta corr/.test(n)) return "Cuenta corriente";
  return nombre || `Tipo ${tipo}`;
}

async function erpLogin() {
  const { usuario, password } = JSON.parse(await secret(".erp_creds", "ERP_CREDS"));
  const body = new URLSearchParams({ UserName: usuario, Password: password, RememberMe: "true" });
  const r = await fetch(`${ERP}/Account/Login`, { method: "POST", redirect: "manual", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
  const cookies = (r.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
  if (!cookies.includes("=")) throw new Error("Login ERP falló: no llegó cookie de sesión.");
  console.log("[erp] login OK");
  return cookies;
}

function dtParams(extra) {
  const p = new URLSearchParams();
  for (let i = 0; i < 8; i++) {
    p.set(`columns[${i}][data]`, String(i)); p.set(`columns[${i}][name]`, "");
    p.set(`columns[${i}][searchable]`, "true"); p.set(`columns[${i}][orderable]`, "true");
    p.set(`columns[${i}][search][value]`, ""); p.set(`columns[${i}][search][regex]`, "false");
  }
  p.set("order[0][column]", "2"); p.set("order[0][dir]", "asc");
  p.set("start", "0"); p.set("length", "100000"); p.set("search[value]", ""); p.set("search[regex]", "false");
  for (const [k, v] of Object.entries(extra)) p.set(k, v);
  return p.toString();
}

// Ingresos por medio (canónico) de UNA caja en UN día. Devuelve Map<medio,{ingresos,cantidad}>.
async function mediosDia(cookies, caja, ddmmyyyy, intento = 0) {
  const qs = dtParams({ filtro: JSON.stringify({ caja: String(caja), desde: ddmmyyyy, hasta: ddmmyyyy }), draw: String(Date.now() % 100000) });
  const r = await fetch(`${ERP}/Cajas/jsGetPaged?${qs}`, { headers: { "X-Requested-With": "XMLHttpRequest", Cookie: cookies } });
  if (r.status === 409 && intento < 12) { await sleep(400 + intento * 300); return mediosDia(cookies, caja, ddmmyyyy, intento + 1); }
  if (!r.ok) throw new Error(`/Cajas/jsGetPaged ${r.status} (caja ${caja} ${ddmmyyyy})`);
  const j = await r.json();
  const out = new Map();
  for (const f of j.formaspago || []) {
    const ing = Number(f.Ingresos) || 0;
    const cant = Number(f.CantidadIngresos) || 0;
    if (ing === 0 && cant === 0) continue;
    const medio = canonical(f.Tipo, f.Nombre);
    if (!medio) continue; // cheque u otro excluido
    const cur = out.get(medio) ?? { ingresos: 0, cantidad: 0 };
    cur.ingresos += ing; cur.cantidad += cant; out.set(medio, cur);
  }
  return out;
}

async function supaSQL(sql) {
  const token = await secret(".supabase_token", "SUPABASE_TOKEN");
  for (let i = 0; i < 3; i++) {
    const r = await fetch(`https://api.supabase.com/v1/projects/${SUPA_REF}/database/query`, {
      method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ query: sql }),
    });
    if (r.ok) return r.json();
    if (i === 2) throw new Error(`Supabase SQL ${r.status}: ${await r.text()}`);
    await sleep(1500);
  }
}

const DDL = `
create table if not exists cobranza_medio (
  fecha        date     not null,
  sucursal_id  smallint not null references sucursal(id),
  medio        text     not null,
  ingresos     numeric(14,2) not null default 0,
  cantidad     int      not null default 0,
  primary key (fecha, sucursal_id, medio)
);
grant select on cobranza_medio to anon, authenticated;`;

// ---- fechas --------------------------------------------------------------
const parse = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const yyyymmdd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const ddmmyyyy = (d) => `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
function rango(desde, hasta) { const out = []; for (let d = parse(desde); d <= parse(hasta); d.setDate(d.getDate() + 1)) out.push(new Date(d)); return out; }

async function main() {
  const argv = process.argv.slice(2);
  if (argv.includes("--init")) { await supaSQL(DDL); console.log("[db] tabla cobranza_medio lista."); }

  const iFrom = argv.indexOf("--from"), iTo = argv.indexOf("--to");
  let dias;
  if (iFrom >= 0 && iTo >= 0) {
    dias = rango(argv[iFrom + 1], argv[iTo + 1]);
  } else if (!argv.includes("--init") || argv.some((a) => /^\d+$/.test(a))) {
    const n = Number(argv.find((a) => /^\d+$/.test(a)) || 4);
    const hoy = new Date(); dias = []; for (let i = n - 1; i >= 0; i--) { const d = new Date(hoy); d.setDate(d.getDate() - i); dias.push(d); }
  } else {
    return; // solo --init
  }

  console.log(`[medios] ${yyyymmdd(dias[0])} .. ${yyyymmdd(dias[dias.length - 1])} · 4 cajas retail`);
  const cookies = await erpLogin();
  const filas = []; // {fecha, sucursal_id, medio, ingresos, cantidad}
  for (const s of RETAIL) {
    for (const d of dias) {
      const m = await mediosDia(cookies, s.caja, ddmmyyyy(d));
      for (const [medio, v] of m) filas.push({ fecha: yyyymmdd(d), sucursal_id: s.sucursal_id, medio, ingresos: v.ingresos, cantidad: v.cantidad });
      await sleep(350); // throttle del ERP
    }
    console.log(`  ${s.suc.padEnd(18)} ok`);
  }
  console.log(`[medios] ${filas.length} filas (fecha×sucursal×medio)`);
  if (!filas.length) { console.log("[medios] sin datos en el rango; nada que cargar."); return; }

  // Borro el rango+sucursales que voy a recargar (evita medios viejos que ya no aparecen) y upserteo.
  const minF = yyyymmdd(dias[0]), maxF = yyyymmdd(dias[dias.length - 1]);
  const vals = filas.map((r) => `('${r.fecha}',${r.sucursal_id},'${r.medio.replace(/'/g, "''")}',${r.ingresos.toFixed(2)},${r.cantidad})`).join(",");
  await supaSQL(`
    delete from cobranza_medio where fecha between '${minF}' and '${maxF}' and sucursal_id in (1,2,3,4);
    insert into cobranza_medio (fecha,sucursal_id,medio,ingresos,cantidad) values ${vals}
      on conflict (fecha,sucursal_id,medio) do update set ingresos=excluded.ingresos, cantidad=excluded.cantidad;`);
  console.log("[medios] ✅ Supabase actualizado.");
}

main().catch((e) => { console.error("ERROR:", e.message); process.exit(1); });
