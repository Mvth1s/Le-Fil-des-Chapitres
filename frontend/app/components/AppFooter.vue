<template>
  <footer class="footer">
    <p>
      {{ t('Le Fil des Chapitres, un projet de') }}
      <a href="https://github.com/Mvth1s/Le-Fil-des-Chapitres" target="_blank" rel="noopener noreferrer">Mvth1s</a>
    </p>
    <nav :aria-label="t('Informations légales')">
      <ul>
        <li v-for="page in LEGAL_PAGES" :key="page.to">
          <NuxtLink :to="page.to">{{ t(page.label) }}</NuxtLink>
        </li>
      </ul>
    </nav>
  </footer>
</template>

<style scoped>
.footer {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-5) var(--space-4);
  font-size: var(--fs-small);
  color: var(--color-text-soft);
  border-top: 1px solid var(--color-border);
}

.footer p {
  margin: 0;
}

.footer ul {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0 var(--space-5);
  margin: 0;
  padding: 0;
  list-style: none;
}

.footer li a {
  display: inline-block;
  padding: var(--space-2) 0;
}

.footer a {
  color: var(--color-text);
  text-decoration-color: var(--color-accent);
  text-underline-offset: var(--space-1);
}
</style>
