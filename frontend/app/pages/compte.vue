<script setup lang="ts">
// Mon compte (roadmap etape 26) : une colonne centree, trois cartes (securite,
// preferences, donnees). Le backend redemande le mot de passe actuel pour
// changer celui-ci et pour supprimer le compte.
const { user, isAdmin, setUser } = useAuth()
useHead({ title: () => t('Mon compte') })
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
// Le formulaire s'ouvre sur place ; a la fermeture, le focus revient au bouton.
const passwordOpen = ref(false)
const securityRef = ref<HTMLElement | null>(null)

async function openPassword() {
  passwordOpen.value = true
  await nextTick()
  securityRef.value?.querySelector<HTMLInputElement>('input[name="current-password"]')?.focus()
}

async function closePassword() {
  currentPassword.value = password.value = confirmation.value = ''
  passwordErrors.value = {}
  passwordFailure.value = ''
  passwordOpen.value = false
  await nextTick()
  securityRef.value?.querySelector<HTMLButtonElement>('.account__row button')?.focus()
}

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
    await closePassword()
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
    <header class="account__identity">
      <span class="account__avatar" aria-hidden="true">{{ initials(user?.username ?? '') }}</span>
      <h1>{{ t('Mon compte') }}</h1>
      <dl>
        <div><dt>{{ t('Pseudo') }}</dt><dd>{{ user?.username }}</dd></div>
        <div><dt>{{ t('Adresse e-mail') }}</dt><dd>{{ user?.email ?? t('Non renseignée') }}</dd></div>
        <div v-if="memberSince"><dt>{{ t('Inscription') }}</dt><dd>{{ memberSince }}</dd></div>
        <div><dt>{{ t('Rôle') }}</dt><dd>{{ isAdmin ? t('Administrateur') : t('Membre') }}</dd></div>
      </dl>
    </header>

    <section ref="securityRef" class="account__card" aria-labelledby="account-security">
      <h2 id="account-security">{{ t('Sécurité') }}</h2>
      <div v-if="!passwordOpen" class="account__row">
        <div>
          <h3>{{ t('Mot de passe') }}</h3>
          <p>{{ t('Le changer déconnecte tes autres appareils.') }}</p>
        </div>
        <AppButton variant="outline" size="sm" @click="openPassword">
          {{ t('Changer le mot de passe') }}
        </AppButton>
      </div>
      <div v-else class="account__form">
        <h3>{{ t('Changer de mot de passe') }}</h3>
        <AuthForm
          ref="passwordForm"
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
        <AppButton variant="ghost" size="sm" :disabled="savingPassword" @click="closePassword">
          {{ t('Annuler') }}
        </AppButton>
      </div>
      <div class="account__row">
        <div>
          <h3>{{ t('Autres appareils') }}</h3>
          <p>
            {{ t("Un téléphone perdu, un ordinateur partagé ? Déconnecte tout, sauf l'appareil que tu utilises maintenant.") }}
          </p>
        </div>
        <AppButton variant="outline" size="sm" :disabled="closingSessions" @click="closeOtherSessions">
          {{ t('Déconnecter mes autres appareils') }}
        </AppButton>
      </div>
    </section>

    <section class="account__card" aria-labelledby="account-preferences">
      <h2 id="account-preferences">{{ t('Préférences') }}</h2>
      <div class="account__row">
        <div>
          <h3>{{ t('Langue') }}</h3>
          <p>{{ t('Retenue sur cet appareil.') }}</p>
        </div>
        <LanguageSwitcher class="account__language" />
      </div>
      <div class="account__row">
        <div>
          <h3>{{ t('Thème') }}</h3>
          <p>{{ t('Le thème est retenu sur cet appareil.') }}</p>
        </div>
        <ThemeSwitcher />
      </div>
    </section>

    <section class="account__card" aria-labelledby="account-data">
      <h2 id="account-data">{{ t('Mes données') }}</h2>
      <div class="account__row">
        <div>
          <h3>{{ t('Export') }}</h3>
          <p>
            {{ t('Télécharge ta liste, ta progression, tes notes et ton historique. Ce que le site garde et pourquoi :') }}
            <NuxtLink to="/confidentialite">{{ t('page Confidentialité') }}</NuxtLink>.
          </p>
        </div>
        <AppButton to="/liste/donnees" variant="outline" size="sm">{{ t('Exporter mes données') }}</AppButton>
      </div>
      <div class="account__row">
        <div>
          <h3>{{ t('Suppression du compte') }}</h3>
          <p v-if="isAdmin">
            {{ t("Le compte de l'administrateur ne peut pas être supprimé : le site n'aurait plus personne pour le gérer.") }}
          </p>
          <p v-else>
            {{ t('Ta liste, tes notes, tes tags et ton historique sont effacés définitivement. Les webtoons que tu as ajoutés au catalogue restent, sans lien avec toi.') }}
          </p>
        </div>
        <AppButton v-if="!isAdmin" class="account__delete" variant="outline" size="sm" @click="openDelete">
          {{ t('Supprimer mon compte') }}
        </AppButton>
      </div>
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
.account {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
  max-width: 776px;
}

.account__identity {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-3);
  text-align: center;
}

.account__identity h1 {
  margin: 0;
}

.account__avatar {
  display: grid;
  place-items: center;
  width: 88px;
  height: 88px;
  font-size: 2rem;
  font-weight: 700;
  color: var(--color-primary-ink);
  background-color: var(--color-primary-tint);
  border: 2px solid var(--color-primary);
  border-radius: 50%;
}

.account__identity dl {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--space-3) var(--space-6);
  margin: 0;
}

.account__identity dt {
  font-size: var(--fs-small);
  color: var(--color-text-soft);
}

.account__identity dd {
  margin: 0;
  overflow-wrap: anywhere;
  font-weight: 600;
}

.account__card {
  padding: var(--space-5) 28px var(--space-2);
  background-color: var(--color-surface);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
}

.account__card h2 {
  margin: 0;
  font-size: 1.375rem;
}

.account__card h3 {
  margin: 0;
  font-size: 1rem;
}

.account__card p {
  margin: 0;
  font-size: var(--fs-body);
  color: var(--color-text-soft);
}

.account__card p a {
  color: var(--color-text);
  text-decoration-color: var(--color-accent);
  text-underline-offset: var(--space-1);
}

.account__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-5);
  padding: 20px 0;
}

.account__row + .account__row,
.account__form + .account__row {
  border-top: 1px solid var(--color-border);
}

.account__row .app-button {
  flex-shrink: 0;
  min-height: 44px;
  padding: 0 var(--space-4);
}

.account__row .account__delete {
  border-color: var(--color-rose);
}

.account__language :deep(.app-menu__button) {
  border-color: var(--color-field-border);
}

.account__form {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: 20px 0;
}

.account__form > .app-button {
  align-self: center;
}

@media (max-width: 639px) {
  .account__card {
    padding: 20px 20px var(--space-1);
  }

  .account__row {
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-3);
  }

  /* Bouton a gauche ici : le panneau s'ouvre vers la droite. */
  .account__language :deep(.app-menu__panel) {
    right: auto;
    left: 0;
  }
}
</style>
