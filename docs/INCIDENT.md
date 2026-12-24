# Que faire si un hébergeur est piraté

Procédure pas à pas quand alwaysdata, Vercel ou GitHub annonce une intrusion, ou quand un
secret a fuité. Elle vient de l'incident alwaysdata du 15/12/2026 (section 7).

Compter environ 30 minutes, dont quelques minutes de coupure de l'API. Le détail de chaque
secret est dans `docs/SECURITE.md` section 3, l'installation dans `docs/DEPLOIEMENT.md`.

`<compte>` est le nom du compte alwaysdata, `<url-vercel>` l'adresse du frontend.

**Règles**
- Ne jamais coller un secret dans un ticket, un commit, une conversation ou une capture.
- Ce dépôt est public : ne pas y écrire quels secrets restent à changer.
- Aller sur le site de l'hébergeur en tapant l'adresse, jamais par le lien d'un e-mail : une
  fuite est souvent suivie de faux messages.

---

## 1. Vérifier l'alerte et trier

1. Retrouver l'annonce sur le site officiel de l'hébergeur (bulletin, page de statut, section
   Activité de l'espace client alwaysdata).
2. Noter la période de l'attaque et ce qui a été exposé.
3. Tout secret stocké en clair chez cet hébergeur est considéré comme volé.

| Hébergeur touché | À changer tout de suite | Ensuite |
|---|---|---|
| alwaysdata | Mots de passe et 2FA du compte, jeton API, mot de passe SSH, puis `DB_PASSWORD` (`_app`), `API_KEY`, `APP_KEY` | `_owner`, `_ro`, clé SSH de déploiement |
| Vercel | Mot de passe et 2FA du compte, `NUXT_API_KEY` (et `API_KEY`, même valeur), `NUXT_BASIC_AUTH_*` | Accès GitHub de Vercel |
| GitHub | Mot de passe, 2FA et sessions du compte, clé SSH de déploiement, jeton API alwaysdata, `DB_OWNER_PASSWORD`, `APP_OWNER_PASSWORD` | Historique des runs et des commits |

La suite décrit le cas alwaysdata, le plus complet.

## 2. Reprendre la main sur le compte (sans coupure)

Interface : <https://admin.alwaysdata.com>. Il y a **deux connexions différentes** : le profil
principal, et le profil dédié au déploiement (permission "Sites" seule). Ouvrir le second dans
une fenêtre privée.

1. **Les deux profils** : Espace client > Profil, section Authentification. Changer le mot de
   passe (l'ancien est demandé) et vérifier que la 2FA est active.
2. **Profil principal** : Accès distant > SSH/SFTP, ouvrir l'utilisateur SSH, changer le mot de
   passe et cocher la connexion par mot de passe, le temps de la procédure.
3. **Clés SSH autorisées** : une seule ligne attendue, qui finit par `deploy-lfdc`.

   ```bash
   ssh -o PubkeyAuthentication=no <compte>@ssh-<compte>.alwaysdata.net 'cat ~/.ssh/authorized_keys'
   ```

   Une clé inconnue : la supprimer et traiter le serveur comme compromis (section 5). Ne pas
   répéter les connexions en échec, alwaysdata bloque l'IP après une dizaine d'essais.
4. **Profil de déploiement** : Profil > Jetons, copier le jeton ou en créer un (IP vide), puis
   supprimer l'ancien. alwaysdata peut l'avoir déjà remplacé d'office : le workflow échoue
   alors en 401 à l'étape "Restart site".
5. **Enregistrer le jeton dans GitHub** (saisie masquée) :

   ```bash
   gh secret set ALWAYSDATA_API_TOKEN --env production
   ```

Tester le jeton (`200` attendu, `401` : mauvaise valeur ou ancien jeton) :

```bash
# bash ; en fish, remplacer la première ligne par : read -s -P "Jeton : " TOKEN
read -rs TOKEN
printf 'user = "%s account=<compte>:"\n' "$TOKEN" \
  | curl -s -o /dev/null -w '%{http_code}\n' --basic -K - https://api.alwaysdata.com/v1/site/
```

## 3. Changer les secrets de l'application (coupure de quelques minutes)

À faire d'une traite : l'API est coupée entre les étapes 2 et 5.

1. **Générer** les valeurs et les ranger dans le gestionnaire de mots de passe :

   ```bash
   openssl rand -hex 32   # DB_PASSWORD (compte _app)
   openssl rand -hex 32   # API_KEY
   openssl rand -hex 16   # APP_KEY
   ```

2. **alwaysdata, Bases de données > PostgreSQL > Utilisateurs** : ouvrir `<compte>_app`, changer
   le mot de passe, ne pas toucher aux droits.
3. **alwaysdata, Web > Sites, variables d'environnement du site** : remplacer `DB_PASSWORD`,
   `API_KEY` et `APP_KEY`, garder les autres lignes. Les secrets du backend sont là, il n'y a
   pas de fichier `.env` sur le serveur.
4. **Vercel, Settings > Environment Variables** : `NUXT_API_KEY` = la nouvelle `API_KEY`.
5. **Vercel, Deployments** : menu `...` du dernier déploiement Production, puis Redeploy. Sans
   cela, l'ancienne valeur reste utilisée.
6. **Relancer le déploiement du backend**, même si `/health` est vert :

   ```bash
   gh workflow run deploy-backend.yml --ref main
   gh run watch
   ```

   Changer un mot de passe dans l'interface peut réinitialiser les droits d'écriture de `_app`,
   et `/health` ne teste que la lecture. Le run rejoue `grants.sql` et remet une release propre.

Changer `APP_KEY` déconnecte tous les comptes (sessions de l'étape 24) : c'est voulu.

## 4. Vérifier

| Contrôle | Commande ou action | Attendu |
|---|---|---|
| Backend et base | `curl -i https://<compte>.alwaysdata.net/health` | `200` |
| Clé exigée | `curl -i https://<compte>.alwaysdata.net/api/genres` | `401` |
| Même `API_KEY` des deux côtés | `curl -s -o /dev/null -w '%{http_code}\n' -u <basic-auth-user> https://<url-vercel>/api/genres` | `200` jusqu'à l'étape 24 ; ensuite, se connecter sur le site |
| Écriture | +1 chapitre sur un webtoon, puis recharger la page | La valeur reste |

L'identifiant demandé par `curl -u` est celui de la Basic Auth Vercel, pas un compte de base.
Ces contrôles passent aussi avec les anciennes valeurs : ils ne prouvent pas la rotation.

## 5. Chercher des traces

Fichiers créés ou modifiés pendant l'attaque (dates à adapter) :

```bash
ssh <compte>@ssh-<compte>.alwaysdata.net \
  'find ~ -type f -newermt "AAAA-MM-JJ HH:MM" ! -newermt "AAAA-MM-JJ HH:MM" -not -path "*/admin/logs/*"'
```

Regarder aussi les tâches planifiées dans l'interface. Une liste vide ne prouve pas tout, une
date de fichier se falsifie.

Lignes insérées et supprimées par table, en lecture seule :

```bash
ssh -t <compte>@ssh-<compte>.alwaysdata.net \
  'psql -h postgresql-<compte>.alwaysdata.net -U <compte>_app -d <compte>_lfdc -c "SELECT relname, n_live_tup, n_tup_ins, n_tup_del FROM pg_stat_user_tables ORDER BY relname"'
```

Des suppressions inexpliquées : restaurer vite, alwaysdata ne garde les sauvegardes que 3 jours.

## 6. Refermer

1. Changer les secrets de la colonne "Ensuite" de la section 1 (`docs/SECURITE.md` section 3).
2. Accès distant > SSH/SFTP : décocher la connexion par mot de passe. La liste doit afficher
   "Mot de passe inactif". Les déploiements passent par la clé et continuent de marcher.
3. Si d'autres personnes ont un compte sur l'instance et que leurs données ont pu être
   exposées : les prévenir et vérifier les obligations RGPD (<https://www.cnil.fr>).
4. Ajouter une ligne à la section 7, sans détail exploitable.

## 7. Incidents passés

| Date | Hébergeur | Résumé | Source |
|---|---|---|---|
| 15/12/2026 | alwaysdata | Intrusion du 15 au 16/12, secrets extraits des serveurs. Jetons API remplacés d'office le 17/12, trois déploiements en échec le 18/12. Remise en service le 24/12, aucune perte de données constatée | [Bulletin](https://help.alwaysdata.com/fr/blog/2026-12-18-security-bulletin-december-15-intrusion/) |
