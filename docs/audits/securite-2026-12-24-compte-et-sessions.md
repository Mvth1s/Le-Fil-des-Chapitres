# Audit de sécurité - compte et sessions (étapes 26 et 27)

- Date : 2026-12-24
- Branche : `feature/compte-et-securite`
- Méthode : grille d'`auditeur-securite`, appliquée par l'assistant qui a écrit le code, sans
  sous-agent séparé. gitleaks n'a pas été lancé en local : il tourne dans la CI, bloquante.

## Constats

| Point | Statut | Fichier | Détail |
|---|---|---|---|
| Mot de passe redemandé, essais limités | Conforme | `backend/app/controllers/account_controller.ts` | 5 échecs puis `429`, testé |
| Suppression d'un autre compte | Conforme | idem | L'id vient de la session, jamais de la requête |
| Suppression du dernier administrateur | Conforme | idem | `409` pour tout administrateur |
| Effacement complet | Conforme | `backend/tests/functional/account.spec.ts` | Vérifié en SQL sur sept tables ; l'autre compte est intact |
| Déconnexion | Corrigé pendant l'étape | `backend/app/services/user_session.ts` | La date de connexion gardée en session laissait une ligne sans compte après la déconnexion ; la session est désormais vidée |
| Journal | Conforme | `backend/app/services/auth_log.ts` | Ni identifiant saisi, ni e-mail, ni jeton ; adresse tronquée |
| CSRF | Accepté | `frontend/server/utils/cross-site.ts` | Trois barrières sans jeton, `docs/SECURITE.md` 2.9 |
| SQL | Conforme | `backend/app` | Aucune interpolation dans `rawQuery` ; paramètres liés |
| Injection HTML | Conforme | `frontend/app` | Aucun `v-html` |
| Dépendances | Mineur | `package-lock.json` | Backend : 0 faille. Frontend : 9 modérées, sous le seuil bloquant de la CI |

## Verdict

Aucun point bloquant dans le code. Deux réglages hors dépôt restent à faire par Mvth1s : la
durée du journal chez alwaysdata et le choix concernant l'offre Hobby de Vercel
(`docs/SECURITE.md` 2.9).
