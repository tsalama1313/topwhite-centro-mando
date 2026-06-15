import {
  PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend,
} from "recharts";
import { categorias, fmtMoneda, fmtNum } from "../data/api";
import { Panel, SectionTitle, Alerta } from "../components/ui";

const COLORS = ["#c9a227", "#007aff", "#34c759", "#ff9500", "#ff3b30", "#af52de", "#5ac8fa", "#ff2d55"];

export default function Categorias() {
  const cats = categorias();
  const totalVentas = cats.reduce((s, c) => s + c.ventas, 0);
  const top = cats.slice(0, 8);
  const pieData = top.map((c) => ({ name: c.categoria, value: c.ventas }));

  return (
    <section>
      <SectionTitle sub="Ventas reales del ERP por categoría · semana 01–07 jun · ranking y participación">
        Ventas &amp; BI por categoría
      </SectionTitle>

      <Alerta tipo="amarillo">
        <b>Alcance:</b> estos totales incluyen <b>todos los canales</b> (sucursales + Mayorista + Web),
        por eso el total difiere del Resumen (que es solo retail). Pendiente: variación, margen y rotación.
      </Alerta>

      <Panel title="Ranking de categorías" hint="Real · ordenado por ventas">
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-[11px] uppercase tracking-wide text-muted">
                <th className="border-b border-line py-2.5 pr-2 text-left font-semibold">Categoría</th>
                <th className="border-b border-line px-2 py-2.5 text-right font-semibold">Ventas</th>
                <th className="border-b border-line px-2 py-2.5 text-right font-semibold">Part.</th>
                <th className="border-b border-line px-2 py-2.5 text-right font-semibold">Unidades</th>
                <th className="border-b border-line py-2.5 pl-2 text-right font-semibold">Precio prom.</th>
              </tr>
            </thead>
            <tbody>
              {cats.map((c, i) => (
                <tr key={c.categoria}>
                  <td className="border-b border-line py-2.5 pr-2 text-left">
                    <span className="mr-2 inline-grid h-[22px] w-[22px] place-items-center rounded-md bg-brand/10 text-xs font-bold text-brand">
                      {i + 1}
                    </span>
                    {c.categoria}
                  </td>
                  <td className="border-b border-line px-2 py-2.5 text-right">{fmtMoneda(c.ventas)}</td>
                  <td className="border-b border-line px-2 py-2.5 text-right text-muted">{c.participacion.toFixed(1)}%</td>
                  <td className="border-b border-line px-2 py-2.5 text-right">{fmtNum(c.unidades)}</td>
                  <td className="border-b border-line py-2.5 pl-2 text-right">{c.precio_prom ? fmtMoneda(c.precio_prom) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
        <Panel title="Participación en ventas" hint="Top 8 categorías · % sobre el total">
          <div className="h-[230px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={2}>
                  {pieData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip
                  formatter={(v) => `${fmtMoneda(Number(v))} (${((Number(v) / totalVentas) * 100).toFixed(1)}%)`}
                  contentStyle={{ background: "#ffffff", border: "1px solid #ececf0", borderRadius: 10, color: "#1d1d1f" }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Unidades vendidas" hint="Top 8 categorías · semana">
          <div className="h-[230px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={top} margin={{ left: 4, right: 4 }}>
                <CartesianGrid stroke="#ececf0" vertical={false} />
                <XAxis dataKey="categoria" tick={{ fill: "#86868b", fontSize: 10 }} interval={0} angle={-20} textAnchor="end" height={56} />
                <YAxis tick={{ fill: "#86868b", fontSize: 11 }} width={36} />
                <Tooltip
                  formatter={(v) => `${fmtNum(Number(v))} u.`}
                  contentStyle={{ background: "#ffffff", border: "1px solid #ececf0", borderRadius: 10, color: "#1d1d1f" }}
                />
                <Bar dataKey="unidades" name="Unidades" fill="#c9a227" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>
    </section>
  );
}
