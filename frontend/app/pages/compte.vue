<script setup lang="ts">
// Mon compte (roadmap etape 26) : mot de passe, autres appareils, theme,
// donnees et suppression. Le backend redemande le mot de passe actuel pour
// changer celui-ci et pour supprimer le compte.
const { user, isAdmin, setUser } = useAuth()
const toast = useToast()

const memberSince = computed(() => {
  const date = user.value?.createdAt
  return date
    ? new Date(date).toLocaleDateString(dateLocale(), { dateStyle: 'long', timeZone: 'Europe/Paris' })
    : null
})

/** 422 : erreurs par champ. 429 : delai donne par le backend. */
function readFailure(error: unknown, fallback: string) {
  const fields = extractValidationErrors(error)
  if (Object.keys(fields).length > 0) return { fields, message: '' }
  const message = (error as { data?: { message?: string } } | undefined)?.data?.message
  const status = httpStatus(error)
  return { fields, message: message && (status === 429 || status === 409) ? translateMessage(message) : fallback }
}

type FormHandle = { focusFirstError: () => Promise<void> } | null

// Mot de passe.
const currentPassword = ref('')
const password = ref('')
const confirmation = ref('')
const passwordErrors = ref<Record<string, string>>({})
const passwordFailure = ref('')
const savingPassword = ref(false)
const passwordForm = ref<FormHandle>(null)

async function changePassword() {
  passwordFailure.value = ''
  passwordErrors.value = newPasswordErrors(password.value, confirmation.value, user.value ?? {})
  if (!currentPassword.value) {
    passwordErrors.value.currentPassword = t('Indique ton mot de passe actuel.')
  }
  if (Object.keys(passwordErrors.value).length > 0) {
    await passwordForm.value?.focusFirstError()
    return
  }
  savingPassword.value = true
  try {
    await $fetch('/api/user/password', {
      method: 'PUT',
      body: { currentPassword: currentPassword.value, password: password.value },
    })
    currentPassword.value = password.value = confirmation.value = ''
    toast.success(t('Mot de passe changé. Tes autres appareils sont déconnectés.'))
  } catch (error) {
    const failure = readFailure(error, t('Le changement a échoué. Réessaie dans un instant.'))
    passwordErrors.value = failure.fields
    passwordFailure.value = failure.message
    await passwordForm.value?.focusFirstError()
  } finally {
    savingPassword.value = false
  }
}

// Autres appareils.
const closingSessions = ref(false)
async function closeOtherSessions() {
  if (closingSessions.value) return
  closingSessions.value = true
  try {
    const { closed } = await $fetch<{ closed: number }>('/api/user/sessions', { method: 'DELETE' })
    toast.success(
      closed === 0
        ? t("Aucun autre appareil n'était connecté.")
        : closed === 1
          ? t('Un autre appareil a été déconnecté.')
          : t('{0} autres appareils ont été déconnectés.', [closed])
    )
  } catch {
    toast.error(t('La déconnexion des autres appareils a échoué. Réessaie dans un instant.'))
  } finally {
    closingSessions.value = false
  }
}

// Suppression du compte.
const deleteOpen = ref(false)
const deletePassword = ref('')
const deleteErrors = ref<Record<string, string>>({})
const deleteFailure = ref('')
const deleting = ref(false)
const deleteForm = ref<FormHandle>(null)

function openDelete() {
  deletePassword.value = ''
  deleteErrors.value = {}
  deleteFailure.value = ''
  deleteOpen.value = true
}

