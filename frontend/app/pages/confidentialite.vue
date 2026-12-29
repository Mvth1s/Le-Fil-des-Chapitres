<script setup lang="ts">
// Page publique (roadmap etape 26). Tout changement de donnee gardee, de
// duree, de cookie ou d'hebergeur doit etre repris ici : docs/SECURITE.md
// section 2.8. Un cookie non necessaire exige un accord avant depot.
const kept = [
  {
    what: t('Ton compte'),
    detail: t("pseudo, e-mail, mot de passe chiffré et illisible. Jusqu'à la suppression du compte."),
  },
  {
    what: t('Tes lectures'),
    detail: t("liste, chapitres, notes, commentaires, liens personnels, dates, tags et historique. Jusqu'à ce que tu les effaces."),
  },
  {
    what: t("Ta demande d'inscription"),
    detail: t('les mêmes informations que le compte et ton mot de présentation. Effacée si elle est refusée, ou après 30 jours sans réponse.'),
  },
  {
    what: t('Une invitation à ton nom'),
    detail: t("l'adresse e-mail invitée. Effacée avec le compte, ou sur demande."),
  },
  {
    what: t('Ton adresse IP'),
    detail: t("15 minutes, pour limiter les essais de connexion. Elle est tronquée dans le journal des connexions, dont la durée est réglée chez l'hébergeur."),
  },
]
const cookies = [
  { name: 'lfdc_session', what: t('te garde connecté. 14 jours sans visite, 90 jours au plus.') },
  { name: 'lfdc_langue', what: t('retient la langue choisie. 1 an.') },
  { name: 'lfdc-theme', what: t('retient le thème choisi, dans ton navigateur seulement.') },
  {
    name: 'lfdc-shell, lfdc-assets',
    what: t("polices, icônes et page hors ligne, gardées par ton navigateur jusqu'à la mise à jour suivante."),
  },
]
</script>

<template>
  <LegalPage
    :title="t('Confidentialité')"
    :intro="t('Pas de publicité, pas de pistage, aucune donnée vendue. Ta liste n\'est visible que par toi.')"
  >
    <section>
      <h2>{{ t('Ce que le site garde') }}</h2>
      <ul>
        <li v-for="item in kept" :key="item.what">
          <strong>{{ item.what }}</strong>{{ t(' : ') }}{{ item.detail }}
        </li>
      </ul>
      <p>
        {{ t("Tout sert à faire fonctionner ton compte (RGPD, article 6.1.b) ou à protéger le site et choisir ses membres (intérêt légitime, article 6.1.f). Pseudo, e-mail et mot de passe sont nécessaires ; le reste est facultatif. Le site retient qui a ajouté une fiche, sans l'afficher, jusqu'à la suppression du compte.") }}
      </p>
    </section>

    <section>
      <h2>{{ t('Qui y a accès') }}</h2>
      <ul>
        <li>
          <strong>Mvth1s</strong>{{ t(' : ') }}{{ t('responsable du site.') }}
          <a :href="`mailto:${CONTACT_EMAIL}`">{{ CONTACT_EMAIL }}</a>
          {{ t('Si tu lis plus loin que le dernier chapitre connu, le site lui signale ce numéro de chapitre, sans ton pseudo.') }}
        </li>
        <li><strong>alwaysdata</strong>{{ t(' : ') }}{{ t('société française, garde la base de données et les couvertures en région parisienne.') }}</li>
        <li>
          <strong>Vercel</strong>{{ t(' : ') }}{{ t('société américaine, affiche les pages depuis Paris et voit les adresses IP. Elle déclare suivre l\'accord entre l\'Union européenne et les États-Unis sur les données.') }}
          <a href="https://vercel.com/legal/privacy-notice" target="_blank" rel="noopener noreferrer">{{ t('Sa politique') }}</a>
        </li>
        <li><strong>Discord</strong>{{ t(' : ') }}{{ t("société américaine, reçoit seulement le pseudo d'une demande d'inscription.") }}</li>
        <li>{{ t("Les sites d'où viennent les couvertures voient ton adresse IP quand ton navigateur les affiche.") }}</li>
      </ul>
    </section>

    <section id="cookies">
      <h2>{{ t('Cookies') }}</h2>
      <p>{{ t("Seulement ce qui est nécessaire ou que tu as choisi. La loi ne demande pas d'accord pour cela, d'où l'absence de bandeau.") }}</p>
      <ul>
        <li v-for="cookie in cookies" :key="cookie.name">
          <code>{{ cookie.name }}</code>{{ t(' : ') }}{{ cookie.what }}
        </li>
      </ul>
    </section>

    <section>
      <h2>{{ t('Tes droits') }}</h2>
      <ul>
        <li>
          <strong>{{ t('Récupérer') }}</strong> {{ t('tes données :') }}
          <NuxtLink to="/liste/donnees">{{ t('Mes données') }}</NuxtLink>.
        </li>
        <li>
          <strong>{{ t('Effacer') }}</strong> {{ t('ton compte :') }} <NuxtLink to="/compte">{{ t('Mon compte') }}</NuxtLink>{{ t('. Des copies de sauvegarde peuvent subsister un temps : les trois dernières faites avant une mise à jour, et celles de l\'hébergeur, gardées quelques jours.') }}
        </li>
        <li>
          <strong>{{ t("Corriger, limiter ou t'opposer") }}</strong> {{ t(": écris à l'adresse ci-dessus. Réponse sous un mois au plus.") }}
        </li>
        <li>
          {{ t('Si la réponse ne te convient pas, tu peux saisir la') }}
          <a href="https://www.cnil.fr/fr/plaintes" target="_blank" rel="noopener noreferrer">CNIL</a>.
        </li>
      </ul>
    </section>
  </LegalPage>
</template>
