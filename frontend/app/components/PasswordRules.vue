<script setup lang="ts">
// Suivi des regles d'un nouveau mot de passe pendant la saisie. Memes regles
// que le backend (utils/password_rules.ts), qui reste seul juge : la liste des
// mots de passe courants n'est verifiee qu'a l'envoi. Pas de jauge de "force",
// que le backend ne connait pas.
const props = defineProps<{
  password: string
  // Absents sur la page de reinitialisation : le lien ne dit pas a qui il est.
  username?: string
  email?: string
}>()

const personal = computed(() => props.username !== undefined || props.email !== undefined)
const rules = computed(() => {
  const { password, username, email } = props
  return [
    {
      label: t('{0} caractères minimum', [PASSWORD_MIN_LENGTH]),
      ok: password.length >= PASSWORD_MIN_LENGTH && password.length <= PASSWORD_MAX_LENGTH,
    },
    {
      label: t('Au moins {0} caractères différents', [PASSWORD_MIN_DISTINCT]),
      ok: hasEnoughDistinctCharacters(password),
    },
    {
      label: personal.value
        ? t("Pas construit sur ton pseudo, ton e-mail ou le nom du site")
        : t('Pas construit sur le nom du site'),
      ok: password !== '' && !isBuiltOnKnownWords(password, username, email),
    },
  ]
})
const passed = computed(() => rules.value.filter((rule) => rule.ok).length)
const progress = computed(() => Math.min(1, props.password.length / PASSWORD_MIN_LENGTH))
</script>

<template>
  <div class="password-rules">
    <p class="password-rules__length" aria-hidden="true">
      <span>{{ t('Longueur') }}</span>
      <strong>{{
        password.length < PASSWORD_MIN_LENGTH
          ? `${password.length} / ${PASSWORD_MIN_LENGTH}`
          : countLabel(password.length, 'caractère', 'caractères')
      }}</strong>
    </p>
    <div class="password-rules__track" aria-hidden="true">
      <div class="password-rules__bar" :style="{ width: `${progress * 100}%` }" />
    </div>
    <ul :aria-label="t('Règles du mot de passe')">
      <li v-for="rule in rules" :key="rule.label" :class="{ 'is-ok': rule.ok }">
        <svg
          width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"
        >
          <path v-if="rule.ok" d="m5 12 5 5 9-10" />
          <circle v-else cx="12" cy="12" r="8" />
        </svg>
        <span>{{ rule.label }}<span class="sr-only"> : {{ rule.ok ? t('respecté') : t('à faire') }}</span></span>
      </li>
    </ul>
    <p class="password-rules__note">{{ t('Les mots de passe trop courants sont refusés à l\'envoi.') }}</p>
    <!-- Annonce au lecteur d'ecran seulement quand le compte change. -->
    <p class="sr-only" role="status">
      {{ password ? t('{0} règles sur {1} respectées', [passed, rules.length]) : '' }}
    </p>
  </div>
</template>

<style scoped>
.password-rules {
  position: relative;
  font-size: var(--fs-body);
}

.password-rules p {
  margin: 0;
}

.password-rules .password-rules__length {
  display: flex;
  justify-content: space-between;
  margin-bottom: var(--space-1);
}

.password-rules__track {
  height: 6px;
  overflow: hidden;
  background-color: var(--color-line);
  border-radius: var(--radius-pill);
}

.password-rules__bar {
  height: 100%;
  background-color: var(--color-primary);
}

.password-rules ul {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: var(--space-3) 0 var(--space-2);
  padding: 0;
  list-style: none;
}

.password-rules li {
  display: flex;
  gap: var(--space-2);
  color: var(--color-text-soft);
}

.password-rules li.is-ok {
  color: var(--color-primary-ink);
}

.password-rules li svg {
  flex-shrink: 0;
  margin-top: 2px;
}

.password-rules .password-rules__note {
  font-size: var(--fs-small);
  color: var(--color-text-soft);
}
</style>