async function deleteAccount() {
  deleteFailure.value = ''
  deleteErrors.value = deletePassword.value
    ? {}
    : { currentPassword: t('Indique ton mot de passe actuel.') }
  if (!deletePassword.value) {
    await deleteForm.value?.focusFirstError()
    return
  }
  deleting.value = true
  try {
    await $fetch('/api/user/account', {
      method: 'DELETE',
      body: { currentPassword: deletePassword.value },
    })
    deleteOpen.value = false
    setUser(null)
    toast.success(t('Ton compte et tes données ont été supprimés.'))
    await navigateTo('/catalogue')
  } catch (error) {
    const failure = readFailure(error, t("La suppression a échoué : ton compte n'a pas été touché."))
    deleteErrors.value = failure.fields
    deleteFailure.value = failure.message
    deletePassword.value = ''
    await deleteForm.value?.focusFirstError()
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <main class="page account">
    <AppPageHeader
      :eyebrow="t('Ton fil')"
      :title="t('Mon compte')"
      :subtitle="t('Tes informations, ta sécurité et tes données.')"
    />

    <section class="account__card" aria-labelledby="account-info">
      <h2 id="account-info">{{ t('Mes informations') }}</h2>
      <dl class="account__details">
        <div><dt>{{ t('Pseudo') }}</dt><dd>{{ user?.username }}</dd></div>
        <div><dt>{{ t('Adresse e-mail') }}</dt><dd>{{ user?.email ?? t('Non renseignée') }}</dd></div>
        <div v-if="memberSince"><dt>{{ t('Inscription') }}</dt><dd>{{ memberSince }}</dd></div>
        <div><dt>{{ t('Rôle') }}</dt><dd>{{ isAdmin ? t('Administrateur') : t('Membre') }}</dd></div>
      </dl>
      <div v-if="isAdmin">
        <AppButton to="/demandes" variant="outline" size="sm">{{ t("Demandes d'inscription") }}</AppButton>
      </div>
    </section>

    <section class="account__card" aria-labelledby="account-password">
      <h2 id="account-password">{{ t('Changer de mot de passe') }}</h2>
      <AuthForm
        ref="passwordForm"
        class="account__form"
        :submit-label="t('Changer le mot de passe')"
        :submitting="savingPassword"
        :global-error="passwordFailure"
        @submit="changePassword"
      >
        <!-- Pour les gestionnaires de mots de passe : quel compte est modifie. -->
        <input
          type="text"
          name="username"
          autocomplete="username"
          :value="user?.username"
          readonly
          hidden
        >
        <AppInput
          v-model="currentPassword"
          :label="t('Mot de passe actuel')"
          type="password"
          name="current-password"
          autocomplete="current-password"
          :error="passwordErrors.currentPassword"
        />
        <AppInput
          v-model="password"
          :label="t('Nouveau mot de passe')"
          type="password"
          name="new-password"
          autocomplete="new-password"
          :hint="t('Par exemple trois ou quatre mots sans rapport.')"
          :error="passwordErrors.password"
        />
        <PasswordRules
          :password="password"
          :username="user?.username"
          :email="user?.email ?? undefined"
        />
        <AppInput
          v-model="confirmation"
          :label="t('Confirme le mot de passe')"
          type="password"
          name="confirm-password"
          autocomplete="new-password"
          :error="passwordErrors.confirmation"
        />
      </AuthForm>
    </section>

    <section class="account__card" aria-labelledby="account-sessions">
      <h2 id="account-sessions">{{ t('Mes appareils') }}</h2>
      <p>
        {{ t("Un téléphone perdu, un ordinateur partagé ? Déconnecte tout, sauf l'appareil que tu utilises maintenant.") }}
      </p>
      <div>
        <AppButton
          variant="outline"
          size="sm"
          :disabled="closingSessions"
          @click="closeOtherSessions"
        >
          {{ t('Déconnecter mes autres appareils') }}
        </AppButton>
      </div>
    </section>

    <section class="account__card" aria-labelledby="account-theme">
      <h2 id="account-theme">{{ t('Apparence') }}</h2>
      <p>{{ t('Le thème est retenu sur cet appareil.') }}</p>
      <div><ThemeSwitcher /></div>
    </section>

    <section class="account__card" aria-labelledby="account-data">
      <h2 id="account-data">{{ t('Mes données') }}</h2>
      <p>
        {{ t('Télécharge ta liste, ta progression, tes notes et ton historique. Ce que le site garde et pourquoi :') }} <NuxtLink to="/confidentialite">{{ t('page Confidentialité') }}</NuxtLink>.
      </p>
      <div><AppButton to="/liste/donnees" variant="outline" size="sm">{{ t('Exporter mes données') }}</AppButton></div>
    </section>

    <section class="account__card account__card--danger" aria-labelledby="account-delete">
      <h2 id="account-delete">{{ t('Supprimer mon compte') }}</h2>
      <p v-if="isAdmin">
        {{ t("Le compte de l'administrateur ne peut pas être supprimé : le site n'aurait plus personne pour le gérer.") }}
      </p>
      <template v-else>
        <p>
          {{ t('Ta liste, tes notes, tes tags et ton historique sont effacés définitivement. Les webtoons que tu as ajoutés au catalogue restent, sans lien avec toi.') }}
        </p>
        <div>
          <AppButton variant="outline" size="sm" @click="openDelete">{{ t('Supprimer mon compte') }}</AppButton>
        </div>
      </template>
    </section>

    <AppModal v-model:open="deleteOpen" :persistent="deleting">
      <template #title>{{ t('Supprimer définitivement ton compte ?') }}</template>
      <p>
        {{ t('Cette action est irréversible. Pense à') }}
        <NuxtLink to="/liste/donnees">{{ t('exporter tes données') }}</NuxtLink> {{ t('avant.') }}
      </p>
      <AuthForm
        ref="deleteForm"
        :submit-label="t('Supprimer définitivement')"
        :submitting="deleting"
        :global-error="deleteFailure"
        @submit="deleteAccount"
      >
        <AppInput
          v-model="deletePassword"
          :label="t('Ton mot de passe')"
          type="password"
          name="current-password"
          autocomplete="current-password"
          :error="deleteErrors.currentPassword"
        />
      </AuthForm>
      <template #actions>
        <AppButton variant="ghost" :disabled="deleting" @click="deleteOpen = false">
          {{ t('Annuler') }}
        </AppButton>
      </template>
    </AppModal>
  </main>
</template>

<style scoped>
.account__card {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  max-width: 720px;
  margin-bottom: var(--space-5);
  padding: var(--space-5);
  background-color: var(--color-surface);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
}

.account__card--danger {
  border-left: 4px solid var(--color-rose);
}

.account__card h2 {
  margin: 0;
  font-size: var(--fs-h3);
}

.account__card p {
  margin: 0;
}

.account__card p a {
  color: var(--color-text);
  text-decoration-color: var(--color-accent);
  text-underline-offset: var(--space-1);
}

.account__form {
  max-width: 440px;
}

.account__details {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: var(--space-3) var(--space-5);
  margin: 0;
}

.account__details dt {
  font-size: var(--fs-small);
  color: var(--color-text-soft);
}

.account__details dd {
  margin: 0;
  overflow-wrap: anywhere;
  font-weight: 600;
}
</style>
