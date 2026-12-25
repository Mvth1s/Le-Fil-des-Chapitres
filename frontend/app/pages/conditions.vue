<script setup lang="ts">
// Regles et moderation en clair (reglement europeen 2022/2065, articles 14 et 17).
</script>

<template>
  <LegalPage :title="t('Conditions d\'utilisation')" :intro="t('Les règles du site, en court.')">
    <section>
      <h2>{{ t('Le service') }}</h2>
      <ul>
        <li>{{ t('Le site sert à suivre les webtoons que tu lis. Il est gratuit et ne permet pas de les lire ici.') }}</li>
        <li>{{ t("C'est un projet personnel, fourni tel quel : il peut changer, tomber en panne ou s'arrêter.") }}</li>
        <li>
          {{ t('Tu peux garder une copie de ta liste à tout moment :') }}
          <NuxtLink to="/liste/donnees">{{ t('Mes données') }}</NuxtLink>.
        </li>
      </ul>
    </section>

    <section>
      <h2>{{ t('Ton compte') }}</h2>
      <ul>
        <li>{{ t("L'inscription se fait par invitation ou sur demande. Une demande peut être refusée.") }}</li>
        <li>{{ t("Si tu as moins de 15 ans, demande d'abord l'accord d'un parent.") }}</li>
        <li>{{ t('Garde ton mot de passe pour toi, et choisis-en un que tu n\'utilises nulle part ailleurs.') }}</li>
        <li>
          {{ t('Tu peux supprimer ton compte quand tu veux :') }} <NuxtLink to="/compte">{{ t('Mon compte') }}</NuxtLink>.
        </li>
      </ul>
    </section>

    <section>
      <h2>{{ t('Ce que tu ajoutes') }}</h2>
      <p>{{ t('Le catalogue est public et commun à tous. En y ajoutant un titre, une couverture ou un lien, tu acceptes :') }}</p>
      <ul>
        <li>{{ t('de donner des informations exactes ;') }}</li>
        <li>{{ t("de ne rien ajouter d'illégal, de haineux, de sexuellement explicite ou qui concerne la vie privée de quelqu'un ;") }}</li>
        <li>{{ t('de ne pas ajouter de lien vers une copie non autorisée d\'une œuvre ;') }}</li>
        <li>{{ t('de ne pas chercher à contourner la sécurité du site ni à le surcharger.') }}</li>
      </ul>
    </section>

    <section>
      <h2>{{ t('Modération') }}</h2>
      <p>
        {{ t("La modération est faite par une personne, jamais par un outil automatique. Une fiche contraire à ces règles peut être modifiée ou retirée, et un compte fermé en cas d'abus. Si cela te concerne, tu peux demander la raison et la contester par e-mail :") }}
        <a :href="`mailto:${CONTACT_EMAIL}`">{{ CONTACT_EMAIL }}</a>.
      </p>
      <p>
        {{ t('Un contenu te semble illégal ?') }} <NuxtLink to="/signalement">{{ t('Signale-le') }}</NuxtLink>.
      </p>
    </section>

    <section>
      <h2>{{ t('Droit applicable') }}</h2>
      <p>
        {{ t("Le droit français s'applique, sans te priver des protections de ton pays de résidence. En cas de changement, la date en haut de cette page est mise à jour.") }}
      </p>
    </section>
  </LegalPage>
</template>
