import { useState } from "react";
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend,
} from "recharts";
import { resumen, porSucursal, ventasPorDia, destacados, fmtMoneda, fmtFecha } from "../data/api";
import type { Rango, PresetId } from "../data/api";
import { KpiCard, Panel, SectionTitle } from "../components/ui";
import { VentaSucursalTabla, AcumuladoMensualTabla } from "../components/Tablas";

const ejeMoneda = (v: number) =>
  v >= 1e6 ? "$" + (v / 1e6).toLocaleString("es-AR", { maximumFractionDigits: 1 }) + "M"
           : "$" + Math.round(v / 1e3) + "k";

export default function Resumen({ rango, presetId, sucursalId }: { rango: Rango; presetId: PresetId; sucursalId?: number }) {
  const [comparar, setComparar] = useState(true);
  const { metricas, comparacion } = resumen(rango, presetId, sucursalId);
  const sucs = porSucursal(rango, presetId);
  const dias = ventasPorDia(rango, sucursalId).map((d) => ({ ...d, dia: fmtFecha(d.fecha) }));
  const dest = destacados(rango, sucursalId);

  const tiles = [
    dest.mejorDia && { ico: "🏆", lbl: "Mejor día", val: fmtFecha(dest.mejorDia.fecha), sub: fmtMoneda(dest.mejorDia.ventas) },
    dest.mejorDiaSemana && { ico: "📅", lbl: "Mejor día de semana", val: dest.mejorDiaSemana.nombre, sub: `prom. ${fmtMoneda(dest.mejorDiaSemana.promedio)}` },
    dest.mejorSucursal && { ico: "🏪", lbl: "Mejor sucursal", val: dest.mejorSucursal.nombre, sub: fmtMoneda(dest.mejorSucursal.ventas) },
    dest.peorDia && { ico: "🔻", lbl: "Día más flojo", val: fmtFecha(dest.peorDia.fecha), sub: fmtMoneda(dest.peorDia.ventas) },
  ].filter(Boolean) as { ico: string; lbl: string; val: string; sub: string }[];

  const sub = comparar
    ? `${rango.label} · comparado con ${comparacion.label} (${fmtFecha(comparacion.desde)}–${fmtFecha(comparacion.hasta)})`
    : `${rango.label} · sin comparación`;

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <SectionTitle sub={sub}>Indicadores clave (KPI)</SectionTitle>
        <button
          onClick={() => setComparar((v) => !v)}
          className={`mt-1 inline-flex flex-none items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-medium ${
            comparar ? "border-brand bg-brand text-[#1a1a1a]" : "border-line bg-panel2 text-muted"
          }`}
        >
          <span className={`inline-block h-2.5 w-2.5 rounded-full ${comparar ? "bg-[#1a1a1a]" : "bg-muted"}`} />
          Comparar: {comparar ? "Sí" : "No"}
        </button>
      </div>

      {comparar && (
        <p className="mx-0.5 -mt-2 mb-3 text-[11px] text-muted">🟢 ≥ +2% · 🟡 ±2% · 🔴 ≤ −2% vs. el período de comparación</p>
      )}

      <div className="mb-3.5 grid grid-cols-1 gap-3.5 lg:grid-cols-2">
        <VentaSucursalTabla rango={rango} />
        <AcumuladoMensualTabla />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {metricas.map((m) => <KpiCard key={m.clave} m={m} comparar={comparar} />)}
      </div>

      <Panel title="Destacados del período" hint={rango.label}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {tiles.map((t) => (
            <div key={t.lbl} className="rounded-xl2 bg-bg p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted">
                <span className="text-base leading-none">{t.ico}</span>{t.lbl}
              </div>
              <div className="mt-1 text-[17px] font-semibold tracking-tight">{t.val}</div>
              <div className="text-[12px] text-muted">{t.sub}</div>
            </div>
          ))}
        </div>
      </Panel>

      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
        <Panel title="Ventas por sucursal" hint={comparar ? "Actual vs. comparación · ARS" : "Actual · ARS"}>
          <div className="h-[230px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sucs} margin={{ left: 4, right: 4 }}>
                <CartesianGrid stroke="#ececf0" vertical={false} />
                <XAxis dataKey="nombre" tick={{ fill: "#86868b", fontSize: 11 }} />
                <YAxis tickFormatter={ejeMoneda} tick={{ fill: "#86868b", fontSize: 11 }} width={46} />
                <Tooltip
                  formatter={(v) => fmtMoneda(Number(v))}
                  contentStyle={{ background: "#ffffff", border: "1px solid #ececf0", borderRadius: 10, color: "#1d1d1f" }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="actual" name="Actual" fill="#c9a227" radius={[5, 5, 0, 0]} />
                {comparar && <Bar dataKey="anterior" name="Comparación" fill="#d2d2d7" radius={[5, 5, 0, 0]} />}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Evolución diaria de ventas" hint={`${rango.label} · ARS por día`}>
          <div className="h-[230px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={dias} margin={{ left: 4, right: 8 }}>
                <CartesianGrid stroke="#ececf0" vertical={false} />
                <XAxis dataKey="dia" tick={{ fill: "#86868b", fontSize: 10 }} interval="preserveStartEnd" minTickGap={24} />
                <YAxis tickFormatter={ejeMoneda} tick={{ fill: "#86868b", fontSize: 11 }} width={46} />
                <Tooltip
                  formatter={(v) => fmtMoneda(Number(v))}
                  contentStyle={{ background: "#ffffff", border: "1px solid #ececf0", borderRadius: 10, color: "#1d1d1f" }}
                />
                <Line type="monotone" dataKey="ventas" name="Ventas" stroke="#c9a227" strokeWidth={2.5} dot={dias.length <= 14 ? { r: 3, fill: "#c9a227" } : false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>
    </section>
  );
}
