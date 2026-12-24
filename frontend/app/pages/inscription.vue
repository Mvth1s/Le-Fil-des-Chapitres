<script setup lang="ts">
import type { AuthUser } from '~/types/auth'

// Inscription sur invitation (roadmap etape 24) : le lien
// /inscription?token=... est cree par `node ace user:invite`. Le jeton est
// verifie a l'envoi par le backend (inconnu, expire ou deja utilise : meme
// message). Le compte cree est connecte aussitot.
const route = useRoute()
const { setUser } = useAuth()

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

const username = ref('')
const email = ref('')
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
    const user = await $fetch<AuthUser>('/api/auth/register', {
      method: 'POST',
      body: {
        token: token.value,
        username: username.value,
        email: email.value,
        password: password.value,
      },
    })
    setUser(user)
    await navigateTo('/')
  } catch (err) {
    const { token: tokenError, ...fieldErrors } = extractValidationErrors(err)
    errors.value = fieldErrors
    if (tokenError) globalError.value = tokenError
    else if (Object.keys(fieldErrors).length === 0) {
      globalError.value = "L'inscription a échoué. Réessaie dans un instant."
    }
    await form.value?.focusFirstError()
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <AuthPanel title="Inscription" subtitle="Crée ton compte pour suivre tes lectures.">
    <p v-if="!token" class="auth-missing" role="alert">
      Ce lien d'invitation est incomplet. Vérifie que tu as bien copié le lien en entier.
    </p>
    <AuthForm
      v-else
      ref="form"
      submit-label="Créer mon compte"
      :submitting="submitting"
      :global-error="globalError"
      @submit="handleSubmit"
    >
      <AppInput
        v-model="username"
        label="Pseudo"
        name="username"
        autocomplete="username"
        :hint="`De ${USERNAME_MIN_LENGTH} à ${USERNAME_MAX_LENGTH} caractères : lettres sans accent, chiffres, point, tiret, tiret bas.`"
        :error="errors.username"
      />
      <AppInput
        v-model="email"
        label="Adresse e-mail"
        type="email"
        name="email"
        autocomplete="email"
        :error="errors.email"
      />
      <AppInput
        v-model="password"
        label="Mot de passe"
        type="password"
        name="new-password"
        autocomplete="new-password"
        :hint="`${PASSWORD_MIN_LENGTH} caractères minimum.`"
        :error="errors.password"
      />
      <AppInput
        v-model="confirmation"
        label="Confirme le mot de passe"
        type="password"
        name="confirm-password"
        autocomplete="new-password"
        :error="errors.confirmation"
      />
    </AuthForm>
    <p class="auth-note">
      Déjà inscrit ? <NuxtLink :to="LOGIN_PATH">Se connecter</NuxtLink>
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
