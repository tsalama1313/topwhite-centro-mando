#!/bin/bash
# Refresco INTRADÍA: trae las ventas/tráfico de HOY (parcial) a Supabase.
# Lo dispara launchd cada 15 min durante el horario comercial (10–22h).
PROJ="/Users/tomas/Desktop/CLAUDE.md/centro-de-mando"
NODE="/usr/local/bin/node"
LOG="$PROJ/ingesta/hoy.log"
cd "$PROJ" || exit 1
echo "---- $(date '+%Y-%m-%d %H:%M:%S') ----" >> "$LOG"
"$NODE" ingesta/sync-hoy.mjs >> "$LOG" 2>&1 || echo "[run-hoy] aviso: falló (ver arriba)" >> "$LOG"
# mantener el log corto (últimas 500 líneas)
tail -n 500 "$LOG" > "$LOG.tmp" && mv "$LOG.tmp" "$LOG"
