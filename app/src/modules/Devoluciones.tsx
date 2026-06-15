import { articulosDevueltos, fmtNum } from "../data/api";
import { Panel, SectionTitle, Alerta } from "../components/ui";

function colorTasa(t: number): string {
  if (t >= 20) return "text-rojo";
  if (t >= 10) return "text-amarillo";
  return "text-muted";
}

export default function Devoluciones({ sucursalId }: { sucursalId?: number }) {
  const arts = articulosDevueltos(sucursalId);
  const totalDev = arts.reduce((s, a) => s + a.devueltos, 0);
  // ranking por TASA con volumen significativo (evita ruido de artículos de pocas unidades)
  const porTasa = [...arts].filter((a) => a.vendidos >= 15 && a.devueltos >= 4).sort((a, b) => b.tasa - a.tasa).slice(0, 6);

  return (
    <section>
      <SectionTitle sub="Período abril–junio · qué artículos se devuelven más (para analizar el por qué)">
        Artículos devueltos
      </SectionTitle>

      <Alerta tipo="amarillo">
        <b>Cómo leerlo:</b> "Devueltos" son unidades con Nota de Crédito; la <b>tasa</b> = devueltos ÷ vendidos.
        Una tasa alta (🔴 ≥20%) suele indicar un problema de <b>talle, calce o calidad</b>. Período completo (abr–jun);
        responde al filtro de sucursal.
      </Alerta>

      {porTasa.length > 0 && (
        <Panel title="⚠️ Mayor tasa de devolución" hint="Artículos con ≥3 devoluciones, ordenados por tasa — candidatos a revisar">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {porTasa.map((a) => (
              <div key={a.codigo} className="rounded-xl2 bg-bg p-3">
                <div className="text-[13px] font-semibold leading-tight">{a.descripcion}</div>
                <div className="text-[11px] text-muted">{a.codigo}</div>
                <div className={`mt-1 text-[20px] font-semibold tracking-tight ${colorTasa(a.tasa)}`}>{a.tasa.toFixed(0)}%</div>
                <div className="text-[11px] text-muted">{a.devueltos} dev. / {a.vendidos} vend.</div>
              </div>
            ))}
          </div>
        </Panel>
      )}

      <Panel title="Todos los artículos devueltos" hint={`${arts.length} artículos · ${fmtNum(totalDev)} unidades devueltas`}>
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-[11px] uppercase tracking-wide text-muted">
                <th className="border-b border-line py-2.5 pr-2 text-left font-semibold">Artículo</th>
                <th className="border-b border-line px-2 py-2.5 text-right font-semibold">Devueltos</th>
                <th className="border-b border-line px-2 py-2.5 text-right font-semibold">Vendidos</th>
                <th className="border-b border-line py-2.5 pl-2 text-right font-semibold">Tasa dev.</th>
              </tr>
            </thead>
            <tbody>
              {arts.slice(0, 60).map((a) => (
                <tr key={a.codigo}>
                  <td className="border-b border-line py-2.5 pr-2 text-left">
                    <div className="font-medium leading-tight">{a.descripcion}</div>
                    <div className="text-[11px] text-muted">{a.codigo}</div>
                  </td>
                  <td className="border-b border-line px-2 py-2.5 text-right font-semibold">{a.devueltos}</td>
                  <td className="border-b border-line px-2 py-2.5 text-right text-muted">{a.vendidos}</td>
                  <td className={`border-b border-line py-2.5 pl-2 text-right font-semibold ${colorTasa(a.tasa)}`}>{a.tasa.toFixed(0)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </section>
  );
}
