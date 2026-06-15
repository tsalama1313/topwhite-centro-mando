// Capa de datos — Centro de Mando
// Trabaja sobre un dataset DIARIO (daily.json: abril–junio, real, ERP + Vemco)
// y permite calcular métricas sobre CUALQUIER rango de fechas.

import categoriasRaw from "./categorias.json";
import { supabase } from "./supabase";
import type { Sucursal, Metrica, Semaforo, FilaMedio } from "./types";

export interface Dia {
  fecha: string; // YYYY-MM-DD
  sucursal_id: number;
  visitantes: number;
  sin_dato: boolean;
  ventas: number;
  tickets: number;
  unidades: number;
}

// Estado en memoria, poblado por cargarDatos() desde Supabase al iniciar la app.
let _dias: Dia[] = [];
let _sucs: Sucursal[] = [];
interface HoraRow { fecha: string; sucursal_id: number; hora: number; monto: number; tickets: number; }
let _hora: HoraRow[] = [];
interface VendRow { sucursal_id: number; vendedor: string; ventas: number; cantidad: number; nc: number; }
let _vend: VendRow[] = [];
interface DevRow { sucursal_id: number; codigo: string; descripcion: string; devueltos: number; vendidos: number; }
let _dev: DevRow[] = [];
interface MetaRow { sucursal_id: number; anio: number; mes: number; objetivo: number; }
let _metas: MetaRow[] = [];
interface MedioRow { fecha: string; sucursal_id: number; medio: string; ingresos: number; cantidad: number; }
let _medios: MedioRow[] = [];

// HOY = fecha REAL del día (no el último día con datos). Los presets se calculan sobre esto.
function hoyLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export let HOY = hoyLocal();
export let RANGO_DATOS = { desde: "", hasta: "" }; // rango con datos cargados (puede no llegar a HOY)

// Carga inicial desde Supabase (vista v_dia_app + tabla sucursal retail).
export async function cargarDatos(): Promise<void> {
  const [dRes, sRes, hRes, vRes, devRes, mRes, medRes] = await Promise.all([
    supabase.from("v_dia_app").select("fecha,sucursal_id,ventas,tickets,unidades,visitantes,sin_dato"),
    supabase.from("sucursal").select("id,nombre,m2").eq("canal", "fisica").order("id"),
    supabase.from("venta_hora").select("fecha,sucursal_id,hora,monto,tickets"),
    supabase.from("venta_vendedor").select("sucursal_id,vendedor,ventas,cantidad,nc"),
    supabase.from("devolucion_articulo").select("sucursal_id,codigo,descripcion,devueltos,vendidos"),
    supabase.from("meta").select("sucursal_id,anio,mes,objetivo"),
    supabase.from("cobranza_medio").select("fecha,sucursal_id,medio,ingresos,cantidad"),
  ]);
  if (dRes.error) throw dRes.error;
  if (sRes.error) throw sRes.error;
  _medios = (medRes.data ?? []).map((r) => ({ fecha: r.fecha, sucursal_id: r.sucursal_id, medio: r.medio, ingresos: Number(r.ingresos) || 0, cantidad: r.cantidad || 0 }));
  _metas = (mRes.data ?? []).map((r) => ({ sucursal_id: r.sucursal_id, anio: r.anio, mes: r.mes, objetivo: Number(r.objetivo) || 0 }));
  _hora = (hRes.data ?? []).map((r) => ({ fecha: r.fecha, sucursal_id: r.sucursal_id, hora: r.hora, monto: Number(r.monto) || 0, tickets: r.tickets || 0 }));
  _vend = (vRes.data ?? []).map((r) => ({ sucursal_id: r.sucursal_id, vendedor: r.vendedor, ventas: Number(r.ventas) || 0, cantidad: r.cantidad || 0, nc: Number(r.nc) || 0 }));
  _dev = (devRes.data ?? []).map((r) => ({ sucursal_id: r.sucursal_id, codigo: r.codigo, descripcion: r.descripcion, devueltos: r.devueltos || 0, vendidos: r.vendidos || 0 }));
  _dias = (dRes.data ?? []).map((r) => ({
    fecha: r.fecha, sucursal_id: r.sucursal_id,
    ventas: Number(r.ventas) || 0, tickets: r.tickets || 0, unidades: r.unidades || 0,
    visitantes: r.visitantes || 0, sin_dato: !!r.sin_dato,
  }));
  _sucs = (sRes.data ?? []).map((s) => ({ id: s.id, nombre: s.nombre, m2: Number(s.m2) || 0 }));
  const fechas = _dias.map((d) => d.fecha).sort();
  if (fechas.length) RANGO_DATOS = { desde: fechas[0], hasta: fechas[fechas.length - 1] };
  HOY = hoyLocal(); // fecha real, independiente de hasta dónde lleguen los datos
}

