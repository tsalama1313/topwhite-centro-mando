import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import { trafico, heatmapConversion, fmtNum, fmtMoneda, fmtPct, fmtFecha } from "../data/api";
import type { Rango } from "../data/api";
import { Panel, SectionTitle } from "../components/ui";

function colorConv(c: number | null): { bg: string; fg: string; txt: string } {
  if (c === null) return { bg: "#e5e5ea", fg: "#86868b", txt: "s/d" };
  const pct = Math.round(c * 100);
  if (c < 0.08) return { bg: "#ff3b30", fg: "#ffffff", txt: pct + "%" };
  if (c < 0.14) return { bg: "#ff9500", fg: "#ffffff", txt: pct + "%" };
  return { bg: "#34c759", fg: "#ffffff", txt: pct + "%" };
}

export default function Trafico({ rango, sucursalId }: { rango: Rango; sucursalId?: number }) {
  const { porSuc, total, diasSinDato, serie } = trafico(rango, sucursalId);
  const dias = serie.length;
  const esCorto = dias <= 16;

  const kpis = [
    { lbl: "Visitantes", val: fmtNum(total.visitantes), dot: "bg-verde" },
    { lbl: "Conversión", val: fmtPct(total.conversion), dot: "bg-amarillo" },
    { lbl: "Días sin dato", val: String(diasSinDato), dot: "bg-rojo" },
  ];

  return (
    <section>
      <SectionTitle sub={`${rango.label} · visitantes y conversión (Vemco). Días sin dato del contador excluidos del cálculo.`}>
        Tráfico &amp; conversión · Vemco
      </SectionTitle>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {kpis.map((k) => (
          <div key={k.lbl} className="rounded-xl2 bg-panel p-4 shadow-card">
            <div className="flex items-center gap-1.5 text-[12px] font-medium uppercase tracking-wide text-muted">
              <span className={`inline-block h-2 w-2 rounded-full ${k.dot}`} />{k.lbl}
            </div>
            <div className="my-1.5 text-[28px] font-semibold leading-none tracking-tight">{k.val}</div>
          </div>
        ))}
      </div>

      <Panel title="Conversión por sucursal" hint={`${rango.label} · tickets / visitantes`}>
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-[11px] uppercase tracking-wide text-muted">
                <th className="border-b border-line py-2.5 pr-2 text-left font-semibold">Sucursal</th>
                <th className="border-b border-line px-2 py-2.5 text-right font-semibold">Visitantes</th>
                <th className="border-b border-line px-2 py-2.5 text-right font-semibold">Tickets</th>
                <th className="border-b border-line px-2 py-2.5 text-right font-semibold">Conv.</th>
                <th className="border-b border-line py-2.5 pl-2 text-right font-semibold">Ventas/m²</th>
              </tr>
            </thead>
            <tbody>
              {porSuc.map((s) => (
                <tr key={s.sucursal}>
                  <td className="border-b border-line py-2.5 pr-2 text-left">{s.sucursal}</td>
                  <td className="border-b border-line px-2 py-2.5 text-right">{fmtNum(s.visitantes)}</td>
                  <td className="border-b border-line px-2 py-2.5 text-right">{fmtNum(s.tickets)}</td>
                  <td className="border-b border-line px-2 py-2.5 text-right font-semibold" style={{ color: colorConv(s.visitantes ? s.conversion : null).bg }}>
                    {s.visitantes ? fmtPct(s.conversion) : "s/d"}
                  </td>
                  <td className="border-b border-line py-2.5 pl-2 text-right">{fmtMoneda(s.ventas_m2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {esCorto ? (
        <HeatmapPanel rango={rango} sucursalId={sucursalId} />
      ) : (
        <Panel title="Tendencia de visitantes" hint={`${rango.label} · visitantes por día (excluye sin dato)`}>
          <div className="h-[230px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={serie.map((d) => ({ ...d, dia: fmtFecha(d.fecha) }))} margin={{ left: 4, right: 8 }}>
                <CartesianGrid stroke="#ececf0" vertical={false} />
                <XAxis dataKey="dia" tick={{ fill: "#86868b", fontSize: 10 }} interval="preserveStartEnd" minTickGap={24} />
                <YAxis tick={{ fill: "#86868b", fontSize: 11 }} width={36} />
                <Tooltip
                  formatter={(v) => `${fmtNum(Number(v))} visitantes`}
                  contentStyle={{ background: "#ffffff", border: "1px solid #ececf0", borderRadius: 10, color: "#1d1d1f" }}
                />
                <Line type="monotone" dataKey="visitantes" name="Visitantes" stroke="#007aff" strokeWidth={2.5} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      )}
    </section>
  );
}

function HeatmapPanel({ rango, sucursalId }: { rango: Rango; sucursalId?: number }) {
  const { dias, grilla } = heatmapConversion(rango, sucursalId);
  const cols = `minmax(110px,1.3fr) repeat(${dias.length}, minmax(42px,1fr))`;
  return (
    <Panel title="Conversión diaria por sucursal" hint="gris = sin dato del contador (excluido)">
      <div className="overflow-x-auto">
        <div style={{ minWidth: 110 + dias.length * 48 }}>
          <div className="grid items-center gap-1.5" style={{ gridTemplateColumns: cols }}>
            <div />
            {dias.map((d) => (
              <div key={d} className="py-2 text-center text-[11px] font-semibold text-muted">{fmtFecha(d)}</div>
            ))}
            {grilla.map((row) => (
              <Row key={row.sucursal} row={row} dias={dias} />
            ))}
          </div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-3.5 text-xs text-muted">
        {[["#ff3b30", "<8%"], ["#ff9500", "8–14%"], ["#34c759", ">14%"], ["#e5e5ea", "Sin dato"]].map(([c, t]) => (
          <span key={t} className="inline-flex items-center gap-1.5"><i className="inline-block h-3 w-3 rounded" style={{ background: c }} /> {t}</span>
        ))}
      </div>
    </Panel>
  );
}

function Row({ row, dias }: { row: ReturnType<typeof heatmapConversion>["grilla"][number]; dias: string[] }) {
  return (
    <>
      <div className="flex items-center py-2 text-[13px] font-semibold">{row.sucursal}</div>
      {dias.map((d) => {
        const celda = row.celdas[d];
        const c = colorConv(celda ? celda.conversion : null);
        const title = celda
          ? celda.sin_dato ? "Sin dato del contador" : `${celda.visitantes} visit · ${celda.tickets} tickets`
          : "Sin registro";
        return (
          <div key={d} title={title} className="rounded-md py-2 text-center text-[11px] font-bold" style={{ background: c.bg, color: c.fg }}>
            {c.txt}
          </div>
        );
      })}
    </>
  );
}
