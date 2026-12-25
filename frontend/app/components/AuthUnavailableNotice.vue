<script setup lang="ts">
// Session impossible a verifier (roadmap etape 24, revue) : le backend ne
// repond pas (502, 504, reseau). On le dit clairement au lieu de renvoyer
// vers la connexion comme si la session avait expire.
const { unavailable, user, refresh } = useAuth()
const route = useRoute()
const retrying = ref(false)

async function retry() {
  retrying.value = true
  try {
    await refresh()
    if (user.value === null) await navigateTo(loginLocation(route.fullPath))
    else if (user.value) await refreshNuxtData()
  } finally {
    retrying.value = false
  }
}
</script>

<template>
  <div v-if="unavailable" class="auth-unavailable" role="alert">
    <p class="auth-unavailable__text">
      {{ t("Le serveur ne répond pas pour l'instant : impossible de vérifier ta session. Réessaie dans un instant.") }}
    </p>
    <AppButton variant="secondary" size="sm" :disabled="retrying" @click="retry">
      {{ t('Réessayer') }}
    </AppButton>
  </div>
</template>

<style scoped>
.auth-unavailable {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  max-width: 1200px;
  margin: var(--space-4) auto 0;
  padding: var(--spacing-sm) var(--spacing-md);
  background-color: var(--color-surface);
  border-left: 4px solid var(--color-rose);
}

.auth-unavailable__text {
  margin: 0;
  font-size: var(--fs-small);
  font-weight: 600;
  color: var(--color-text);
}
</style>