// ¿Hasta qué día hay datos cargados? (para avisar si un período no tiene datos aún)
export function datosHasta(): string { return RANGO_DATOS.hasta; }

export function sucursales(): Sucursal[] { return _sucs; }

// ---- Utilidades de fecha (local, sin líos de timezone) ------------------
const parse = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const fmt = (dt: Date) =>
  `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
const addDays = (s: string, n: number) => { const d = parse(s); d.setDate(d.getDate() + n); return fmt(d); };
const diffDias = (a: string, b: string) => Math.round((parse(b).getTime() - parse(a).getTime()) / 86400000) + 1;

export interface Rango { desde: string; hasta: string; label: string }
export type PresetId = "hoy" | "ayer" | "semana_pasada" | "mes_actual" | "ultimo_mes" | "personalizado";

export const PRESETS: { id: PresetId; label: string }[] = [
  { id: "hoy", label: "Hoy" },
  { id: "ayer", label: "Ayer" },
  { id: "semana_pasada", label: "Semana pasada" },
  { id: "mes_actual", label: "Mes actual" },
  { id: "ultimo_mes", label: "Último mes" },
  { id: "personalizado", label: "Personalizado" },
];

// Resuelve un preset a un rango concreto, relativo a HOY (último día con datos).
export function resolverRango(id: PresetId, custom?: { desde: string; hasta: string }): Rango {
  const hoy = HOY;
  const d = parse(hoy);
  const lunesEstaSemana = addDays(hoy, -(((d.getDay() + 6) % 7))); // lunes de esta semana
  switch (id) {
    case "hoy": return { desde: hoy, hasta: hoy, label: "Hoy" };
    case "ayer": { const a = addDays(hoy, -1); return { desde: a, hasta: a, label: "Ayer" }; }
    case "semana_pasada": {
      const lunPasado = addDays(lunesEstaSemana, -7);
      return { desde: lunPasado, hasta: addDays(lunPasado, 6), label: "Semana pasada" };
    }
    case "mes_actual": return { desde: `${hoy.slice(0, 7)}-01`, hasta: hoy, label: "Mes actual" };
    case "ultimo_mes": {
      const primeroEsteMes = parse(`${hoy.slice(0, 7)}-01`);
      const finMesAnt = new Date(primeroEsteMes.getFullYear(), primeroEsteMes.getMonth(), 0);
      const iniMesAnt = new Date(finMesAnt.getFullYear(), finMesAnt.getMonth(), 1);
      return { desde: fmt(iniMesAnt), hasta: fmt(finMesAnt), label: "Último mes" };
    }
    case "personalizado": {
      const r = custom ?? { desde: hoy, hasta: hoy };
      return { ...r, label: "Personalizado" };
    }
  }
}

// Período de comparación, intuitivo según el preset elegido.
export function rangoComparacion(r: Rango, preset: PresetId): Rango {
  // Presets de mes: comparar contra el mismo tramo del mes anterior.
  if (preset === "mes_actual") {
    const d1 = parse(r.desde), d2 = parse(r.hasta);
    const desde = fmt(new Date(d1.getFullYear(), d1.getMonth() - 1, d1.getDate()));
    const hasta = fmt(new Date(d2.getFullYear(), d2.getMonth() - 1, d2.getDate()));
    return { desde, hasta, label: "mismo período del mes anterior" };
  }
  if (preset === "ultimo_mes") {
    const ini = parse(r.desde);
    const finPrev = new Date(ini.getFullYear(), ini.getMonth(), 0);
    const iniPrev = new Date(finPrev.getFullYear(), finPrev.getMonth(), 1);
    return { desde: fmt(iniPrev), hasta: fmt(finPrev), label: "el mes anterior" };
  }
  // Resto: ventana inmediatamente anterior de igual duración.
  const dur = diffDias(r.desde, r.hasta);
  const hasta = addDays(r.desde, -1);
  const desde = addDays(hasta, -(dur - 1));
  const label =
    preset === "hoy" ? "ayer" :
    preset === "ayer" ? "el día anterior" :
    preset === "semana_pasada" ? "la semana previa" :
    "el período anterior de igual duración";
  return { desde, hasta, label };
}

// ---- Filtrado y métricas ------------------------------------------------
function diasEn(r: { desde: string; hasta: string }, sucursalId?: number): Dia[] {
  return _dias.filter(
    (x) => x.fecha >= r.desde && x.fecha <= r.hasta && (sucursalId == null || x.sucursal_id === sucursalId),
  );
}

function m2Total(sucursalId?: number): number {
  const sucs = sucursalId ? _sucs.filter((s) => s.id === sucursalId) : _sucs;
  return sucs.reduce((s, x) => s + (x.m2 || 0), 0);
}

export interface Agregado {
  ventas: number; tickets: number; visitantes: number; unidades: number;
  conversion: number; ticket_prom: number; upt: number; ventas_m2: number;
}
export function agregado(r: { desde: string; hasta: string }, sucursalId?: number): Agregado {
  const fs = diasEn(r, sucursalId);
  const ventas = fs.reduce((s, f) => s + f.ventas, 0);
  const tickets = fs.reduce((s, f) => s + f.tickets, 0);
  const unidades = fs.reduce((s, f) => s + f.unidades, 0);
  // visitantes y conversión EXCLUYEN días "sin dato" del contador
  const validos = fs.filter((f) => !f.sin_dato);
  const visitantes = validos.reduce((s, f) => s + f.visitantes, 0);
  const ticketsValidos = validos.reduce((s, f) => s + f.tickets, 0);
  const m2 = m2Total(sucursalId) || 1;
  return {
    ventas, tickets, visitantes, unidades,
    conversion: visitantes ? ticketsValidos / visitantes : 0,
    ticket_prom: tickets ? ventas / tickets : 0,
    upt: tickets ? unidades / tickets : 0,
    ventas_m2: ventas / m2,
  };
}

const semaforo = (v: number): Semaforo => (v >= 2 ? "verde" : v <= -2 ? "rojo" : "amarillo");
const variacion = (a: number, b: number) => (b ? ((a - b) / b) * 100 : 0);

// ---- Módulo 1: Resumen ejecutivo ---------------------------------------
export function resumen(r: Rango, preset: PresetId, sucursalId?: number): { metricas: Metrica[]; comparacion: Rango } {
  const comp = rangoComparacion(r, preset);
  const a = agregado(r, sucursalId);
  const b = agregado(comp, sucursalId);
  const nA = diffDias(r.desde, r.hasta);
  const nB = diffDias(comp.desde, comp.hasta);
  const precioA = a.unidades ? a.ventas / a.unidades : 0;
  const precioB = b.unidades ? b.ventas / b.unidades : 0;
  const mk = (clave: string, etiqueta: string, va: number, vb: number, formato: Metrica["formato"]): Metrica => {
    const v = variacion(va, vb);
    return { clave, etiqueta, valor: va, anterior: vb, variacion_pct: v, semaforo: semaforo(v), formato };
  };
  return {
    comparacion: comp,
    metricas: [
      mk("ventas", "Ventas totales", a.ventas, b.ventas, "moneda"),
      mk("venta_dia", "Venta diaria prom.", a.ventas / nA, b.ventas / nB, "moneda"),
      mk("tickets", "Tickets", a.tickets, b.tickets, "numero"),
      mk("unidades", "Unidades vendidas", a.unidades, b.unidades, "numero"),
      mk("visitantes", "Visitantes", a.visitantes, b.visitantes, "numero"),
      mk("conversion", "Conversión", a.conversion, b.conversion, "porcentaje"),
      mk("ticket", "Ticket promedio", a.ticket_prom, b.ticket_prom, "moneda"),
      mk("precio", "Precio prom. unidad", precioA, precioB, "moneda"),
      mk("upt", "Unidades x ticket", a.upt, b.upt, "decimal"),
      mk("ventas_m2", "Ventas por m²", a.ventas_m2, b.ventas_m2, "moneda"),
    ],
  };
}

// Comparación por sucursal (para gráficos del resumen)
export function porSucursal(r: Rango, preset: PresetId) {
  const comp = rangoComparacion(r, preset);
  return _sucs.map((s) => ({
    nombre: s.nombre.replace(" Street", "").replace(" Off", "").replace("Villa del Parque", "V. Parque"),
    actual: agregado(r, s.id).ventas,
    anterior: agregado(comp, s.id).ventas,
    ventas_m2: agregado(r, s.id).ventas_m2,
  }));
}

// Destacados del período (mejor día, mejor sucursal, mejor día de semana, día flojo)
const DIAS_SEMANA = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
export interface Destacados {
  mejorDia: { fecha: string; ventas: number } | null;
  peorDia: { fecha: string; ventas: number } | null;
  mejorSucursal: { nombre: string; ventas: number } | null;
  mejorDiaSemana: { nombre: string; promedio: number } | null;
}
export function destacados(r: Rango, sucursalId?: number): Destacados {
  const fs = diasEn(r, sucursalId);
  // ventas por fecha
  const porFecha = new Map<string, number>();
  for (const d of fs) porFecha.set(d.fecha, (porFecha.get(d.fecha) ?? 0) + d.ventas);
  const fechasOrd = [...porFecha.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const mejorDia = fechasOrd.length ? { fecha: fechasOrd[0][0], ventas: fechasOrd[0][1] } : null;
  const peorDia = fechasOrd.length ? { fecha: fechasOrd[fechasOrd.length - 1][0], ventas: fechasOrd[fechasOrd.length - 1][1] } : null;

  // mejor sucursal (solo cuando se ven todas)
  let mejorSucursal: Destacados["mejorSucursal"] = null;
  if (sucursalId == null) {
    const arr = _sucs.map((s) => ({ nombre: s.nombre, ventas: agregado(r, s.id).ventas })).sort((a, b) => b.ventas - a.ventas);
    if (arr.length && arr[0].ventas > 0) mejorSucursal = arr[0];
  }

  // mejor día de la semana (promedio por día de semana)
  const wd = new Map<number, { sum: number; n: number }>();
  for (const [fecha, v] of porFecha) {
    const dow = (parse(fecha).getDay() + 6) % 7; // 0 = lunes
    const cur = wd.get(dow) ?? { sum: 0, n: 0 };
    cur.sum += v; cur.n += 1; wd.set(dow, cur);
  }
  const wdArr = [...wd.entries()].map(([dow, v]) => ({ dow, prom: v.sum / v.n })).sort((a, b) => b.prom - a.prom);
  const mejorDiaSemana = wdArr.length ? { nombre: DIAS_SEMANA[wdArr[0].dow], promedio: wdArr[0].prom } : null;

  return { mejorDia, peorDia, mejorSucursal, mejorDiaSemana };
}

// Performance por sucursal: agregado de cada sucursal en el rango, rankeado.
export interface PerfSucursal extends Agregado {
  id: number; nombre: string; m2: number; participacion: number;
}
export function performanceSucursales(r: Rango): PerfSucursal[] {
  const filas = _sucs.map((s) => {
    const a = agregado(r, s.id);
    return { id: s.id, nombre: s.nombre, m2: s.m2, participacion: 0, ...a };
  });
  const totalVentas = filas.reduce((s, f) => s + f.ventas, 0) || 1;
  for (const f of filas) f.participacion = (f.ventas / totalVentas) * 100;
  return filas.sort((x, y) => y.ventas - x.ventas);
}

// ---- Tabla de venta por sucursal (una fila por sucursal + total) --------
export interface FilaSucursal { id: number; nombre: string; ventas: number; tickets: number; ticket_prom: number; participacion: number; }
export function tablaVentaSucursal(r: Rango): { filas: FilaSucursal[]; total: { ventas: number; tickets: number; ticket_prom: number } } {
  const filas = _sucs.map((s) => {
    const a = agregado(r, s.id);
    return { id: s.id, nombre: s.nombre, ventas: a.ventas, tickets: a.tickets, ticket_prom: a.ticket_prom, participacion: 0 };
  });
  const totVentas = filas.reduce((s, f) => s + f.ventas, 0);
  const totTickets = filas.reduce((s, f) => s + f.tickets, 0);
  for (const f of filas) f.participacion = totVentas ? (f.ventas / totVentas) * 100 : 0;
  filas.sort((a, b) => b.ventas - a.ventas);
  return { filas, total: { ventas: totVentas, tickets: totTickets, ticket_prom: totTickets ? totVentas / totTickets : 0 } };
}

// ---- Acumulado mensual vs objetivo (+ año anterior; vacío hasta cargar 2025) --
export interface FilaMes {
  id: number; nombre: string;
  acumulado: number; objetivo: number | null; cumplimiento: number | null;
  proyeccion: number; anioAnterior: number | null; varYoY: number | null;
}
const MESES_ES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export function acumuladoMensual(): { mesLabel: string; anio: number; mes: number; diaActual: number; diasDelMes: number; filas: FilaMes[]; total: FilaMes } {
  const anio = Number(HOY.slice(0, 4));
  const mes = Number(HOY.slice(5, 7));
  const inicio = `${HOY.slice(0, 7)}-01`;
  const diaActual = Number(HOY.slice(8, 10));
  const diasDelMes = new Date(anio, mes, 0).getDate();
  const objDe = (sid: number) => { const m = _metas.find((x) => x.sucursal_id === sid && x.anio === anio && x.mes === mes); return m ? m.objetivo : null; };

  const filas: FilaMes[] = _sucs.map((s) => {
    const acumulado = agregado({ desde: inicio, hasta: HOY }, s.id).ventas;
    const objetivo = objDe(s.id);
    const proyeccion = diaActual ? (acumulado / diaActual) * diasDelMes : 0;
    return { id: s.id, nombre: s.nombre, acumulado, objetivo, cumplimiento: objetivo ? acumulado / objetivo : null, proyeccion, anioAnterior: null, varYoY: null };
  }).sort((a, b) => b.acumulado - a.acumulado);

  const accT = filas.reduce((s, f) => s + f.acumulado, 0);
  const objT = filas.reduce((s, f) => s + (f.objetivo ?? 0), 0);
  const proyT = filas.reduce((s, f) => s + f.proyeccion, 0);
  const hayObj = filas.some((f) => f.objetivo != null);
  const total: FilaMes = { id: 0, nombre: "TOTAL", acumulado: accT, objetivo: hayObj ? objT : null, cumplimiento: hayObj && objT ? accT / objT : null, proyeccion: proyT, anioAnterior: null, varYoY: null };
  return { mesLabel: `${MESES_ES[mes - 1]} ${anio}`, anio, mes, diaActual, diasDelMes, filas, total };
}

// Ranking de vendedores (snapshot del período abril–junio; no depende del filtro de fecha).
export interface VendRank { vendedor: string; ventas: number; cantidad: number; participacion: number; ticketProm: number }
export function rankingVendedores(sucursalId?: number): VendRank[] {
  const fs = sucursalId ? _vend.filter((v) => v.sucursal_id === sucursalId) : _vend;
  const m = new Map<string, { ventas: number; cantidad: number }>();
  for (const v of fs) {
    const cur = m.get(v.vendedor) ?? { ventas: 0, cantidad: 0 };
    cur.ventas += v.ventas; cur.cantidad += v.cantidad; m.set(v.vendedor, cur);
  }
  const total = [...m.values()].reduce((s, x) => s + x.ventas, 0) || 1;
  return [...m.entries()]
    .map(([vendedor, x]) => ({ vendedor, ventas: x.ventas, cantidad: x.cantidad, participacion: (x.ventas / total) * 100, ticketProm: x.cantidad ? x.ventas / x.cantidad : 0 }))
    .filter((v) => v.ventas > 0)
    .sort((a, b) => b.ventas - a.ventas);
}

// Artículos más devueltos (snapshot abril–junio; NC por artículo del reporte de ERP).
export interface DevRank { codigo: string; descripcion: string; devueltos: number; vendidos: number; tasa: number }
export function articulosDevueltos(sucursalId?: number): DevRank[] {
  const fs = sucursalId ? _dev.filter((d) => d.sucursal_id === sucursalId) : _dev;
  const m = new Map<string, { descripcion: string; devueltos: number; vendidos: number }>();
  for (const d of fs) {
    const cur = m.get(d.codigo) ?? { descripcion: d.descripcion, devueltos: 0, vendidos: 0 };
    cur.devueltos += d.devueltos; cur.vendidos += d.vendidos; m.set(d.codigo, cur);
  }
  return [...m.entries()]
    .map(([codigo, x]) => ({ codigo, descripcion: x.descripcion, devueltos: x.devueltos, vendidos: x.vendidos, tasa: x.vendidos ? (x.devueltos / x.vendidos) * 100 : 0 }))
    .sort((a, b) => b.devueltos - a.devueltos);
}

// Mapa de calor día de la semana × hora (ventas) — para detectar franjas fuertes/débiles.
const DIAS_SEM = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
export function heatmapHoras(r: Rango, sucursalId?: number) {
  const fs = _hora.filter((x) => x.fecha >= r.desde && x.fecha <= r.hasta && (sucursalId == null || x.sucursal_id === sucursalId));
  const horasSet = new Set<number>();
  const grid: Record<string, Record<number, number>> = {};
  for (const d of DIAS_SEM) grid[d] = {};
  let max = 0;
  for (const x of fs) {
    horasSet.add(x.hora);
    const dia = DIAS_SEM[(parse(x.fecha).getDay() + 6) % 7];
    const v = (grid[dia][x.hora] ?? 0) + x.monto;
    grid[dia][x.hora] = v;
    if (v > max) max = v;
  }
  const horas = [...horasSet].sort((a, b) => a - b);
  const totalDia = DIAS_SEM.map((d) => ({ dia: d, total: Object.values(grid[d]).reduce((s, v) => s + v, 0) }));
  return { dias: DIAS_SEM, horas, grid, max, totalDia };
}

// Serie diaria de ventas dentro del rango (para línea)
export function ventasPorDia(r: Rango, sucursalId?: number) {
  const out: { fecha: string; ventas: number; visitantes: number }[] = [];
  for (let f = r.desde; f <= r.hasta; f = addDays(f, 1)) {
    const fs = diasEn({ desde: f, hasta: f }, sucursalId);
    out.push({
      fecha: f,
      ventas: fs.reduce((s, x) => s + x.ventas, 0),
      visitantes: fs.filter((x) => !x.sin_dato).reduce((s, x) => s + x.visitantes, 0),
    });
  }
  return out;
}

// ---- Módulo 3: Tráfico & conversión ------------------------------------
export function trafico(r: Rango, sucursalId?: number) {
  const sucs = sucursalId ? _sucs.filter((s) => s.id === sucursalId) : _sucs;
  const porSuc = sucs.map((s) => {
    const a = agregado(r, s.id);
    const diasSinDato = diasEn(r, s.id).filter((d) => d.sin_dato).length;
    return {
      sucursal: s.nombre, visitantes: a.visitantes, tickets: a.tickets,
      conversion: a.conversion, ventas: a.ventas, ventas_m2: a.ventas_m2, dias_sin_dato: diasSinDato,
    };
  });
  const tot = agregado(r, sucursalId);
  const diasSinDato = diasEn(r, sucursalId).filter((d) => d.sin_dato).length;
  return { porSuc, total: tot, diasSinDato, serie: ventasPorDia(r, sucursalId) };
}

// Serie diaria de conversión por sucursal (para el heatmap cuando el rango es chico)
export function heatmapConversion(r: Rango, sucursalId?: number) {
  const dias: string[] = [];
  for (let f = r.desde; f <= r.hasta; f = addDays(f, 1)) dias.push(f);
  const sucs = sucursalId ? _sucs.filter((s) => s.id === sucursalId) : _sucs;
  const grilla = sucs.map((s) => {
    const celdas: Record<string, { conversion: number | null; sin_dato: boolean; visitantes: number; tickets: number }> = {};
    for (const f of dias) {
      const dd = _dias.find((x) => x.fecha === f && x.sucursal_id === s.id);
      if (!dd) continue;
      celdas[f] = {
        conversion: dd.sin_dato || dd.visitantes === 0 ? null : dd.tickets / dd.visitantes,
        sin_dato: dd.sin_dato, visitantes: dd.visitantes, tickets: dd.tickets,
      };
    }
    return { sucursal: s.nombre, celdas };
  });
  return { dias, grilla };
}

// ---- Módulo 2: categorías (snapshot semana 01–07 jun, todos los canales) -
const catData = categoriasRaw as {
  alcance: string; periodo: { desde: string; hasta: string };
  categorias: { categoria: string; ventas: number; unidades: number; precio_prom: number | null }[];
};
export function categorias() {
  const total = catData.categorias.reduce((s, c) => s + c.ventas, 0);
  return catData.categorias
    .map((c) => ({ ...c, participacion: total ? (c.ventas / total) * 100 : 0 }))
    .sort((a, b) => b.ventas - a.ventas);
}
export function categoriasMeta() { return catData.periodo; }

// ---- Módulo: Medios de pago (cobros de caja por medio) ------------------
// Mix de medios sobre los INGRESOS de las 4 cajas retail (cobros), filtrable por
// rango y sucursal. No es la venta neta del ERP: es lo efectivamente cobrado por medio.
export interface MixMedios {
  mix: FilaMedio[];
  total: number;
  porSucursal: { sucursal: string; total: number; medios: Record<string, number> }[];
  medios: string[];                                  // medios presentes (orden por ingreso desc)
  rangoDatos: { desde: string; hasta: string } | null;
}
export function mediosPago(r: { desde: string; hasta: string }, sucursalId?: number): MixMedios {
  const fs = _medios.filter((x) => x.fecha >= r.desde && x.fecha <= r.hasta && (sucursalId == null || x.sucursal_id === sucursalId));
  const m = new Map<string, { ingresos: number; cantidad: number }>();
  for (const x of fs) { const c = m.get(x.medio) ?? { ingresos: 0, cantidad: 0 }; c.ingresos += x.ingresos; c.cantidad += x.cantidad; m.set(x.medio, c); }
  const total = [...m.values()].reduce((s, v) => s + v.ingresos, 0);
  const mix: FilaMedio[] = [...m.entries()]
    .map(([medio, v]) => ({ medio, ingresos: v.ingresos, cantidad: v.cantidad, participacion: total ? (v.ingresos / total) * 100 : 0 }))
    .sort((a, b) => b.ingresos - a.ingresos);
  const porSucursal = _sucs
    .map((s) => {
      const sf = fs.filter((x) => x.sucursal_id === s.id);
      const medios: Record<string, number> = {};
      let tot = 0;
      for (const x of sf) { medios[x.medio] = (medios[x.medio] ?? 0) + x.ingresos; tot += x.ingresos; }
      return { sucursal: s.nombre.replace(" Street", "").replace(" Off", ""), total: tot, medios };
    })
    .filter((x) => x.total > 0)
    .sort((a, b) => b.total - a.total);
  const fechas = _medios.map((x) => x.fecha).sort();
  const rangoDatos = fechas.length ? { desde: fechas[0], hasta: fechas[fechas.length - 1] } : null;
  return { mix, total, porSucursal, medios: mix.map((x) => x.medio), rangoDatos };
}

// ---- Formateadores (es-AR) ---------------------------------------------
export const fmtMoneda = (n: number) => "$" + Math.round(n).toLocaleString("es-AR");
export const fmtPct = (n: number) => (n * 100).toLocaleString("es-AR", { maximumFractionDigits: 1 }) + "%";
export const fmtNum = (n: number) => Math.round(n).toLocaleString("es-AR");
export const fmtDec = (n: number) => n.toLocaleString("es-AR", { maximumFractionDigits: 1 });
export const fmtVar = (n: number) =>
  (n >= 0 ? "▲ " : "▼ ") + Math.abs(n).toLocaleString("es-AR", { maximumFractionDigits: 1 }) + "%";
export const fmtFecha = (s: string) => { const [, m, d] = s.split("-"); return `${d}/${m}`; };
