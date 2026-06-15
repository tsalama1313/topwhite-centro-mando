import { heatmapHoras, fmtMoneda } from "../data/api";
import type { Rango } from "../data/api";
import { Panel, SectionTitle } from "../components/ui";

function celda(monto: number, max: number): { bg: string; fg: string } {
  if (monto <= 0) return { bg: "#f0f0f2", fg: "#c7c7cc" };
  const a = max ? monto / max : 0;
  return { bg: `rgba(201,162,39,${(0.12 + 0.88 * a).toFixed(2)})`, fg: a > 0.55 ? "#ffffff" : "#7a5e0f" };
}
const kfmt = (n: number) => (n >= 1e6 ? (n / 1e6).toFixed(1) + "M" : Math.round(n / 1e3) + "k");

export default function Horarios({ rango, sucursalId }: { rango: Rango; sucursalId?: number }) {
  const { dias, horas, grid, max, totalDia } = heatmapHoras(rango, sucursalId);

  // pico: celda más fuerte
  let pico = { dia: "", hora: 0, monto: 0 };
  for (const d of dias) for (const h of horas) {
    const m = grid[d][h] ?? 0;
    if (m > pico.monto) pico = { dia: d, hora: h, monto: m };
  }
  const diaFuerte = [...totalDia].sort((a, b) => b.total - a.total)[0];
  const diaFlojo = [...totalDia].filter((d) => d.total > 0).sort((a, b) => a.total - b.total)[0];

  return (
    <section>
      <SectionTitle sub={`${rango.label} · ventas por día de la semana y hora`}>
        Mapa de calor · días y horarios
      </SectionTitle>

      <div className="grid grid-cols-3 gap-3">
        {[
          { lbl: "Franja pico", val: pico.monto ? `${pico.dia} ${pico.hora}h` : "—", sub: pico.monto ? fmtMoneda(pico.monto) : "" },
          { lbl: "Día más fuerte", val: diaFuerte?.total ? diaFuerte.dia : "—", sub: diaFuerte?.total ? fmtMoneda(diaFuerte.total) : "" },
          { lbl: "Día más flojo", val: diaFlojo ? diaFlojo.dia : "—", sub: diaFlojo ? fmtMoneda(diaFlojo.total) : "" },
        ].map((k) => (
          <div key={k.lbl} className="rounded-xl2 bg-panel p-3.5 shadow-card">
            <div className="text-[11px] font-medium uppercase tracking-wide text-muted">{k.lbl}</div>
            <div className="mt-1 text-[18px] font-semibold tracking-tight">{k.val}</div>
            <div className="text-[12px] text-muted">{k.sub}</div>
          </div>
        ))}
      </div>

      <Panel title="Ventas por día y hora" hint="Más dorado = más ventas · pasá el dedo/mouse para el detalle">
        <div className="overflow-x-auto">
          <div style={{ minWidth: 56 + horas.length * 40 }}>
            <div className="grid gap-1" style={{ gridTemplateColumns: `44px repeat(${horas.length}, 1fr)` }}>
              <div />
              {horas.map((h) => (
                <div key={h} className="pb-1 text-center text-[10px] font-semibold text-muted">{h}h</div>
              ))}
              {dias.map((d) => (
                <Fila key={d} dia={d} horas={horas} grid={grid[d]} max={max} />
              ))}
            </div>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2 text-[11px] text-muted">
          <span>Menos</span>
          <div className="h-3 w-24 rounded" style={{ background: "linear-gradient(90deg, #f0f0f2, rgba(201,162,39,1))" }} />
          <span>Más ventas</span>
        </div>
      </Panel>
    </section>
  );
}

function Fila({ dia, horas, grid, max }: { dia: string; horas: number[]; grid: Record<number, number>; max: number }) {
  return (
    <>
      <div className="flex items-center text-[12px] font-semibold text-txt">{dia}</div>
      {horas.map((h) => {
        const m = grid[h] ?? 0;
        const c = celda(m, max);
        return (
          <div key={h} title={`${dia} ${h}h · ${fmtMoneda(m)}`} className="grid h-8 place-items-center rounded-md text-[10px] font-semibold" style={{ background: c.bg, color: c.fg }}>
            {m > 0 ? "$" + kfmt(m) : ""}
          </div>
        );
      })}
    </>
  );
}
