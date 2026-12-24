#!/usr/bin/env bash
# Envoie un message sur un salon Discord : WEBHOOK (secret), TITLE, COLOR
# (decimal), LINK facultatif ; texte du message sur l'entree standard.
#
# Sans webhook configure, ne fait rien. Un envoi rate ne fait jamais echouer
# le job : la notification n'est pas le travail. L'adresse du webhook vaut mot
# de passe : lue par curl sur l'entree standard, jamais en argument.
# allowed_mentions vide : un titre de PR ne peut notifier personne.
set -uo pipefail

if [ -z "${WEBHOOK:-}" ]; then
  echo "webhook Discord non configure, message ignore"
  exit 0
fi
if ! [[ "$WEBHOOK" =~ ^https://(ptb\.|canary\.)?discord(app)?\.com/api/webhooks/[0-9]+/[A-Za-z0-9_-]+$ ]]; then
  echo "::warning::adresse de webhook Discord inattendue, message ignore"
  exit 0
fi

body=$(mktemp)
trap 'rm -f "$body"' EXIT
# Limites Discord : 256 caracteres pour le titre, 4096 pour le texte.
jq -Rs --arg title "$TITLE" --arg link "${LINK:-}" --argjson color "$COLOR" '{
  allowed_mentions: { parse: [] },
  embeds: [
    { title: $title[:250], description: .[:4000], color: $color }
    + (if $link == "" then {} else { url: $link } end)
  ]
}' > "$body"
printf 'url = "%s"\n' "$WEBHOOK" \
  | curl -fsS --max-time 20 --retry 2 -o /dev/null -H 'Content-Type: application/json' \
    --data-binary "@$body" -K - \
  || echo "::warning::envoi Discord en echec"
exit 0
