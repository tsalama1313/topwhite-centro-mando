// ============================================================================
// Extracción automatizada de VENTAS desde el ERP Ninox Net (Top White)
// Centro de Mando · Módulo 1
//
// CÓMO USARLO (hoy, sin API key de admin):
//   1. Abrir y loguearse en https://topwhite.ninox.com.ar
//   2. Entrar a Ventas → Comprobantes (carga la tabla y jQuery/DataTables).
//   3. Abrir la consola del navegador (F12) y pegar este archivo entero.
//   4. Ajustar DESDE/HASTA abajo y ejecutar  await extraerVentas("25/05/2026","07/06/2026").
//   5. Copia el JSON que imprime (o se descarga) → es el dataset de ventas reales.
//
// LÓGICA DE NEGOCIO (corregida):
//   ventas  = campo `total` de la respuesta  = VENDIDO NETO del ERP.
//             NO se suman las facturas a mano (los cambios NC+Factura inflarían la venta).
//   tickets = comprobantes que NO son NC.
//   unidades= campo `cantidad`.
// ============================================================================

const ERP_VENTAS_ENDPOINT = "/Venta/jsGetPagedVentas";

// ERP sucursalId -> sucursal_id de la app (las 4 retail)
const SUCURSALES = { 8: 1, 7: 2, 5: 3, 4: 4 }; // Lomitas, Palermo, Armenia, Villa del Parque

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function rangoDias(desde, hasta) {
  // desde/hasta en "DD/MM/YYYY" -> lista de fechas "DD/MM/YYYY"
  const p = (s) => { const [d, m, y] = s.split("/").map(Number); return new Date(y, m - 1, d); };
  const out = [];
  for (let dt = p(desde); dt <= p(hasta); dt.setDate(dt.getDate() + 1)) {
    out.push(`${String(dt.getDate()).padStart(2, "0")}/${String(dt.getMonth() + 1).padStart(2, "0")}/${dt.getFullYear()}`);
  }
  return out;
}

async function extraerVentas(desde, hasta) {
  const $ = window.jQuery;
  const base = $(".dataTable").first().DataTable().ajax.params(); // toma columnas válidas de la página
  const dias = rangoDias(desde, hasta);
  const out = [], errores = [];
  let draw = 20000;

  for (const erp of Object.keys(SUCURSALES).map(Number)) {
    for (const fecha of dias) {
      let ok = false;
      for (let intento = 0; intento < 3 && !ok; intento++) {
        try {
          const p = Object.assign({}, base);
          p.length = 100000; p.start = 0; p.draw = draw++;
          p.filtro = JSON.stringify({ desde: fecha, hasta: fecha, sucursal: String(erp) });
          const r = await fetch(`${ERP_VENTAS_ENDPOINT}?${$.param(p)}`, {
            headers: { "X-Requested-With": "XMLHttpRequest" }, credentials: "include",
          });
          if (r.status === 409) { await sleep(450); continue; } // throttle del server
          const j = JSON.parse(await r.text());
          let tickets = 0;
          for (const row of j.data || []) if (!(row[3] || "").trim().startsWith("NC")) tickets++;
          out.push({
            sucursal_id: SUCURSALES[erp],
            fecha: fecha.split("/").reverse().join("-"), // -> YYYY-MM-DD
            ventas: Math.round(j.total || 0),  // <-- NETO del ERP
            tickets,
            unidades: j.cantidad || 0,
          });
          ok = true;
        } catch (e) { await sleep(350); }
      }
      if (!ok) errores.push({ erp, fecha });
      await sleep(150); // entre llamadas, para no gatillar 409
    }
  }

  const json = JSON.stringify({ desde, hasta, errores, ventas: out }, null, 1);
  console.log(json);
  // descarga opcional
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  a.download = `ventas_${desde.replace(/\//g, "-")}_a_${hasta.replace(/\//g, "-")}.json`;
  a.click();
  return out;
}

// Ejecutar (ajustar fechas):
// await extraerVentas("25/05/2026", "07/06/2026");
