// ============================================================================
// Cliente de CATÁLOGO Ninox — Integración de Terceros (API oficial)
// Centro de Mando · Top White
//
// Sigue la metodología oficial del repo banhaia/ninox-integration-starters.
// La API oficial (X-NX-TOKEN) expone el catálogo: artículos con categorías,
// etiquetas, precios, variantes y stock. (NO expone ventas → esas siguen
// saliendo de la extracción del ERP web.)
//
// USO:
//   node ingesta/ninox-catalogo.mjs            # corre con datos MOCK (sin token)
//   NINOX_TOKEN=xxx node ingesta/ninox-catalogo.mjs --real    # contra la API real
//   ... --write    # además, upsert a Supabase (categorías + stock por categoría)
//
// El token va en .ninox_token (gitignored) o en la variable NINOX_TOKEN.
// Límite oficial: 1 consulta de catálogo cada 10 min (sino 403).
// ============================================================================

import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";

const BASE_URL = process.env.NINOX_BASE_URL ?? "https://api.ninox.com.ar"; // prod
const MOCK_PATH = new URL("./ninox-getData.sample.json", import.meta.url);
const REAL = process.argv.includes("--real");
const WRITE = process.argv.includes("--write");

// ---- 1) Cliente HTTP (patrón oficial: header X-NX-TOKEN) -----------------
async function getToken() {
  if (process.env.NINOX_TOKEN) return process.env.NINOX_TOKEN.trim();
  const f = new URL("../.ninox_token", import.meta.url);
  try { return (await readFile(f, "utf8")).trim(); } catch { return ""; }
}

async function fetchCatalogo() {
  if (!REAL) {
    // modo mock (desarrollo offline, mientras no haya token)
    const raw = await readFile(MOCK_PATH, "utf8");
    console.log("[ninox] usando MOCK:", MOCK_PATH);
    return JSON.parse(raw);
  }
  const token = await getToken();
  if (!token) throw new Error("Falta el token. Ponelo en .ninox_token o NINOX_TOKEN.");
  const url = `${BASE_URL}/integraciones/Terceros/GetData`;
  console.log("[ninox] → GET", url);
  const r = await fetch(url, { headers: { "X-NX-TOKEN": token, "Content-Type": "application/json" } });
  console.log("[ninox] ←", r.status);
  if (r.status === 403) throw new Error("403: esperá 10 min entre consultas de catálogo.");
  if (!r.ok) throw new Error(`Ninox GetData falló: ${r.status} ${await r.text()}`);
  const j = await r.json();
  return Array.isArray(j) ? j : (Array.isArray(j?.data) ? j.data : []);
}

// ---- 2) Normalización (maneja las dos formas del sample oficial) ---------
const str = (...vs) => vs.find((v) => typeof v === "string" && v.trim())?.trim();
const num = (...vs) => { for (const v of vs) { const n = Number(v); if (Number.isFinite(n) && v !== null && v !== "") return n; } return undefined; };

function categoriasDe(item) {
  const arr = Array.isArray(item.categorias) ? item.categorias : (Array.isArray(item.categories) ? item.categories : []);
  return arr.map((c) => (typeof c === "string" ? c.trim() : str(c?.nombre, c?.name, c?.descripcion))).filter(Boolean);
}
function stockDe(item) {
  // stock por artículo; si hay variantes, suma de variantes
  const variantes = Array.isArray(item.variantes) ? item.variantes : (Array.isArray(item.variants) ? item.variants : []);
  if (variantes.length) return variantes.reduce((s, v) => s + (num(v.stock, v.stockDisponible, v.disponible) ?? 0), 0);
  return num(item.stock, item.stockDisponible, item.disponible, item.existencia) ?? 0;
}
function precioDe(item) {
  const arr = Array.isArray(item.precios) ? item.precios : (Array.isArray(item.prices) ? item.prices : null);
  if (arr && arr.length) return num(arr[0]?.monto, arr[0]?.amount, arr[0]?.precio) ?? null;
  return num(item.precio, item.price, item.precioVenta) ?? null;
}

function normalizar(raw) {
  return (Array.isArray(raw) ? raw : []).map((item) => ({
    codigo: str(item.codigo, item.code, item.sku, item.id) ?? null,
    descripcion: str(item.descripcion, item.description, item.nombre, item.name) ?? "",
    categorias: categoriasDe(item),
    precio: precioDe(item),
    stock: stockDe(item),
  })).filter((p) => p.codigo);
}

// ---- 3) Derivados que necesita el Centro de Mando ------------------------
function mapaCodigoCategoria(productos) {
  // código -> categoría principal (la primera). Limpio, oficial: sin el lío de multi-tags del scraping.
  const m = {};
  for (const p of productos) if (p.categorias.length) m[p.codigo] = p.categorias[0];
  return m;
}
function stockPorCategoria(productos) {
  const m = {};
  for (const p of productos) {
    const cat = p.categorias[0] ?? "(sin categoría)";
    m[cat] = (m[cat] ?? 0) + (p.stock ?? 0);
  }
  return m;
}

// ---- 4) (Listo para cuando llegue el token) sync a Supabase --------------
async function syncSupabase(productos) {
  // Placeholder preparado: upsert de categorías + stock_categoria vía Management API.
  // Se activa con --write y requiere token Ninox real + acceso a Supabase.
  console.log("[supabase] (pendiente) se cargarían", productos.length, "artículos →",
    "tablas categoria + stock_categoria. Activar cuando haya token real.");
}

// ---- main ----------------------------------------------------------------
async function main() {
  const raw = await fetchCatalogo();
  const productos = normalizar(raw);
  const cod2cat = mapaCodigoCategoria(productos);
  const stockCat = stockPorCategoria(productos);

  console.log("\n=== RESUMEN CATÁLOGO ===");
  console.log("artículos normalizados:", productos.length);
  console.log("códigos con categoría :", Object.keys(cod2cat).length);
  console.log("categorías detectadas :", Object.keys(stockCat).length);
  console.log("\nmuestra de artículos:");
  for (const p of productos.slice(0, 5)) {
    console.log(`  ${p.codigo} · ${p.descripcion} · cat=[${p.categorias.join(", ")}] · $${p.precio ?? "-"} · stock=${p.stock}`);
  }
  console.log("\nstock por categoría:");
  for (const [c, s] of Object.entries(stockCat)) console.log(`  ${c}: ${s}`);

  if (WRITE) await syncSupabase(productos);
  console.log(`\nOK (${REAL ? "API REAL" : "MOCK"}). Token: ${REAL ? "usado" : "no requerido en mock"}.`);
}

main().catch((e) => { console.error("ERROR:", e.message); process.exit(1); });
