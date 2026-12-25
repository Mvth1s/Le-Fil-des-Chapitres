<script setup lang="ts">
// Editeur non professionnel : pseudo et hebergeurs (LCEN, article 1-1, II).
</script>

<template>
  <LegalPage :title="t('Mentions légales')" :intro="t('Qui fait le site, et qui l\'héberge.')">
    <section>
      <h2>{{ t('Éditeur') }}</h2>
      <p>
        {{ t("Le Fil des Chapitres est un site personnel, gratuit et sans publicité, édité à titre non professionnel par Mvth1s. Comme la loi le permet (article 1-1, II, de la loi du 21 juin 2004 pour la confiance dans l'économie numérique), son identité n'est pas affichée ici : ce sont les hébergeurs qui la détiennent.") }}
      </p>
      <p>
        {{ t('Contact, en français ou en anglais :') }} <a :href="`mailto:${CONTACT_EMAIL}`">{{ CONTACT_EMAIL }}</a>.
        {{ t('Cette adresse sert aussi de point de contact aux autorités.') }}
      </p>
    </section>

    <section>
      <h2>{{ t('Hébergeurs') }}</h2>
      <ul class="legal__items">
        <li>
          <h3>SARL alwaysdata</h3>
          <p>{{ t('Base de données, couvertures et serveur.') }}</p>
          <p>91 rue du Faubourg Saint-Honoré, 75008 Paris, France</p>
          <p><a href="tel:+33184162349">+33 1 84 16 23 49</a></p>
          <p><a href="https://www.alwaysdata.com" target="_blank" rel="noopener noreferrer">alwaysdata.com</a></p>
        </li>
        <li>
          <h3>Vercel Inc.</h3>
          <p>{{ t('Affichage des pages.') }}</p>
          <p>440 N Barranca Avenue #4133, Covina, CA 91723, {{ t('États-Unis') }}</p>
          <p><a href="mailto:privacy@vercel.com">privacy@vercel.com</a></p>
          <p><a href="https://vercel.com" target="_blank" rel="noopener noreferrer">vercel.com</a></p>
        </li>
      </ul>
    </section>

    <section>
      <h2>{{ t('Droits sur les contenus') }}</h2>
      <ul>
        <li>{{ t('Les titres, couvertures, résumés et personnages appartiennent à leurs auteurs et éditeurs. Ils servent ici à reconnaître une œuvre.') }}</li>
        <li>{{ t("Le site n'héberge aucun chapitre et n'est lié à aucun éditeur ni à aucune plateforme.") }}</li>
        <li>
          {{ t('Le code du site est libre (licence MIT) :') }}
          <a href="https://github.com/Mvth1s/Le-Fil-des-Chapitres" target="_blank" rel="noopener noreferrer">GitHub</a>.
        </li>
      </ul>
      <p>
        {{ t('Tu es auteur ou éditeur, et un contenu te pose problème ?') }}
        <NuxtLink to="/signalement">{{ t('Demande son retrait') }}</NuxtLink>.
      </p>
    </section>

    <section>
      <h2>{{ t('Droit de réponse') }}</h2>
      <p>
        {{ t("Si un texte du site te met en cause, écris à l'adresse de contact ou à l'un des hébergeurs, qui transmettra.") }}
      </p>
    </section>
  </LegalPage>
</template>
