<script setup lang="ts">
// Regles et moderation en clair (reglement europeen 2022/2065, articles 14 et 17).
</script>

<template>
  <LegalPage :title="t('Conditions d\'utilisation')" :intro="t('Les règles du site, en court.')">
    <section>
      <h2>{{ t('Le service') }}</h2>
      <p>
        {{ t("Le site sert à suivre les webtoons que tu lis, pas à les lire. C'est un projet personnel gratuit : il peut changer, tomber en panne ou s'arrêter.") }}
      </p>
    </section>

    <section>
      <h2>{{ t('Ton compte') }}</h2>
      <p>
        {{ t("L'inscription se fait par invitation ou sur demande, et une demande peut être refusée. Si tu as moins de 15 ans, demande d'abord l'accord d'un parent. Tu peux supprimer ton compte quand tu veux.") }}
      </p>
    </section>

    <section>
      <h2>{{ t('Ce que tu ajoutes') }}</h2>
      <p>
        {{ t("Le catalogue est public et commun à tous. N'y ajoute que des informations exactes et des liens officiels, rien d'illégal, de haineux, de sexuellement explicite ni de privé.") }}
      </p>
      <p>
        {{ t("Une fiche contraire à ces règles peut être modifiée ou retirée, et un compte fermé en cas d'abus. La décision est prise par une personne. Pour en connaître la raison ou la contester :") }}
        <a :href="`mailto:${CONTACT_EMAIL}`">{{ CONTACT_EMAIL }}</a>
      </p>
    </section>

    <section>
      <h2>{{ t('Droit applicable') }}</h2>
      <p>{{ t('Le droit français, sans te priver des protections de ton pays de résidence.') }}</p>
    </section>
  </LegalPage>
</template>
