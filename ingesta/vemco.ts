// ============================================================================
// Ingesta de tráfico Vemcount (Vemco) -> tabla trafico_diario
// Centro de Mando · Top White · Módulo 3
//
// Corre como Supabase Edge Function (Deno) con cron diario, o como script de
// backfill local (deno run -A vemco.ts --from 2026-01-01 --to 2026-05-31).
//
// API verificada contra el entorno real (ver VEMCO-API.md).
// Secrets necesarios (NUNCA hardcodear):
//   VEMCO_API_KEY          -> API key de Vemcount
//   SUPABASE_URL           -> URL del proyecto
//   SUPABASE_SERVICE_ROLE  -> service role key (para UPSERT)
// ============================================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const VEMCO_BASE = "https://vemcount.app/api/v3";

// location_id de Vemco -> sucursal_id nuestro (ver alias_sucursal / schema.sql)
const MAPA_SUCURSAL: Record<number, number> = {
  35604: 1, // Lomitas Street
  33839: 2, // Palermo Off
  35553: 3, // Armenia
  35525: 4, // Villa del Parque
};
const LOCATION_IDS = Object.keys(MAPA_SUCURSAL).map(Number);

// --- Tipos mínimos de la respuesta de /report ---
interface BucketData { count_in: string | number; dt: string }
interface ReportResp {
  data: Record<string, Record<string, { dates: Record<string, { data: BucketData }> }>>;
}

// 1) Login -> bearer token (el JWT dura ~6 h)
async function login(apiKey: string): Promise<string> {
  const r = await fetch(`${VEMCO_BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ api_key: apiKey }),
  });
  if (!r.ok) throw new Error(`Login Vemco falló: HTTP ${r.status}`);
  const j = await r.json();
  return j.access_token as string;
}

// 2) Pedir reporte diario de tráfico para un rango de fechas
async function pedirTrafico(
  token: string,
  desde: string,
  hasta: string,
): Promise<ReportResp> {
  const r = await fetch(`${VEMCO_BASE}/report`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      source: "locations",
      data: LOCATION_IDS,
      period: "date",
      period_step: "day",
      form_date_from: desde,
      form_date_to: hasta,
    }),
  });
  if (!r.ok) throw new Error(`/report falló: HTTP ${r.status} ${await r.text()}`);
  return await r.json();
}

// 3) Aplanar la respuesta a filas de trafico_diario, aplicando la regla del "sin dato"
interface FilaTrafico {
  fecha: string; sucursal_id: number; visitantes: number; sin_dato: boolean;
}
function aFilas(resp: ReportResp): FilaTrafico[] {
  const filas: FilaTrafico[] = [];
  for (const periodo of Object.values(resp.data)) {
    for (const [locId, loc] of Object.entries(periodo)) {
      const sucursal_id = MAPA_SUCURSAL[Number(locId)];
      if (!sucursal_id) continue; // location desconocida -> ignorar
      for (const bucket of Object.values(loc.dates)) {
        const { count_in, dt } = bucket.data;
        const visitantes = Number(count_in) || 0;
        filas.push({
          fecha: dt.split(" ")[0],            // "2026-05-25 08:00:00" -> "2026-05-25"
          sucursal_id,
          visitantes,
          // REGLA CRÍTICA: 0 visitantes = "sin dato del contador", NO venta real
          sin_dato: visitantes === 0,
        });
      }
    }
  }
  return filas;
}

// 4) UPSERT idempotente + registro en la tabla `ingesta`
async function cargar(filas: FilaTrafico[], desde: string, hasta: string) {
  const sb = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE")!,
  );

  const { error } = await sb
    .from("trafico_diario")
    .upsert(filas, { onConflict: "fecha,sucursal_id" }); // no pisa abierto/tickets si ya existen? -> ver nota
  if (error) throw error;

  await sb.from("ingesta").insert({
    tipo: "vemco",
    archivo: `report ${desde}..${hasta}`,
    hash: `vemco_${desde}_${hasta}`,
    filas: filas.length,
    desde, hasta,
    estado: "ok",
    detalle: { sin_dato: filas.filter((f) => f.sin_dato).length },
  });

  return filas.length;
}

// Orquestación: por defecto sincroniza AYER (cron diario)
export async function sincronizar(desde?: string, hasta?: string) {
  const apiKey = Deno.env.get("VEMCO_API_KEY");
  if (!apiKey) throw new Error("Falta VEMCO_API_KEY en los secrets");

  // si no se pasa rango -> ayer (en hora local AR)
  const ayer = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const d = desde ?? ayer;
  const h = hasta ?? ayer;

  const token = await login(apiKey);
  const resp = await pedirTrafico(token, d, h);
  const filas = aFilas(resp);
  const n = await cargar(filas, d, h);
  console.log(`Vemco OK: ${n} filas (${d}..${h}), sin_dato=${filas.filter(f=>f.sin_dato).length}`);
  return n;
}

// --- Entry point como Edge Function (HTTP) ---
if (import.meta.main || (globalThis as any).Deno?.serve) {
  // Edge Function: invocada por cron (pg_cron / Scheduled Functions)
  (globalThis as any).Deno?.serve?.(async (req: Request) => {
    try {
      const url = new URL(req.url);
      const desde = url.searchParams.get("from") ?? undefined; // backfill opcional
      const hasta = url.searchParams.get("to") ?? undefined;
      const n = await sincronizar(desde, hasta);
      return new Response(JSON.stringify({ ok: true, filas: n }), {
        headers: { "Content-Type": "application/json" },
      });
    } catch (e) {
      return new Response(JSON.stringify({ ok: false, error: String(e) }), {
        status: 500, headers: { "Content-Type": "application/json" },
      });
    }
  });
}

// NOTA sobre el UPSERT y la columna `abierto`:
// trafico_diario.abierto tiene default true. Si en el futuro otra fuente setea `abierto`,
// conviene que este upsert actualice SOLO (visitantes, sin_dato) para no pisarla. En
// supabase-js se logra con un RPC/SQL: INSERT ... ON CONFLICT DO UPDATE SET
//   visitantes = EXCLUDED.visitantes, sin_dato = EXCLUDED.sin_dato;
