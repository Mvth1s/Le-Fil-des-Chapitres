<script setup lang="ts">
import type { AuthUser } from '~/types/auth'

// Connexion (roadmap etape 24) : pseudo ou e-mail, et mot de passe. Un
// echec affiche toujours le meme message, que le compte existe ou non.
// ?redirect= : page d'origine, validee par safeRedirect. ?reinitialise=1 :
// arrivee depuis la page de reinitialisation du mot de passe.
const route = useRoute()
const { setUser } = useAuth()

const identifier = ref('')
const password = ref('')
const errors = ref<Record<string, string>>({})
const globalError = ref('')
const submitting = ref(false)
const form = ref<{ focusFirstError: () => Promise<void> } | null>(null)

const passwordChanged = computed(() => route.query.reinitialise === '1')

async function handleSubmit() {
  submitting.value = true
  errors.value = {}
  globalError.value = ''
  try {
    const user = await $fetch<AuthUser>('/api/auth/login', {
      method: 'POST',
      body: { identifier: identifier.value, password: password.value },
    })
    setUser(user)
    await navigateTo(safeRedirect(route.query.redirect))
  } catch (err) {
    errors.value = extractValidationErrors(err)
    if (Object.keys(errors.value).length === 0) {
      const { statusCode, data } = err as { statusCode?: number; data?: { message?: string } }
      if (statusCode === 400) globalError.value = t('Identifiants invalides.')
      // 403 : compte pas encore valide. 429 : trop d'essais, avec le delai restant.
      else if ((statusCode === 403 || statusCode === 429) && data?.message) globalError.value = translateMessage(data.message)
      else globalError.value = t('La connexion a échoué. Réessaie dans un instant.')
    }
    password.value = ''
    await form.value?.focusFirstError()
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <AuthPanel :title="t('Connexion')" :subtitle="t('Retrouve ta liste de lecture là où tu l\'as laissée.')">
    <p v-if="passwordChanged" class="auth-info" role="status">
      {{ t('Ton mot de passe a été changé. Connecte-toi avec le nouveau.') }}
    </p>
    <AuthForm
      ref="form"
      :submit-label="t('Se connecter')"
      :submitting="submitting"
      :global-error="globalError"
      @submit="handleSubmit"
    >
      <AppInput
        v-model="identifier"
        :label="t('Pseudo ou adresse e-mail')"
        name="username"
        autocomplete="username"
        :error="errors.identifier"
      />
      <AppInput
        v-model="password"
        :label="t('Mot de passe')"
        type="password"
        name="password"
        autocomplete="current-password"
        :error="errors.password"
      />
    </AuthForm>
    <p class="auth-note">
      {{ t('Pas encore de compte ?') }} <NuxtLink :to="SIGNUP_PATH">{{ t('Créer un compte') }}</NuxtLink>
    </p>
    <p class="auth-note">
      {{ t('Mot de passe oublié ? Demande un lien de réinitialisation à la personne qui gère le site.') }}
    </p>
  </AuthPanel>
</template>

<style scoped>
.auth-info {
  margin: 0;
  padding: var(--spacing-sm) var(--spacing-md);
  font-size: var(--fs-small);
  color: var(--color-text);
  background-color: var(--color-bg);
  border-left: 4px solid var(--color-primary);
}

.auth-note {
  margin: 0;
  font-size: var(--fs-small);
  color: var(--color-text-soft);
}
</style>
