<script setup lang="ts">
// Cadre commun des pages de connexion, d'inscription et de reinitialisation
// (roadmap etape 24) : carte etroite centree, titre en Dancing Script.
const props = defineProps<{
  title: string
  subtitle?: string
}>()

// Titre de l'onglet (gabarit dans app.vue).
useHead({ title: () => props.title })
</script>

<template>
  <main class="page auth-panel">
    <div class="auth-panel__card">
      <h1 class="auth-panel__title">{{ title }}</h1>
      <p v-if="subtitle" class="auth-panel__subtitle">{{ subtitle }}</p>
      <slot />
    </div>
  </main>
</template>

<style scoped>
.auth-panel {
  display: flex;
  justify-content: center;
}

.auth-panel__card {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
  width: 100%;
  max-width: 440px;
  padding: var(--space-6);
  background-color: var(--color-surface);
  border: 1px solid var(--color-border);
  border-top: 3px solid var(--color-accent);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
}

.auth-panel__title {
  margin: 0;
  font-family: var(--font-display);
  font-size: 2.5rem;
  line-height: 1.1;
  color: var(--color-text);
}

.auth-panel__subtitle {
  margin: calc(-1 * var(--space-3)) 0 0;
  font-size: 1rem;
  color: var(--color-text-soft);
}

@media (max-width: 639px) {
  .auth-panel__card {
    padding: var(--space-5) var(--space-4);
  }
}
</style>
