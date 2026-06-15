// Genera el resumen del día anterior (ya corregido) desde Supabase y lo escribe
// en informe-diario.txt. Lo usa run-diario.sh después del sync.
import { readFile, writeFile } from "node:fs/promises";

const SUPA_REF = "toimscvklistptntejqs";
const NOMBRE = { 1: "Lomitas", 2: "Palermo Off", 3: "Armenia", 4: "Villa del Parque" };

async function secret(file, env) {
  if (process.env[env]) return process.env[env].trim();
  return (await readFile(new URL(`../${file}`, import.meta.url), "utf8")).trim();
}
async function supaSQL(sql) {
  const token = await secret(".supabase_token", "SUPABASE_TOKEN");
  const r = await fetch(`https://api.supabase.com/v1/projects/${SUPA_REF}/database/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: sql }),
  });
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${await r.text()}`);
  return r.json();
}

const ayer = (() => { const d = new Date(); d.setDate(d.getDate() - 1); return d.toISOString().slice(0, 10); })();
const fmt = (n) => "$" + Number(n).toLocaleString("es-AR");

const rows = await supaSQL(`
  select v.sucursal_id, v.monto_total, v.tickets, v.unidades, t.visitantes, t.sin_dato
  from venta_diaria v left join trafico_diario t
    on t.fecha = v.fecha and t.sucursal_id = v.sucursal_id
  where v.fecha = '${ayer}' order by v.sucursal_id;`);

let totV = 0, totT = 0, totU = 0, totVis = 0;
const lineas = rows.map((r) => {
  const conv = !r.sin_dato && r.visitantes > 0 ? (r.tickets / r.visitantes * 100).toFixed(1) + "%" : "s/d";
  totV += Number(r.monto_total); totT += r.tickets; totU += r.unidades; totVis += (r.visitantes || 0);
  return `  ${NOMBRE[r.sucursal_id].padEnd(18)} ${fmt(r.monto_total).padStart(14)}   ${String(r.tickets).padStart(3)} tickets   ${String(r.visitantes ?? "s/d").padStart(4)} visit.   conv ${conv}`;
});

const convTot = totVis > 0 ? (totT / totVis * 100).toFixed(1) + "%" : "s/d";
const reporte = [
  `INFORME DIARIO · Top White · día ${ayer.split("-").reverse().join("/")}`,
  `Actualizado automáticamente ${new Date().toLocaleString("es-AR")}`,
  ``,
  ...lineas,
  ``,
  `  ${"TOTAL".padEnd(18)} ${fmt(totV).padStart(14)}   ${String(totT).padStart(3)} tickets   ${String(totVis).padStart(4)} visit.   conv ${convTot}`,
  `  Unidades vendidas: ${totU}`,
].join("\n");

await writeFile(new URL("../informe-diario.txt", import.meta.url), reporte + "\n");
console.log(reporte);
