<script setup lang="ts">
import type { AuthUser } from '~/types/auth'

// Inscription ouverte : la demande attend l'accord de l'administrateur (page
// /demandes). Avec un lien d'invitation (/inscription?token=..., cree par
// `node ace user:invite`), le compte est actif et connecte aussitot.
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
const note = ref('')
// Champ piege : invisible, seul un robot le remplit.
const website = ref('')
const requested = ref(false)
const confirmation = ref('')
const errors = ref<Record<string, string>>({})
const globalError = ref('')
const submitting = ref(false)
const form = ref<{ focusFirstError: () => Promise<void> } | null>(null)

async function handleSubmit() {
  errors.value = {}
  globalError.value = ''
  const local = newPasswordErrors(password.value, confirmation.value, {
    username: username.value,
    email: email.value,
  })
  if (Object.keys(local).length > 0) {
    errors.value = local
    await form.value?.focusFirstError()
    return
  }
  submitting.value = true
  try {
    const result = await $fetch<AuthUser | { status: 'pending' }>('/api/auth/register', {
      method: 'POST',
      body: {
        username: username.value,
        email: email.value,
        password: password.value,
        ...(token.value
          ? { token: token.value }
          : { note: note.value, website: website.value }),
      },
    })
    if ('status' in result) {
      requested.value = true
      return
    }
    setUser(result)
    await navigateTo('/')
  } catch (err) {
    const { token: tokenError, ...fieldErrors } = extractValidationErrors(err)
    errors.value = fieldErrors
    if (tokenError) globalError.value = tokenError
    else if (Object.keys(fieldErrors).length === 0) {
      // 429 et 503 : le backend explique (trop d'essais, trop de demandes).
      const message = (err as { data?: { message?: string } }).data?.message
      globalError.value =
        message && [429, 503].includes(httpStatus(err) ?? 0)
          ? translateMessage(message)
          : t("L'inscription a échoué. Réessaie dans un instant.")
    }
    await form.value?.focusFirstError()
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <AuthPanel :title="t('Inscription')" :subtitle="t('Crée ton compte pour suivre tes lectures.')">
    <div v-if="requested" class="auth-done" role="status">
      <p><strong>{{ t('Ta demande est envoyée.') }}</strong></p>
      <p>
        {{ t("La personne qui gère le site doit l'accepter. Tu ne recevras pas d'e-mail : reviens te connecter avec ton pseudo et ton mot de passe.") }}
      </p>
    </div>
    <AuthForm
      v-else
      ref="form"
      :submit-label="token ? t('Créer mon compte') : t('Envoyer ma demande')"
      :submitting="submitting"
      :global-error="globalError"
      @submit="handleSubmit"
    >
      <AppInput
        v-model="username"
        :label="t('Pseudo')"
        name="username"
        autocomplete="username"
        :hint="t('De {0} à {1} caractères : lettres sans accent, chiffres, point, tiret, tiret bas.', [USERNAME_MIN_LENGTH, USERNAME_MAX_LENGTH])"
        :error="errors.username"
      />
      <AppInput
        v-model="email"
        :label="t('Adresse e-mail')"
        type="email"
        name="email"
        autocomplete="email"
        :error="errors.email"
      />
      <AppInput
        v-model="password"
        :label="t('Mot de passe')"
        type="password"
        name="new-password"
        autocomplete="new-password"
        :error="errors.password"
      />
      <PasswordRules :password="password" :username="username" :email="email" />
      <AppInput
        v-model="confirmation"
        :label="t('Confirme le mot de passe')"
        type="password"
        name="confirm-password"
        autocomplete="new-password"
        :error="errors.confirmation"
      />
      <template v-if="!token">
        <AppInput
          v-model="note"
          :label="t('Qui es-tu ? (facultatif)')"
          name="note"
          autocomplete="off"
          :hint="t('Un mot pour que la personne qui gère le site te reconnaisse.')"
          :error="errors.note"
        />
        <div class="auth-trap" aria-hidden="true">
          <label>{{ t('Ne pas remplir') }}<input v-model="website" name="website" tabindex="-1" autocomplete="off"></label>
        </div>
        <p class="auth-note">
          {{ t('Ton compte sera actif une fois ta demande acceptée. Ce que le site garde :') }}
          <NuxtLink to="/confidentialite">{{ t('page Confidentialité') }}</NuxtLink>.
        </p>
      </template>
    </AuthForm>
    <p class="auth-note">
      {{ t('Déjà inscrit ?') }} <NuxtLink :to="LOGIN_PATH">{{ t('Se connecter') }}</NuxtLink>
    </p>
  </AuthPanel>
</template>

<style scoped>
.auth-done {
  padding: var(--spacing-sm) var(--spacing-md);
  color: var(--color-text);
  background-color: var(--color-bg);
  border-left: 4px solid var(--color-primary);
}

.auth-done p {
  margin: 0 0 var(--space-2);
}

.auth-trap {
  position: absolute;
  left: -9999px;
}

.auth-note {
  margin: 0;
  font-size: var(--fs-small);
  color: var(--color-text-soft);
}
</style>
