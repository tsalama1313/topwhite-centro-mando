import {
  PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend,
} from "recharts";
import { mediosPago, fmtMoneda, fmtNum, fmtFecha, type Rango } from "../data/api";
import { Panel, SectionTitle, Alerta } from "../components/ui";

// Color estable por medio (para que torta y barras apiladas coincidan).
const COLOR: Record<string, string> = {
  "Efectivo": "#34c759",
  "Mercado Pago": "#007aff",
  "Depósito / Transferencia": "#c9a227",
  "Tarjeta": "#af52de",
  "Cuenta corriente": "#ff9500",
};
const FALLBACK = ["#5ac8fa", "#ff2d55", "#ff3b30", "#8e8e93"];
const colorDe = (medio: string, i: number) => COLOR[medio] ?? FALLBACK[i % FALLBACK.length];

export default function Medios({ rango, sucursalId }: { rango: Rango; sucursalId?: number }) {
  const { mix, total, porSucursal, medios, rangoDatos } = mediosPago(rango, sucursalId);

  if (!mix.length) {
    return (
      <section>
        <SectionTitle sub="Mix de medios de pago · cobros de caja por medio">Medios de pago</SectionTitle>
        <Alerta tipo="amarillo">
          <b>Sin datos en el período elegido.</b>{" "}
          {rangoDatos
            ? <>Hay cobros cargados entre <b>{fmtFecha(rangoDatos.desde)}</b> y <b>{fmtFecha(rangoDatos.hasta)}</b>. Probá ese rango.</>
            : <>Todavía no se cargaron cobros. Corré <code>node ingesta/sync-medios.mjs --init --from … --to …</code>.</>}
        </Alerta>
      </section>
    );
  }

  const pieData = mix.map((m) => ({ name: m.medio, value: m.ingresos }));
  const barData = porSucursal.map((s) => ({ sucursal: s.sucursal, ...s.medios }));

  return (
    <section>
      <SectionTitle sub={`Mix de medios de pago · cobros de caja por medio · ${rango.label.toLowerCase()}`}>
        Medios de pago
      </SectionTitle>

      <Alerta tipo="amarillo">
        <b>Qué muestra:</b> el % de lo <b>cobrado en caja</b> con cada medio en las 4 sucursales retail.
        No es la venta neta del Resumen (que sale de Ventas con la regla de cambios), sino lo que efectivamente
        entró por cada medio. El <b>cheque</b> no se incluye (no se acepta en retail).
      </Alerta>

      <div className="mt-3.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
        <div className="rounded-xl2 bg-panel p-4 shadow-card">
          <div className="text-[12px] font-medium uppercase tracking-wide text-muted">Total cobrado</div>
          <div className="my-1 text-[22px] font-semibold leading-none tracking-tight">{fmtMoneda(total)}</div>
        </div>
        {mix.slice(0, 2).map((m) => (
          <div key={m.medio} className="rounded-xl2 bg-panel p-4 shadow-card">
            <div className="flex items-center gap-1.5 text-[12px] font-medium uppercase tracking-wide text-muted">
              <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: colorDe(m.medio, 0) }} />
              {m.medio}
            </div>
            <div className="my-1 text-[22px] font-semibold leading-none tracking-tight">{m.participacion.toFixed(1)}%</div>
            <div className="text-[11px] text-muted">{fmtMoneda(m.ingresos)}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
        <Panel title="Participación por medio" hint="% sobre el total cobrado del período">
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={2}>
                  {pieData.map((d, i) => <Cell key={d.name} fill={colorDe(d.name, i)} />)}
                </Pie>
                <Tooltip
                  formatter={(v) => `${fmtMoneda(Number(v))} (${((Number(v) / total) * 100).toFixed(1)}%)`}
                  contentStyle={{ background: "#ffffff", border: "1px solid #ececf0", borderRadius: 10, color: "#1d1d1f" }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        {sucursalId == null && porSucursal.length > 1 && (
          <Panel title="Medios por sucursal" hint="Cobros por medio en cada sucursal">
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barData} margin={{ left: 4, right: 4 }}>
                  <CartesianGrid stroke="#ececf0" vertical={false} />
                  <XAxis dataKey="sucursal" tick={{ fill: "#86868b", fontSize: 10 }} interval={0} angle={-15} textAnchor="end" height={48} />
                  <YAxis tick={{ fill: "#86868b", fontSize: 11 }} width={44} tickFormatter={(v) => `${Math.round(Number(v) / 1e6)}M`} />
                  <Tooltip
                    formatter={(v, n) => [fmtMoneda(Number(v)), n as string]}
                    contentStyle={{ background: "#ffffff", border: "1px solid #ececf0", borderRadius: 10, color: "#1d1d1f" }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  {medios.map((m, i) => (
                    <Bar key={m} dataKey={m} name={m} stackId="a" fill={colorDe(m, i)} radius={i === medios.length - 1 ? [5, 5, 0, 0] : undefined} />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>
        )}
      </div>

      <Panel title="Detalle por medio" hint="Ingresos cobrados y participación · ordenado por monto">
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-[11px] uppercase tracking-wide text-muted">
                <th className="border-b border-line py-2.5 pr-2 text-left font-semibold">Medio</th>
                <th className="border-b border-line px-2 py-2.5 text-right font-semibold">Cobrado</th>
                <th className="border-b border-line px-2 py-2.5 text-right font-semibold">Part.</th>
                <th className="border-b border-line py-2.5 pl-2 text-right font-semibold">Movim.</th>
              </tr>
            </thead>
            <tbody>
              {mix.map((m, i) => (
                <tr key={m.medio}>
                  <td className="border-b border-line py-2.5 pr-2 text-left">
                    <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: colorDe(m.medio, i) }} />
                    {m.medio}
                  </td>
                  <td className="border-b border-line px-2 py-2.5 text-right">{fmtMoneda(m.ingresos)}</td>
                  <td className="border-b border-line px-2 py-2.5 text-right text-muted">{m.participacion.toFixed(1)}%</td>
                  <td className="border-b border-line py-2.5 pl-2 text-right">{fmtNum(m.cantidad)}</td>
                </tr>
              ))}
              <tr className="font-semibold">
                <td className="py-2.5 pr-2 text-left">Total</td>
                <td className="px-2 py-2.5 text-right">{fmtMoneda(total)}</td>
                <td className="px-2 py-2.5 text-right text-muted">100%</td>
                <td className="py-2.5 pl-2 text-right">{fmtNum(mix.reduce((s, m) => s + m.cantidad, 0))}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Panel>
    </section>
  );
}
