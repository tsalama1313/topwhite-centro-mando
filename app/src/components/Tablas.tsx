import { tablaVentaSucursal, acumuladoMensual, fmtMoneda, fmtNum, fmtVar } from "../data/api";
import type { Rango } from "../data/api";
import { Panel } from "./ui";

const nombreCorto = (n: string) => n.replace(" Street", "").replace(" Off", "");

// ───────────────────────────────────────────────────────────────────────────
// Dashboard 1 · Venta por sucursal (una fila por sucursal + fila TOTAL)
// ───────────────────────────────────────────────────────────────────────────
export function VentaSucursalTabla({ rango }: { rango: Rango }) {
  const { filas, total } = tablaVentaSucursal(rango);
  return (
    <Panel title="Venta por sucursal" hint={`${rango.label} · ARS`}>
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="text-[11px] uppercase tracking-wide text-muted">
              <th className="border-b border-line py-2.5 pr-2 text-left font-semibold">Sucursal</th>
              <th className="border-b border-line px-2 py-2.5 text-right font-semibold">Venta</th>
              <th className="border-b border-line px-2 py-2.5 text-right font-semibold">% del total</th>
              <th className="border-b border-line px-2 py-2.5 text-right font-semibold">Tickets</th>
              <th className="border-b border-line py-2.5 pl-2 text-right font-semibold">Ticket prom.</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.id}>
                <td className="border-b border-line py-2.5 pr-2 text-left font-medium">{nombreCorto(f.nombre)}</td>
                <td className="border-b border-line px-2 py-2.5 text-right font-semibold tabular-nums">{fmtMoneda(f.ventas)}</td>
                <td className="border-b border-line px-2 py-2.5 text-right text-muted tabular-nums">{f.participacion.toFixed(0)}%</td>
                <td className="border-b border-line px-2 py-2.5 text-right tabular-nums">{fmtNum(f.tickets)}</td>
                <td className="border-b border-line py-2.5 pl-2 text-right text-muted tabular-nums">{f.tickets ? fmtMoneda(f.ticket_prom) : "—"}</td>
              </tr>
            ))}
            <tr className="font-semibold">
              <td className="py-2.5 pr-2 text-left">TOTAL</td>
              <td className="px-2 py-2.5 text-right tabular-nums">{fmtMoneda(total.ventas)}</td>
              <td className="px-2 py-2.5 text-right text-muted">100%</td>
              <td className="px-2 py-2.5 text-right tabular-nums">{fmtNum(total.tickets)}</td>
              <td className="py-2.5 pl-2 text-right tabular-nums">{total.tickets ? fmtMoneda(total.ticket_prom) : "—"}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

// ───────────────────────────────────────────────────────────────────────────
// Dashboard 2 · Acumulado mensual vs objetivo (+ año anterior)
// ───────────────────────────────────────────────────────────────────────────
function colorCumpl(p: number | null): string {
  if (p == null) return "text-muted";
  if (p >= 1) return "text-verde";
  if (p >= 0.8) return "text-amarillo";
  return "text-rojo";
}
function Barra({ p }: { p: number | null }) {
  if (p == null) return <span className="text-muted">—</span>;
  const pct = Math.min(p, 1.3) * 100;
  const color = p >= 1 ? "bg-verde" : p >= 0.8 ? "bg-amarillo" : "bg-rojo";
  return (
    <div className="flex items-center justify-end gap-2">
      <div className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-line sm:block">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.min(pct, 100)}%` }} />
      </div>
      <span className={`font-semibold tabular-nums ${colorCumpl(p)}`}>{(p * 100).toFixed(0)}%</span>
    </div>
  );
}

export function AcumuladoMensualTabla() {
  const { mesLabel, diaActual, diasDelMes, filas, total } = acumuladoMensual();
  return (
    <Panel
      title="Acumulado mensual vs. objetivo"
      hint={`${mesLabel} · día ${diaActual} de ${diasDelMes}`}
    >
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="text-[11px] uppercase tracking-wide text-muted">
              <th className="border-b border-line py-2.5 pr-2 text-left font-semibold">Sucursal</th>
              <th className="border-b border-line px-2 py-2.5 text-right font-semibold">Acumulado</th>
              <th className="border-b border-line px-2 py-2.5 text-right font-semibold">Objetivo</th>
              <th className="border-b border-line px-2 py-2.5 text-right font-semibold">Cumpl.</th>
              <th className="border-b border-line px-2 py-2.5 text-right font-semibold">Proyección</th>
              <th className="border-b border-line py-2.5 pl-2 text-right font-semibold">Año ant.</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.id}>
                <td className="border-b border-line py-2.5 pr-2 text-left font-medium">{nombreCorto(f.nombre)}</td>
                <td className="border-b border-line px-2 py-2.5 text-right font-semibold tabular-nums">{fmtMoneda(f.acumulado)}</td>
                <td className="border-b border-line px-2 py-2.5 text-right text-muted tabular-nums">{f.objetivo != null ? fmtMoneda(f.objetivo) : "—"}</td>
                <td className="border-b border-line px-2 py-2.5 text-right"><Barra p={f.cumplimiento} /></td>
                <td className="border-b border-line px-2 py-2.5 text-right text-muted tabular-nums">{fmtMoneda(f.proyeccion)}</td>
                <td className="border-b border-line py-2.5 pl-2 text-right tabular-nums">
                  {f.anioAnterior != null ? (
                    <span>
                      {fmtMoneda(f.anioAnterior)}
                      {f.varYoY != null && <span className={`ml-1 text-[11px] ${f.varYoY >= 0 ? "text-verde" : "text-rojo"}`}>{fmtVar(f.varYoY)}</span>}
                    </span>
                  ) : (
                    <span className="text-muted">s/d</span>
                  )}
                </td>
              </tr>
            ))}
            <tr className="font-semibold">
              <td className="py-2.5 pr-2 text-left">TOTAL</td>
              <td className="px-2 py-2.5 text-right tabular-nums">{fmtMoneda(total.acumulado)}</td>
              <td className="px-2 py-2.5 text-right tabular-nums">{total.objetivo != null ? fmtMoneda(total.objetivo) : "—"}</td>
              <td className="px-2 py-2.5 text-right"><Barra p={total.cumplimiento} /></td>
              <td className="px-2 py-2.5 text-right tabular-nums">{fmtMoneda(total.proyeccion)}</td>
              <td className="py-2.5 pl-2 text-right tabular-nums">{total.anioAnterior != null ? fmtMoneda(total.anioAnterior) : <span className="text-muted">s/d</span>}</td>
            </tr>
          </tbody>
        </table>
      </div>
      {filas.every((f) => f.objetivo == null) && (
        <p className="mt-3 text-[11px] text-muted">⚠️ Cargá los objetivos del mes para ver el cumplimiento y la proyección vs. meta.</p>
      )}
    </Panel>
  );
}
