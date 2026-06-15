#!/bin/bash
# Actualización diaria automática del Centro de Mando (corre 8am vía launchd).
# 1) Re-ingesta ventas (ERP) + tráfico (Vemco) de los últimos días YA CERRADOS
#    a Supabase (UPSERT idempotente → corrige cualquier día parcial).
# 2) Escribe el resumen del día anterior en informe-diario.txt.
PROJ="/Users/tomas/Desktop/CLAUDE.md/centro-de-mando"
NODE="/usr/local/bin/node"
LOG="$PROJ/ingesta/sync.log"
cd "$PROJ" || exit 1

echo "==================== $(date '+%Y-%m-%d %H:%M:%S') ====================" >> "$LOG"
# Reintenta el sync hasta 3 veces (cubre hipos de red transitorios)
RC=1
for intento in 1 2 3; do
  "$NODE" ingesta/sync-ventas.mjs 3 >> "$LOG" 2>&1
  RC=$?
  [ $RC -eq 0 ] && break
  echo "[run-diario] intento $intento falló (rc=$RC), reintento en 30s..." >> "$LOG"
  sleep 30
done
if [ $RC -ne 0 ]; then
  echo "[run-diario] ❌ sync falló tras 3 intentos (rc=$RC)" >> "$LOG"
  exit $RC
fi
# Medios de pago (cobros de caja por medio) de los últimos días. No es crítico:
# si falla, no aborta el día (las ventas/tráfico ya quedaron cargados arriba).
"$NODE" ingesta/sync-medios.mjs 3 >> "$LOG" 2>&1 || echo "[run-diario] ⚠️ sync-medios falló (no crítico)" >> "$LOG"
"$NODE" ingesta/resumen-diario.mjs >> "$LOG" 2>&1
echo "[run-diario] ✅ listo $(date '+%H:%M:%S')" >> "$LOG"
