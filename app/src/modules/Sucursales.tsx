import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell,
} from "recharts";
import { performanceSucursales, fmtMoneda, fmtPct, fmtNum, fmtDec } from "../data/api";
import type { Rango } from "../data/api";
import { Panel, SectionTitle } from "../components/ui";

const corto = (n: string) => n.replace(" Street", "").replace(" Off", "").replace("Villa del Parque", "V. Parque");

export default function Sucursales({ rango }: { rango: Rango }) {
  const perf = performanceSucursales(rango);
  const maxM2 = Math.max(...perf.map((p) => p.ventas_m2), 1);
  const chart = [...perf].sort((a, b) => b.ventas_m2 - a.ventas_m2)
    .map((p) => ({ nombre: corto(p.nombre), ventas_m2: Math.round(p.ventas_m2), lider: p.ventas_m2 === maxM2 }));

  return (
    <section>
      <SectionTitle sub={`${rango.label} · ranking y productividad de los locales`}>
        Performance por sucursal
      </SectionTitle>

      <Panel title="Ventas por m²" hint={`${rango.label} · productividad del local (ventas ÷ m²)`}>
        <div className="h-[230px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chart} layout="vertical" margin={{ left: 8, right: 12 }}>
              <CartesianGrid stroke="#ececf0" horizontal={false} />
              <XAxis type="number" tickFormatter={(v) => "$" + Math.round(v / 1e3) + "k"} tick={{ fill: "#86868b", fontSize: 11 }} />
              <YAxis type="category" dataKey="nombre" width={84} tick={{ fill: "#1d1d1f", fontSize: 12 }} />
              <Tooltip
                formatter={(v) => fmtMoneda(Number(v)) + " / m²"}
                contentStyle={{ background: "#ffffff", border: "1px solid #ececf0", borderRadius: 10, color: "#1d1d1f" }}
              />
              <Bar dataKey="ventas_m2" name="Ventas/m²" radius={[0, 6, 6, 0]}>
                {chart.map((c, i) => <Cell key={i} fill={c.lider ? "#c9a227" : "#d2d2d7"} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      <Panel title="Tabla comparativa" hint={`${rango.label} · ordenado por ventas`}>
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-[11px] uppercase tracking-wide text-muted">
                <th className="border-b border-line py-2.5 pr-2 text-left font-semibold">Sucursal</th>
                <th className="border-b border-line px-2 py-2.5 text-right font-semibold">Ventas</th>
                <th className="border-b border-line px-2 py-2.5 text-right font-semibold">Part.</th>
                <th className="border-b border-line px-2 py-2.5 text-right font-semibold">Ventas/m²</th>
                <th className="border-b border-line px-2 py-2.5 text-right font-semibold">Tickets</th>
                <th className="border-b border-line px-2 py-2.5 text-right font-semibold">Ticket prom.</th>
                <th className="border-b border-line px-2 py-2.5 text-right font-semibold">Conv.</th>
                <th className="border-b border-line py-2.5 pl-2 text-right font-semibold">UPT</th>
              </tr>
            </thead>
            <tbody>
              {perf.map((p, i) => (
                <tr key={p.id}>
                  <td className="border-b border-line py-2.5 pr-2 text-left">
                    <span className="mr-2 inline-grid h-[22px] w-[22px] place-items-center rounded-md bg-brand/10 text-xs font-bold text-brand">
                      {i + 1}
                    </span>
                    {corto(p.nombre)}
                  </td>
                  <td className="border-b border-line px-2 py-2.5 text-right">{fmtMoneda(p.ventas)}</td>
                  <td className="border-b border-line px-2 py-2.5 text-right text-muted">{p.participacion.toFixed(0)}%</td>
                  <td className="border-b border-line px-2 py-2.5 text-right font-semibold">{fmtMoneda(p.ventas_m2)}</td>
                  <td className="border-b border-line px-2 py-2.5 text-right">{fmtNum(p.tickets)}</td>
                  <td className="border-b border-line px-2 py-2.5 text-right">{fmtMoneda(p.ticket_prom)}</td>
                  <td className="border-b border-line px-2 py-2.5 text-right">{p.visitantes ? fmtPct(p.conversion) : "s/d"}</td>
                  <td className="border-b border-line py-2.5 pl-2 text-right">{fmtDec(p.upt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </section>
  );
}
