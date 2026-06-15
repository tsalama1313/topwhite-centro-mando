import type { ReactNode } from "react";
import type { Metrica, Semaforo } from "../data/types";
import { fmtMoneda, fmtPct, fmtNum, fmtDec, fmtVar } from "../data/api";

const semText: Record<Semaforo, string> = {
  verde: "text-verde",
  amarillo: "text-amarillo",
  rojo: "text-rojo",
};
const semPill: Record<Semaforo, string> = {
  verde: "bg-verde/10 text-verde",
  amarillo: "bg-amarillo/10 text-amarillo",
  rojo: "bg-rojo/10 text-rojo",
};

function fmtVal(formato: Metrica["formato"], n: number): string {
  if (formato === "moneda") return fmtMoneda(n);
  if (formato === "porcentaje") return fmtPct(n);
  if (formato === "decimal") return fmtDec(n);
  return fmtNum(n);
}
const fmtValor = (m: Metrica) => fmtVal(m.formato, m.valor);
const fmtAnt = (m: Metrica) => fmtVal(m.formato, m.anterior);

export function KpiCard({ m, comparar = true }: { m: Metrica; comparar?: boolean }) {
  return (
    <div className="rounded-xl2 bg-panel p-4 shadow-card">
      <div className="text-[12px] font-medium uppercase tracking-wide text-muted">{m.etiqueta}</div>
      <div className="my-1.5 text-[28px] font-semibold leading-none tracking-tight">{fmtValor(m)}</div>
      {comparar && (
        <>
          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[13px] font-semibold ${semPill[m.semaforo]}`}>
            {fmtVar(m.variacion_pct)}
          </span>
          <div className="mt-2 text-[11px] text-muted">Antes: {fmtAnt(m)}</div>
        </>
      )}
    </div>
  );
}

export function Panel({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <div className="mt-3.5 rounded-xl2 bg-panel p-4 shadow-card">
      <h3 className="text-[15px] font-semibold tracking-tight">{title}</h3>
      {hint && <p className="mb-3 mt-0.5 text-xs text-muted">{hint}</p>}
      {children}
    </div>
  );
}

export function SectionTitle({ children, sub }: { children: ReactNode; sub?: string }) {
  return (
    <>
      <h2 className="mx-0.5 mb-1 mt-1 text-[20px] font-semibold tracking-tight text-txt">{children}</h2>
      {sub && <p className="mx-0.5 mb-3.5 text-xs text-muted">{sub}</p>}
    </>
  );
}

export function Alerta({ tipo = "rojo", children }: { tipo?: "rojo" | "amarillo"; children: ReactNode }) {
  const cls = tipo === "rojo"
    ? "bg-rojo/[0.06] border-rojo/20"
    : "bg-amarillo/[0.06] border-amarillo/20";
  return (
    <div className={`mt-2.5 flex items-start gap-2.5 rounded-xl2 border p-3 text-[13px] ${cls}`}>
      <span className="text-lg leading-none">{tipo === "rojo" ? "🔴" : "🟡"}</span>
      <div>{children}</div>
    </div>
  );
}

export { semText };
