# Pages légales

État au 25/12/2026, pour un site personnel, gratuit et sans publicité. Ce document n'est pas un avis d'avocat. À revoir avant toute publicité, tout paiement ou tout outil de mesure d'audience.

Trois pages depuis la 0.14.0 : Mentions légales (avec le signalement), Confidentialité (avec les cookies), Conditions d'utilisation. Les anciennes adresses `/cookies` et `/signalement` redirigent.

## Ce qui est obligatoire

| Page | Obligation | Texte | Source |
|---|---|---|---|
| Mentions légales | Oui. Un éditeur non professionnel peut rester sous pseudo s'il affiche nom et adresse de l'hébergeur, et s'il lui a donné sa vraie identité | LCEN, article 1-1, II (version issue de la loi du 21/05/2024) | [Légifrance, loi 2024-449, article 48](https://www.legifrance.gouv.fr/jorf/article_jo/JORFARTI000049563632), [explication d'un avocat, 22/04/2026](https://www.simonnetavocat.fr/mentions-legales-dun-site-internet-obligations-sanctions-et-modele/) |
| Confidentialité | Oui, dès qu'un compte existe | RGPD, article 13 | Texte du règlement |
| Cookies | Information recommandée, pas imposée, pour des cookies exemptés. Aucun accord à demander pour la connexion ou pour une langue choisie | Loi Informatique et Libertés, article 82 | [CNIL, question 18, 29/04/2026](https://www.cnil.fr/fr/cookies-et-autres-traceurs/regles/cookies/faq), [CNIL, que dit la loi, 29/09/2020](https://cnil.fr/fr/cookies-traceurs-que-dit-la-loi) |
| Conditions d'utilisation | Règles de modération à publier si le site est un hébergeur au sens européen | Règlement (UE) 2022/2065, article 14 | [Analyse du 04/08/2026](https://www.donneespersonnelles.fr/dsa-obligations-plateformes) |
| Signalement | Moyen électronique simple, accusé de réception, réponse motivée | Même règlement, articles 16 et 17 | Même analyse |

Hypothèse : le règlement européen sur les services numériques s'applique ici, car des membres ajoutent des fiches visibles de tous. La source ne traite pas des sites gratuits et non commerciaux. Les pages le respectent par prudence.

Pas de page Accessibilité : la déclaration vise les organismes publics et certaines entreprises, pas un site personnel ([cadre légal, info.gouv.fr](https://www.info.gouv.fr/accessibilite/loi-accessibilite-cadre-legal-et-obligations)).

## À faire par Mvth1s

- [ ] Vérifier que les comptes alwaysdata et Vercel portent sa vraie identité, son adresse et son téléphone. Sans cela, le pseudo n'est pas permis.
- [ ] Vérifier que l'adresse de contact reçoit bien les messages.
- [ ] Répondre à chaque signalement : réception, puis décision et raison.

## Quand mettre à jour

- Nouvelle donnée, durée ou société, nouveau cookie ou stockage : `confidentialite.vue`.
- Changement d'hébergeur : `mentions-legales.vue` et `confidentialite.vue`.
- Dans tous les cas : `LEGAL_UPDATED` dans `frontend/app/utils/legal.ts`.
