<script setup lang="ts">
import { version } from '../../package.json'

// Sans session, Ma liste et Statistiques menent a la connexion.
const SITE_LINKS = [
  { to: '/', label: 'Accueil' },
  { to: '/catalogue', label: 'Catalogue' },
  { to: '/liste', label: 'Ma liste' },
  { to: '/statistiques', label: 'Statistiques' },
]
// Credits demandes par MangaUpdates et MangaDex. Noms sans logo : un logo est
// une marque, a n'afficher qu'avec l'accord du site.
const DATA_SOURCES = [
  { name: 'MangaUpdates', url: 'https://www.mangaupdates.com', role: 'Titres, genres, couvertures, chapitres' },
  { name: 'MangaDex', url: 'https://mangadex.org', role: 'Résumés, titres, chapitres traduits' },
  { name: 'WEBTOON', url: 'https://www.webtoons.com', role: 'Chapitres des séries officielles' },
]
const REPOSITORY = 'https://github.com/Mvth1s/Le-Fil-des-Chapitres'
</script>

<template>
  <footer class="footer">
    <div class="footer__inner">
      <div class="footer__about">
        <p class="footer__brand">
          <img src="/logo-icon.png" alt="" width="48" height="42">
          {{ t('Le Fil des Chapitres') }}
        </p>
        <p>{{ t('Le carnet de lecture de tes webtoons : ce que tu lis, où tu en es, ce qui vient de sortir.') }}</p>
        <p>{{ t('Gratuit, sans publicité ni pistage.') }}</p>
        <a :href="REPOSITORY" target="_blank" rel="noopener noreferrer" class="footer__code">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16" />
          </svg>
          {{ t('Code source sur GitHub') }}
        </a>
      </div>

      <nav aria-labelledby="footer-site">
        <h2 id="footer-site">{{ t('Le site') }}</h2>
        <ul>
          <li v-for="link in SITE_LINKS" :key="link.to">
            <NuxtLink :to="link.to">{{ t(link.label) }}</NuxtLink>
          </li>
        </ul>
      </nav>

      <section aria-labelledby="footer-sources">
        <h2 id="footer-sources">{{ t('Sources des fiches') }}</h2>
        <ul>
          <li v-for="source in DATA_SOURCES" :key="source.name">
            <a :href="source.url" target="_blank" rel="noopener noreferrer">{{ source.name }}</a>
            <span>{{ t(source.role) }}</span>
          </li>
        </ul>
      </section>

      <nav aria-labelledby="footer-legal">
        <h2 id="footer-legal">{{ t('Informations légales') }}</h2>
        <ul>
          <li v-for="page in LEGAL_PAGES" :key="page.to">
            <NuxtLink :to="page.to">{{ t(page.label) }}</NuxtLink>
          </li>
          <li><NuxtLink to="/mentions-legales#signalement">{{ t('Signaler un contenu') }}</NuxtLink></li>
          <li><a :href="`mailto:${CONTACT_EMAIL}`">{{ t('Contact') }}</a></li>
        </ul>
      </nav>
    </div>

    <p class="footer__end">
      {{ t('Un projet de Mvth1s, version {0}. Les œuvres et leurs couvertures appartiennent à leurs auteurs et éditeurs.', [version]) }}
    </p>
  </footer>
</template>

<style scoped>
.footer {
  font-size: var(--fs-small);
  line-height: var(--lh-body);
  color: var(--color-text-soft);
  background-color: var(--color-bg-sunken);
  border-top: 1px solid var(--color-border);
}

.footer__inner {
  display: grid;
  grid-template-columns: 1.6fr 0.8fr 1.4fr 1.1fr;
  gap: var(--space-6);
  max-width: 1200px;
  margin: 0 auto;
  padding: var(--space-7) 28px var(--space-6);
}

.footer p {
  margin: 0;
}

.footer__about {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-3);
}

.footer .footer__brand {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  font-family: var(--font-display);
  font-size: 1.625rem;
  font-weight: 700;
  line-height: var(--lh-tight);
  color: var(--color-text);
}

.footer h2 {
  margin: 0 0 var(--space-2);
  font-size: 1.0625rem;
  color: var(--color-text);
}

.footer ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.footer li a,
.footer__code {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-height: 40px;
}

.footer li span {
  display: block;
  margin: calc(-1 * var(--space-2)) 0 var(--space-2);
}

.footer a {
  color: var(--color-text);
  text-decoration-color: var(--color-accent);
  text-underline-offset: var(--space-1);
}

.footer .footer__end {
  padding: var(--space-4) 28px var(--space-5);
  text-align: center;
  border-top: 1px solid var(--color-border);
}

@media (max-width: 1023px) {
  .footer__inner {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 559px) {
  .footer__inner {
    grid-template-columns: minmax(0, 1fr);
    padding: var(--space-6) var(--space-4);
  }
}
</style>
