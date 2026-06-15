import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell,
} from "recharts";
import { rankingVendedores, fmtMoneda, fmtNum } from "../data/api";
import { Panel, SectionTitle, Alerta } from "../components/ui";

const ejeM = (v: number) => "$" + (v / 1e6).toLocaleString("es-AR", { maximumFractionDigits: 0 }) + "M";

export default function Vendedores({ sucursalId }: { sucursalId?: number }) {
  const rank = rankingVendedores(sucursalId);
  const top = rank.slice(0, 10).map((r) => ({ ...r, corto: r.vendedor.split(" ")[0] }));
  const maxV = rank.length ? rank[0].ventas : 1;

  return (
    <section>
      <SectionTitle sub="Período abril–junio · ventas atribuidas a cada vendedor (con IVA)">
        Ranking de vendedores
      </SectionTitle>

      <Alerta tipo="amarillo">
        <b>Nota:</b> este ranking es del <b>período completo</b> cargado (abr–jun) y no cambia con el filtro de fecha
        (sí responde al filtro de sucursal). El monto viene del reporte de comisiones del ERP (incluye IVA).
      </Alerta>

      <Panel title="Top vendedores por ventas" hint={sucursalId ? "Sucursal seleccionada" : "Las 4 sucursales"}>
        <div className="h-[280px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={top} layout="vertical" margin={{ left: 8, right: 12 }}>
              <CartesianGrid stroke="#ececf0" horizontal={false} />
              <XAxis type="number" tickFormatter={ejeM} tick={{ fill: "#86868b", fontSize: 11 }} />
              <YAxis type="category" dataKey="corto" width={72} tick={{ fill: "#1d1d1f", fontSize: 12 }} />
              <Tooltip
                formatter={(v) => fmtMoneda(Number(v))}
                contentStyle={{ background: "#ffffff", border: "1px solid #ececf0", borderRadius: 10, color: "#1d1d1f" }}
              />
              <Bar dataKey="ventas" name="Ventas" radius={[0, 6, 6, 0]}>
                {top.map((r, i) => <Cell key={i} fill={r.ventas === maxV ? "#c9a227" : "#d2d2d7"} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      <Panel title="Detalle" hint="Ordenado por ventas">
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-[11px] uppercase tracking-wide text-muted">
                <th className="border-b border-line py-2.5 pr-2 text-left font-semibold">Vendedor</th>
                <th className="border-b border-line px-2 py-2.5 text-right font-semibold">Ventas</th>
                <th className="border-b border-line px-2 py-2.5 text-right font-semibold">Part.</th>
                <th className="border-b border-line px-2 py-2.5 text-right font-semibold">Operaciones</th>
                <th className="border-b border-line py-2.5 pl-2 text-right font-semibold">Ticket prom.</th>
              </tr>
            </thead>
            <tbody>
              {rank.map((r, i) => (
                <tr key={r.vendedor}>
                  <td className="border-b border-line py-2.5 pr-2 text-left">
                    <span className="mr-2 inline-grid h-[22px] w-[22px] place-items-center rounded-md bg-brand/10 text-xs font-bold text-brand">
                      {i + 1}
                    </span>
                    {r.vendedor}
                  </td>
                  <td className="border-b border-line px-2 py-2.5 text-right font-semibold">{fmtMoneda(r.ventas)}</td>
                  <td className="border-b border-line px-2 py-2.5 text-right text-muted">{r.participacion.toFixed(0)}%</td>
                  <td className="border-b border-line px-2 py-2.5 text-right">{fmtNum(r.cantidad)}</td>
                  <td className="border-b border-line py-2.5 pl-2 text-right">{fmtMoneda(r.ticketProm)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </section>
  );
}
