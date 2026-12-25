<script setup lang="ts">
// Une case de webtoon : le numero de l'erreur, le fil rompu, une bulle.
const props = defineProps<{ status: number }>()
const scene = computed(() => errorScene(props.status))
const french = currentLocale() === 'fr'
</script>

<template>
  <main class="page error-scene">
    <div class="error-scene__panel" aria-hidden="true">
      <p class="error-scene__status">{{ status }}</p>
      <svg class="error-scene__thread" viewBox="0 0 640 120" fill="none">
        <path d="M0 78c70-34 120 30 178 4s58-70 24-72-38 62 22 78c22 6 40-2 54-14" />
        <path d="m278 74 12-12m-12 12 16-3m-16 3 9 9" />
        <path d="m362 58-12 10m12-10-16 1m16-1-7-11" />
        <path d="M362 58c44-34 92 44 142 26s88-34 136-14" />
      </svg>
    </div>

    <h1>{{ t(scene.title) }}</h1>
    <p class="error-scene__text">{{ t(scene.text) }}</p>

    <figure class="error-scene__quote">
      <blockquote>
        <p>{{ t(scene.quote) }}</p>
        <p v-if="french" class="error-scene__original" lang="en">{{ scene.quoteEn }}</p>
      </blockquote>
      <figcaption>
        <strong>{{ scene.character }}</strong>, <cite>{{ scene.work }}</cite> ({{ t(scene.medium) }}).
        <template v-if="french">{{ t('Traduction du site.') }}</template>
      </figcaption>
    </figure>

    <div class="error-scene__actions">
      <slot />
    </div>
  </main>
</template>

<style scoped>
.error-scene {
  display: flex;
  flex-direction: column;
  align-items: center;
  max-width: 720px;
  text-align: center;
}

/* Case de bande dessinee : cadre epais et trame de points. */
.error-scene__panel {
  position: relative;
  display: grid;
  place-items: center;
  width: 100%;
  height: 220px;
  margin-bottom: var(--space-5);
  overflow: hidden;
  color: var(--color-text);
  background-color: var(--color-surface);
  background-image: radial-gradient(var(--color-border) 1.5px, transparent 1.5px);
  background-size: 14px 14px;
  border: 3px solid var(--color-text);
  border-radius: var(--radius-sm);
}

.error-scene__status {
  margin: 0;
  font-family: var(--font-display);
  font-size: 9.375rem;
  font-weight: 700;
  line-height: 1;
}

.error-scene__thread {
  position: absolute;
  top: 50%;
  left: 0;
  width: 100%;
  stroke: var(--color-accent);
  stroke-width: 5;
  stroke-linecap: round;
  stroke-linejoin: round;
  transform: translateY(-50%);
}

.error-scene h1 {
  line-height: var(--lh-tight);
  margin: 0 0 var(--space-3);
}

.error-scene__text {
  max-width: 520px;
  margin: 0 0 var(--space-5);
  line-height: var(--lh-body);
  color: var(--color-text-soft);
}

.error-scene__quote {
  max-width: 520px;
  margin: 0 0 var(--space-6);
}

/* Bulle, avec sa pointe vers le personnage. */
.error-scene__quote blockquote {
  position: relative;
  margin: 0 0 var(--space-5);
  padding: var(--space-4) var(--space-6);
  background-color: var(--color-surface);
  border: 2px solid var(--color-text);
  border-radius: 40px;
}

.error-scene__quote blockquote::after {
  position: absolute;
  bottom: -11px;
  left: 50%;
  width: 18px;
  height: 18px;
  background-color: inherit;
  border: solid var(--color-text);
  border-width: 0 2px 2px 0;
  content: '';
  transform: translateX(-50%) rotate(45deg);
}

.error-scene__quote blockquote p {
  margin: 0;
  font-size: var(--fs-h3);
  font-weight: 700;
}

.error-scene__quote blockquote .error-scene__original {
  margin-top: var(--space-1);
  font-size: var(--fs-small);
  font-style: italic;
  font-weight: 400;
}

.error-scene__quote figcaption {
  font-size: var(--fs-small);
  color: var(--color-text-soft);
}

.error-scene__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--space-3);
}

@media (max-width: 639px) {
  .error-scene__panel {
    height: 170px;
  }

  .error-scene__status {
    font-size: 6.875rem;
  }
}
</style>
