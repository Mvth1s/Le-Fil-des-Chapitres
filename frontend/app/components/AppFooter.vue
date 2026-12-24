<template>
  <footer class="footer">
    <p>
      {{ t('Le Fil des Chapitres, un projet de') }}
      <a href="https://github.com/Mvth1s/Le-Fil-des-Chapitres" target="_blank" rel="noopener noreferrer">Mvth1s</a>
    </p>
    <NuxtLink to="/confidentialite">{{ t('Confidentialité') }}</NuxtLink>
  </footer>
</template>

<style scoped>
.footer {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--space-2) var(--space-5);
  padding: var(--space-5) var(--space-4);
  font-size: var(--fs-small);
  color: var(--color-text-soft);
  border-top: 1px solid var(--color-border);
}

.footer p {
  margin: 0;
}

.footer a {
  color: var(--color-text);
  text-decoration-color: var(--color-accent);
  text-underline-offset: var(--space-1);
}
</style>
