import { PRESETS, RANGO_DATOS, HOY, resolverRango, fmtFecha } from "../data/api";
import type { PresetId } from "../data/api";

export interface RangoSel {
  preset: PresetId;
  custom: { desde: string; hasta: string };
}

export function DateFilter({ value, onChange }: { value: RangoSel; onChange: (v: RangoSel) => void }) {
  const r = resolverRango(value.preset, value.custom);
  return (
    <div>
      <div className="flex gap-2 overflow-x-auto pb-0.5">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            onClick={() => onChange({ ...value, preset: p.id })}
            className={`flex-none whitespace-nowrap rounded-full border px-3 py-1.5 text-[13px] ${
              value.preset === p.id
                ? "border-brand bg-brand font-bold text-[#1a1a1a]"
                : "border-line bg-panel2 text-txt"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {value.preset === "personalizado" ? (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px]">
          <span className="text-muted">Del</span>
          <input
            type="date" value={value.custom.desde}
            min={RANGO_DATOS.desde} max={value.custom.hasta}
            onChange={(e) => onChange({ ...value, custom: { ...value.custom, desde: e.target.value } })}
            className="rounded-lg border border-line bg-panel px-2 py-1 text-txt [color-scheme:light]"
          />
          <span className="text-muted">al</span>
          <input
            type="date" value={value.custom.hasta}
            min={value.custom.desde} max={HOY}
            onChange={(e) => onChange({ ...value, custom: { ...value.custom, hasta: e.target.value } })}
            className="rounded-lg border border-line bg-panel px-2 py-1 text-txt [color-scheme:light]"
          />
        </div>
      ) : (
        <div className="mt-1.5 text-[11px] text-muted">
          {r.desde === r.hasta ? fmtFecha(r.desde) : `${fmtFecha(r.desde)} – ${fmtFecha(r.hasta)}`}
        </div>
      )}
    </div>
  );
}
