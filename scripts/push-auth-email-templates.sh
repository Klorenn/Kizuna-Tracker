#!/usr/bin/env bash
# Uploads the Spanish auth email subjects and templates in supabase/templates/ to the
# production Supabase project via the Management API. Only mailer subjects/templates are
# sent, so SMTP and every other auth setting stay as they are.
# Token: a Supabase personal access token in ~/.supabase-token (chmod 600). It is never printed.
set -euo pipefail

REF="${SUPABASE_PROJECT_REF:-xhjgybtyfkfixkrzlfmx}"
DIR="$(cd "$(dirname "$0")/.." && pwd)/supabase/templates"
TOKEN_FILE="${SUPABASE_TOKEN_FILE:-$HOME/.supabase-token}"

[ -r "$TOKEN_FILE" ] || { echo "Missing $TOKEN_FILE (create it with your sbp_ token, chmod 600)"; exit 1; }
TOKEN="$(tr -d '[:space:]' < "$TOKEN_FILE")"

payload="$(jq -n \
  --rawfile recovery "$DIR/recovery.html" \
  --rawfile confirmation "$DIR/confirmation.html" \
  --rawfile magic "$DIR/magic_link.html" \
  --rawfile change "$DIR/email_change.html" \
  '{
    mailer_subjects_recovery: "Recupera tu contraseña de Kizuna",
    mailer_templates_recovery_content: $recovery,
    mailer_subjects_confirmation: "Confirma tu correo en Kizuna",
    mailer_templates_confirmation_content: $confirmation,
    mailer_subjects_magic_link: "Tu enlace para entrar a Kizuna",
    mailer_templates_magic_link_content: $magic,
    mailer_subjects_email_change: "Confirma tu nuevo correo en Kizuna",
    mailer_templates_email_change_content: $change
  }')"

out="$(mktemp)"
status="$(curl -s -o "$out" -w '%{http_code}' -X PATCH \
  "https://api.supabase.com/v1/projects/$REF/config/auth" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  --data "$payload")"

if [ "$status" = "200" ]; then
  jq '{mailer_subjects_recovery, mailer_subjects_confirmation, mailer_subjects_magic_link, mailer_subjects_email_change, smtp_host, smtp_admin_email}' "$out"
  echo "OK: templates updated"
else
  echo "Failed with HTTP $status"; jq -r '.message // .' "$out" 2>/dev/null | head -5
  rm -f "$out"; exit 1
fi
rm -f "$out"
