<script setup lang="ts">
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
  <LegalPage
    :title="t('Signaler un contenu')"
    :intro="t('Un lien, une couverture ou un texte qui n\'a rien à faire ici ? Dis-le, avec ou sans compte.')"
  >
    <section>
      <h2>{{ t('Ce que tu envoies') }}</h2>
      <ul>
        <li>{{ t("L'adresse exacte de la page.") }}</li>
        <li>{{ t("Ce qui pose problème, et pourquoi c'est illégal. Pour un droit d'auteur : l'œuvre, et à quel titre tu agis.") }}</li>
        <li>{{ t("Ton nom et ton adresse e-mail. Ils ne sont pas nécessaires s'il s'agit d'abus sur mineur.") }}</li>
        <li>{{ t('Une phrase qui confirme ta bonne foi. Elle est déjà dans le modèle.') }}</li>
      </ul>
      <p class="report__action">
        <AppButton :href="mailto">{{ t('Écrire le signalement') }}</AppButton>
      </p>
      <p>
        {{ t("Le bouton ouvre ta messagerie avec le modèle. S'il ne se passe rien, écris à") }}
        <a :href="`mailto:${CONTACT_EMAIL}`">{{ CONTACT_EMAIL }}</a>.
      </p>
    </section>

    <section>
      <h2>{{ t('Ce qui se passe ensuite') }}</h2>
      <ul>
        <li>{{ t('Tu reçois une réponse pour confirmer la réception.') }}</li>
        <li>{{ t('Une personne examine la demande, puis te dit ce qui a été décidé et pourquoi.') }}</li>
        <li>{{ t("Si tu n'es pas d'accord, réponds au message. Tu gardes aussi le droit de saisir la justice.") }}</li>
      </ul>
      <p>
        {{ t('Pour un contenu grave (abus sur mineur, terrorisme, menace), préviens aussi la police :') }}
        <a href="https://www.internet-signalement.gouv.fr" target="_blank" rel="noopener noreferrer">internet-signalement.gouv.fr</a>.
      </p>
    </section>
  </LegalPage>
</template>

<style scoped>
.report__action {
  padding-top: var(--space-2);
}
</style>
