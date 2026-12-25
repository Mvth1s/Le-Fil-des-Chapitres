<script setup lang="ts">
// Editeur non professionnel : pseudo et hebergeurs (LCEN, article 1-1, II).
// Signalement d'un contenu illicite (reglement europeen 2022/2065, article 16) :
// par e-mail prerempli, sans formulaire ni donnee gardee par le site.
const mailto = computed(() => {
  const body = [
    t('Adresse exacte de la page :'),
    t('Ce qui pose problème, et pourquoi c\'est illégal :'),
    t('Mon nom et mon adresse e-mail :'),
    t('Je déclare de bonne foi que ces informations sont exactes et complètes.'),
  ].join('\n\n')
  const subject = t('Signalement d\'un contenu')
  return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
})
</script>

<template>
  <LegalPage :title="t('Mentions légales')" :intro="t('Qui fait le site, qui l\'héberge, et comment signaler un contenu.')">
    <section>
      <h2>{{ t('Éditeur') }}</h2>
      <p>
        {{ t('Site personnel, gratuit et sans publicité, édité à titre non professionnel par Mvth1s. Comme la loi le permet (loi du 21 juin 2004, article 1-1, II), son identité est connue des hébergeurs et n\'est pas affichée ici.') }}
      </p>
      <p>
        {{ t('Contact, en français ou en anglais :') }} <a :href="`mailto:${CONTACT_EMAIL}`">{{ CONTACT_EMAIL }}</a>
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
        </li>
        <li>
          <h3>Vercel Inc.</h3>
          <p>{{ t('Affichage des pages.') }}</p>
          <p>440 N Barranca Avenue #4133, Covina, CA 91723, {{ t('États-Unis') }}</p>
          <p><a href="mailto:privacy@vercel.com">privacy@vercel.com</a></p>
        </li>
      </ul>
    </section>

    <section>
      <h2>{{ t('Droits sur les contenus') }}</h2>
      <p>
        {{ t("Titres, couvertures, résumés et personnages appartiennent à leurs auteurs et éditeurs. Le site n'héberge aucun chapitre et n'est lié à aucun éditeur ni à aucune plateforme.") }}
      </p>
    </section>

    <section id="signalement">
      <h2>{{ t('Signaler un contenu') }}</h2>
      <p>
        {{ t("Un contenu illégal, ou qui t'appartient ? Indique la page, ce qui pose problème, ton nom et ton e-mail. Tu reçois un accusé de réception, puis la décision et sa raison, prise par une personne. Tu peux la contester en répondant, ou saisir la justice.") }}
      </p>
      <p class="report__action">
        <AppButton :href="mailto">{{ t('Écrire le signalement') }}</AppButton>
      </p>
      <p>
        {{ t('Pour un contenu grave (abus sur mineur, terrorisme, menace), préviens aussi la police :') }}
        <a href="https://www.internet-signalement.gouv.fr" target="_blank" rel="noopener noreferrer">internet-signalement.gouv.fr</a>. {{ t("Ton nom n'est pas nécessaire pour un abus sur mineur.") }}
      </p>
    </section>
  </LegalPage>
</template>

<style scoped>
.report__action {
  padding: var(--space-2) 0;
}
</style>
