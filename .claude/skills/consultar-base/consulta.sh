#!/usr/bin/env bash
# Ejecuta una consulta de consultas.sql (solo lectura).
#   consulta.sh <nombre> [var=valor …]          contra DATABASE_URL de .env
#   NUBE=1 consulta.sh <nombre> [var=valor …]   contra Supabase (con-supabase.sh)
# Ejemplo: consulta.sh conversacion conv=630282a3-…
#
# Clínicas de verdad (PL-09): si el negocio tiene contrato firmado, los chats no
# se enseñan aquí (sale con código 3) y las demás consultas tapan los datos.
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RAIZ="$(cd "$DIR/../../.." && pwd)"
NOMBRE="${1:?Uso: consulta.sh <nombre> [var=valor …]}"; shift
SQL="$(awk -v n="-- @$NOMBRE " 'index($0,n)==1{p=1;next} /^-- @/{p=0} p' "$DIR/consultas.sql")"
[ -n "$SQL" ] || { echo "No existe la consulta '$NOMBRE'. Hay: $(grep -o '^-- @[a-z_]*' "$DIR/consultas.sql" | sed 's/-- @//' | tr '\n' ' ')" >&2; exit 1; }
VARS=(-v negocio=estetica-aurora)
for a in "$@"; do VARS+=(-v "$a"); done
# psql solo sustituye :variables leyendo de un archivo o de stdin, no con -c.
# Solo lectura: no puede escribir aunque la consulta lo intentara. Va en la
# TRANSACCIÓN, nunca con `set` en la sesión: el pooler de la nube reutiliza la
# conexión y el siguiente cliente (la web publicada) no podría escribir (23/12/2026).
SQL="begin transaction read only;
$SQL
rollback;"
correr() {
  if [ "${NUBE:-}" = "1" ]; then
    "$RAIZ/scripts/con-supabase.sh" psql -X -q -v ON_ERROR_STOP=1 "${VARS[@]}" "$@" -f -
  else
    psql "${DATABASE_URL:-$(sed -n 's/^DATABASE_URL=//p' "$RAIZ/.env" | tail -n 1)}" -X -q -v ON_ERROR_STOP=1 "${VARS[@]}" "$@" -f -
  fi
}

# PL-09: el chat de una clínica solo se lee con el comando que lo apunta y lo
# tapa. to_jsonb: vale también en una base sin esa columna todavía.
if [ "$NOMBRE" = conversacion ] || [ "$NOMBRE" = resultados ]; then
  CLINICA="$(printf "%s\n" "begin transaction read only;
select 'si' from public.conversations v join public.businesses b on b.id = v.business_id
 where v.id = :'conv' and to_jsonb(b)->>'contrato_firmado_el' is not null;
rollback;" | correr -At)"
  if [ -n "$CLINICA" ]; then
    COMANDO='npm run conversacion -- --conv <id> --motivo "<motivo>"'
    [ "${NUBE:-}" = "1" ] && COMANDO="./scripts/con-supabase.sh $COMANDO"
    cat >&2 <<FIN
Es una clínica de verdad (tiene contrato firmado): sus chats no se leen aquí (PL-09).
Solo si Mariana pidió mirar una incidencia concreta:
  $COMANDO
Queda apuntado en el registro que ve la clínica y salen tapados los datos de la clienta.
FIN
    exit 3
  fi
fi

printf "%s\n" "$SQL" | correr
