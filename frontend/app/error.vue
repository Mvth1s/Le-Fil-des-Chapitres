<script setup lang="ts">
import type { NuxtError } from '#app'

// Remplace app.vue quand une erreur arrete la page. Le header n'est affiche
// que si le site repond : sinon il pourrait etre la cause de la panne.
const props = defineProps<{ error: NuxtError }>()
const status = computed(() => props.error.status ?? 500)
const siteWorks = computed(() => status.value < 500)

useHead({
  htmlAttrs: { lang: currentLocale() },
  title: () => `${t(errorScene(status.value).title)} - Le Fil des Chapitres`,
})

function reload() {
  location.reload()
}
</script>

<template>
  <div>
    <AppNavbar v-if="siteWorks" />
    <ErrorScene :status="status">
      <template v-if="siteWorks">
        <AppButton to="/catalogue">{{ t('Retrouver le catalogue') }}</AppButton>
        <AppButton to="/" variant="outline">{{ t("Retour à l'accueil") }}</AppButton>
      </template>
      <template v-else>
        <AppButton @click="reload">{{ t('Réessayer') }}</AppButton>
        <!-- href et non to : rechargement complet, l'application est arretee. -->
        <a href="/" class="error-home">{{ t("Retour à l'accueil") }}</a>
      </template>
    </ErrorScene>
    <AppFooter v-if="siteWorks" />
  </div>
</template>

<style scoped>
.error-home {
  align-self: center;
  padding: var(--space-3);
  color: var(--color-text);
  text-decoration-color: var(--color-accent);
  text-underline-offset: var(--space-1);
}
</style>
