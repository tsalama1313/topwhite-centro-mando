import { useState, useEffect } from "react";
import { sucursales, resolverRango, cargarDatos, datosHasta, fmtFecha } from "./data/api";
import { DateFilter, type RangoSel } from "./components/DateFilter";
import Resumen from "./modules/Resumen";
import Sucursales from "./modules/Sucursales";
import Vendedores from "./modules/Vendedores";
import Horarios from "./modules/Horarios";
import Categorias from "./modules/Categorias";
import Devoluciones from "./modules/Devoluciones";
import Medios from "./modules/Medios";
import Trafico from "./modules/Trafico";

type Tab = "resumen" | "sucursales" | "vendedores" | "horarios" | "categorias" | "devoluciones" | "medios" | "trafico";

const TABS: { id: Tab; ico: string; label: string }[] = [
  { id: "resumen", ico: "📊", label: "KPI" },
  { id: "sucursales", ico: "🏪", label: "Sucursales" },
  { id: "vendedores", ico: "🏆", label: "Vendedores" },
  { id: "horarios", ico: "🕐", label: "Horarios" },
  { id: "categorias", ico: "🏷️", label: "Categorías" },
  { id: "devoluciones", ico: "↩️", label: "Devol." },
  { id: "medios", ico: "💳", label: "Medios" },
  { id: "trafico", ico: "🚶‍♀️", label: "Tráfico" },
];

export default function App() {
  const [tab, setTab] = useState<Tab>("resumen");
  const [suc, setSuc] = useState<number | undefined>(undefined);
  const [rangoSel, setRangoSel] = useState<RangoSel>({
    preset: "mes_actual",
    custom: { desde: "", hasta: "" },
  });
  const [estado, setEstado] = useState<"cargando" | "listo" | "error">("cargando");

  useEffect(() => {
    cargarDatos().then(() => setEstado("listo")).catch((e) => {
      console.error("Error cargando datos:", e);
      setEstado("error");
    });
  }, []);

  if (estado !== "listo") {
    return (
      <div className="grid min-h-full place-items-center p-8 text-center">
        <div>
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-2 border-line border-t-brand" />
          <div className="text-sm text-muted">
            {estado === "error" ? "No se pudieron cargar los datos. Reintentá en unos segundos." : "Cargando datos…"}
          </div>
        </div>
      </div>
    );
  }

  const sucs = sucursales();
  const rango = resolverRango(rangoSel.preset, rangoSel.custom);

  return (
    <div className="min-h-full pb-[78px]">
      <header className="sticky top-0 z-20 border-b border-line bg-white/80 px-4 py-3 backdrop-blur-xl">
        <div className="flex items-center gap-2.5">
          <div className="grid h-[34px] w-[34px] place-items-center rounded-[10px] bg-gradient-to-br from-brand to-brand2 text-[15px] font-bold text-white shadow-soft">
            TW
          </div>
          <div>
            <h1 className="text-[17px] font-semibold tracking-tight">Centro de Mando</h1>
            <small className="text-[11px] text-muted">Top White · datos al {fmtFecha(datosHasta())}</small>
          </div>
        </div>

        {/* Filtro de fecha (aplica a las 3 hojas) */}
        <div className="mt-3">
          <DateFilter value={rangoSel} onChange={setRangoSel} />
        </div>

        {/* Filtro de sucursal */}
        <div className="mt-2 flex gap-2 overflow-x-auto pb-0.5">
          <Chip activo={suc === undefined} onClick={() => setSuc(undefined)}>Todas</Chip>
          {sucs.map((s) => (
            <Chip key={s.id} activo={suc === s.id} onClick={() => setSuc(s.id)}>{s.nombre}</Chip>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-[1100px] p-4">
        {tab === "resumen" && <Resumen rango={rango} presetId={rangoSel.preset} sucursalId={suc} />}
        {tab === "sucursales" && <Sucursales rango={rango} />}
        {tab === "vendedores" && <Vendedores sucursalId={suc} />}
        {tab === "horarios" && <Horarios rango={rango} sucursalId={suc} />}
        {tab === "categorias" && <Categorias />}
        {tab === "devoluciones" && <Devoluciones sucursalId={suc} />}
        {tab === "medios" && <Medios rango={rango} sucursalId={suc} />}
        {tab === "trafico" && <Trafico rango={rango} sucursalId={suc} />}
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-30 flex justify-start overflow-x-auto border-t border-line bg-white/80 px-1 pb-[calc(8px+env(safe-area-inset-bottom))] pt-2 backdrop-blur-xl sm:justify-around">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex flex-none basis-[12.5%] flex-col items-center gap-0.5 p-0.5 text-[9px] font-medium ${
              tab === t.id ? "text-brand" : "text-muted"
            }`}
            style={{ minWidth: 58 }}
          >
            <span className="text-lg leading-none">{t.ico}</span>
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  );
}

function Chip({ activo, onClick, children }: { activo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`flex-none whitespace-nowrap rounded-full border px-3 py-1.5 text-[13px] ${
        activo ? "border-brand bg-brand font-bold text-[#1a1a1a]" : "border-line bg-panel2 text-txt"
      }`}
    >
      {children}
    </button>
  );
}
