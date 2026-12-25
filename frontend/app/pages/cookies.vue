<script setup lang="ts">
// Tout nouveau cookie ou stockage doit etre ajoute ici. S'il n'est pas
// strictement necessaire, il exige un consentement avant depot.
const items = [
  {
    name: 'lfdc_session',
    what: t('Cookie. Te garde connecté.'),
    when: t('À la connexion, ou à l\'envoi d\'une demande de compte.'),
    until: t('14 jours sans visite, 90 jours au plus.'),
  },
  {
    name: 'lfdc_langue',
    what: t('Cookie. Retient la langue du site.'),
    when: t('Seulement si tu choisis une langue dans le menu.'),
    until: t('1 an.'),
  },
  {
    name: 'lfdc-theme',
    what: t('Stockage du navigateur. Retient le thème clair ou sombre, sans être envoyé au site.'),
    when: t('Seulement si tu choisis un thème.'),
    until: t("Jusqu'à ce que tu vides les données du navigateur."),
  },
  {
    name: 'lfdc-shell, lfdc-assets',
    what: t("Cache du navigateur. Garde les polices, les icônes, les fichiers de l'interface et la page hors ligne. Aucune donnée personnelle."),
    when: t('À la première visite.'),
    until: t("Jusqu'à une mise à jour du site, ou ce que tu vides toi-même."),
  },
]
</script>

<template>
  <LegalPage :title="t('Cookies')" :intro="t('Ce que le site range dans ton navigateur.')">
    <section>
      <h2>{{ t('Pourquoi aucun bandeau ?') }}</h2>
      <p>
        {{ t("Le site n'utilise ni publicité, ni mesure d'audience, ni bouton de réseau social. Il garde seulement ce qui est nécessaire pour fonctionner ou retenir tes choix. La loi n'exige pas d'accord pour cela : il n'y a donc rien à accepter ni à refuser.") }}
      </p>
    </section>

    <section>
      <h2>{{ t('La liste complète') }}</h2>
      <ul class="legal__items">
        <li v-for="item in items" :key="item.name">
          <h3><code>{{ item.name }}</code></h3>
          <p>{{ item.what }}</p>
          <p><strong>{{ t('Quand :') }}</strong> {{ item.when }}</p>
          <p><strong>{{ t('Combien de temps :') }}</strong> {{ item.until }}</p>
        </li>
      </ul>
    </section>

    <section>
      <h2>{{ t('Tout effacer') }}</h2>
      <p>
        {{ t('Dans les réglages de ton navigateur, efface les cookies et données de ce site. Tu seras déconnecté, et la langue et le thème reviendront à leur valeur de départ.') }}
      </p>
      <p>
        {{ t('Pour le reste de tes données :') }} <NuxtLink to="/confidentialite">{{ t('page Confidentialité') }}</NuxtLink>.
      </p>
    </section>
  </LegalPage>
</template>
