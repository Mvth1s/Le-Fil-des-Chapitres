<template>
  <p class="credit">
    {{ t('Données de') }}
    <a href="https://www.mangaupdates.com" target="_blank" rel="noopener noreferrer">MangaUpdates</a>
    {{ t('et') }}
    <a href="https://mangadex.org" target="_blank" rel="noopener noreferrer">MangaDex</a>.
  </p>
</template>

<style scoped>
.credit {
  margin: 0;
  font-size: var(--fs-small);
  color: var(--color-text-soft);
}

.credit a {
  color: var(--color-text);
  text-decoration-color: var(--color-accent);
  text-underline-offset: var(--space-1);
}
</style>
