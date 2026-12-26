#!/usr/bin/env bash
# Decide quels jobs de ci.yml sont utiles, d'apres les fichiers modifies.
#
# Entree standard : sortie de `git diff --name-status --no-renames`.
# Sortie : backend, frontend et e2e a true ou false, au format GITHUB_OUTPUT.
#
# Essai en local :
#   git diff --name-status --no-renames origin/dev | .github/scripts/changed-parts.sh
set -euo pipefail

backend=false frontend=false e2e=false

while IFS=$'\t' read -r status path; do
  case "$path" in
    # tests/pwa/manifest.spec.ts verifie la taille de ces images.
    frontend/public/icons/*) frontend=true; continue ;;
    # Documentation, et fichiers que la CI n'utilise pas.
    *.md | */Dockerfile | */.dockerignore | */.env.example) continue ;;
    # Image ajoutee ou modifiee : rien a tester. Supprimee : une page peut
    # encore l'afficher, elle suit donc les regles du code plus bas.
    *.png | *.jpg | *.jpeg | *.webp | *.gif | *.ico | *.svg)
      [ "$status" = D ] || continue ;;
  esac

  case "$path" in
    # La CI elle-meme, et les fichiers lus par les tests de l'autre cote
    # (password_rules, i18n.spec.ts) : tout relancer.
    .github/workflows/ci.yml | .github/scripts/changed-parts.sh | \
      */password_rules.ts | \
      backend/app/validators/french_messages.ts | \
      backend/database/seeders/genre_seeder.ts)
      backend=true frontend=true e2e=true ;;
    # Tests d'un seul cote : le site ne change pas, pas de bout en bout.
    backend/tests/*) backend=true ;;
    frontend/tests/*) frontend=true ;;
    backend/* | docker/postgres/*) backend=true e2e=true ;;
    frontend/*) frontend=true e2e=true ;;
  esac
done

printf 'backend=%s\nfrontend=%s\ne2e=%s\n' "$backend" "$frontend" "$e2e"
