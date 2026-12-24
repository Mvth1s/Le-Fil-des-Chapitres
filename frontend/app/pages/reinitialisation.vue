<script setup lang="ts">
// Reinitialisation du mot de passe (roadmap etape 24) : le lien
// /reinitialisation?token=... est cree par l'administrateur avec
// `node ace user:reset-password`, valable une heure et une seule fois.
// Apres succes, retour a la connexion avec un message de confirmation.
const route = useRoute()

const router = useRouter()

// Jeton lu une fois puis garde en memoire : il est retire de l'URL des le
// montage (historique, partage d'ecran, copie de l'adresse), sans recharger
// la page. Il reste dans la requete initiale ; Referrer-Policy same-origin
// l'empeche de partir vers un autre site.
const token = ref(typeof route.query.token === 'string' ? route.query.token : '')
onMounted(() => {
  if (route.query.token === undefined) return
  const { token: _removed, ...query } = route.query
  void router.replace({ query })
})

const password = ref('')
const confirmation = ref('')
const errors = ref<Record<string, string>>({})
const globalError = ref('')
const submitting = ref(false)
const form = ref<{ focusFirstError: () => Promise<void> } | null>(null)

async function handleSubmit() {
  errors.value = {}
  globalError.value = ''
  const local = newPasswordErrors(password.value, confirmation.value)
  if (Object.keys(local).length > 0) {
    errors.value = local
    await form.value?.focusFirstError()
    return
  }
  submitting.value = true
  try {
    await $fetch('/api/auth/reset-password', {
      method: 'POST',
      body: { token: token.value, password: password.value },
    })
    await navigateTo({ path: LOGIN_PATH, query: { reinitialise: '1' } })
  } catch (err) {
    const { token: tokenError, ...fieldErrors } = extractValidationErrors(err)
    errors.value = fieldErrors
    if (tokenError) globalError.value = tokenError
    else if (Object.keys(fieldErrors).length === 0) {
      globalError.value = t('La réinitialisation a échoué. Réessaie dans un instant.')
    }
    await form.value?.focusFirstError()
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <AuthPanel :title="t('Nouveau mot de passe')" :subtitle="t('Choisis le mot de passe de ton compte.')">
    <p v-if="!token" class="auth-missing" role="alert">
      {{ t('Ce lien de réinitialisation est incomplet. Vérifie que tu as bien copié le lien en entier.') }}
    </p>
    <AuthForm
      v-else
      ref="form"
      :submit-label="t('Enregistrer le mot de passe')"
      :submitting="submitting"
      :global-error="globalError"
      @submit="handleSubmit"
    >
      <AppInput
        v-model="password"
        :label="t('Nouveau mot de passe')"
        type="password"
        name="new-password"
        autocomplete="new-password"
        :hint="t('{0} caractères minimum.', [PASSWORD_MIN_LENGTH])"
        :error="errors.password"
      />
      <AppInput
        v-model="confirmation"
        :label="t('Confirme le mot de passe')"
        type="password"
        name="confirm-password"
        autocomplete="new-password"
        :error="errors.confirmation"
      />
    </AuthForm>
    <p class="auth-note">
      <NuxtLink :to="LOGIN_PATH">{{ t('Retour à la connexion') }}</NuxtLink>
    </p>
  </AuthPanel>
</template>

<style scoped>
.auth-missing {
  margin: 0;
  padding: var(--spacing-sm) var(--spacing-md);
  font-size: 14px;
  font-weight: 600;
  color: var(--color-text);
  background-color: var(--color-bg);
  border-left: 4px solid var(--color-rose);
}

.auth-note {
  margin: 0;
  font-size: 14px;
  color: var(--color-text-soft);
}
</style>
