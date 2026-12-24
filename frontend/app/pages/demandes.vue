<script setup lang="ts">
import type { SignupRequest } from '~/types/auth'

// Demandes d'inscription (administrateur) : accepter ouvre le compte, refuser
// efface la demande.
definePageMeta({ middleware: 'admin' })

const { user, isAdmin, refresh: refreshUser } = useAuth()
const apiBase = useApiBase()
const toast = useToast()
const {
  data: requests,
  error,
  refresh,
} = await useFetch<SignupRequest[]>(`${apiBase}/signup-requests`, { key: 'signup-requests' })

const busyId = ref<string | null>(null)
const rejecting = ref<SignupRequest | null>(null)
const rejectOpen = computed({
  get: () => rejecting.value !== null,
  set: (value) => {
    if (!value) rejecting.value = null
  },
})

async function answer(request: SignupRequest, accept: boolean) {
  if (busyId.value) return
  busyId.value = request.id
  try {
    const path = `${apiBase}/signup-requests/${request.id}`
    await (accept
      ? $fetch(`${path}/approve`, { method: 'POST' })
      : $fetch(path, { method: 'DELETE' }))
    toast.success(
      accept ? `${request.username} peut maintenant se connecter.` : 'Demande refusée et effacée.'
    )
  } catch (err) {
    toast.error(
      httpStatus(err) === 404
        ? "Cette demande n'existe plus."
        : adminActionErrorMessage(err, "L'enregistrement a échoué. Réessaie dans un instant.")
    )
  } finally {
    rejecting.value = null
    busyId.value = null
    // Liste, et compteur du header.
    await Promise.all([refresh(), refreshUser()])
  }
}

function dateLabel(value: string) {
  return new Date(value).toLocaleDateString('fr-FR', {
    dateStyle: 'long',
    timeZone: 'Europe/Paris',
  })
}
</script>

<template>
  <main class="page">
    <AppPageHeader
      eyebrow="Le site"
      title="Demandes d'inscription"
      subtitle="Accepte les personnes que tu connais. Une demande sans réponse s'efface après 30 jours."
    />
    <div v-if="error" class="error-box" role="alert">
      <p>Impossible de charger les demandes pour le moment.</p>
      <AppButton variant="outline" size="sm" @click="refresh()">Réessayer</AppButton>
    </div>
    <p v-else-if="requests?.length === 0">Aucune demande en attente.</p>
    <ul v-else-if="user && isAdmin" class="requests">
      <li v-for="request in requests" :key="request.id">
        <div class="requests__who">
          <strong>{{ request.username }}</strong>
          <span class="requests__detail">{{ request.email }}, {{ dateLabel(request.requestedAt) }}</span>
          <q v-if="request.note" class="requests__note">{{ request.note }}</q>
        </div>
        <div class="requests__actions">
          <AppButton
            size="sm"
            :disabled="busyId !== null"
            :aria-label="`Accepter ${request.username}`"
            @click="answer(request, true)"
          >
            Accepter
          </AppButton>
          <AppButton
            variant="outline"
            size="sm"
            :disabled="busyId !== null"
            :aria-label="`Refuser ${request.username}`"
            @click="rejecting = request"
          >
            Refuser
          </AppButton>
        </div>
      </li>
    </ul>

    <AppModal v-model:open="rejectOpen" :persistent="busyId !== null">
      <template #title>Refuser cette demande ?</template>
      <p>
        La demande de {{ rejecting?.username }} sera effacée. La personne n'est pas prévenue et
        pourra en refaire une.
      </p>
      <template #actions>
        <AppButton variant="ghost" :disabled="busyId !== null" @click="rejectOpen = false">
          Annuler
        </AppButton>
        <AppButton :disabled="busyId !== null" @click="rejecting && answer(rejecting, false)">
          Refuser la demande
        </AppButton>
      </template>
    </AppModal>
  </main>
</template>

<style scoped>
.requests {
  max-width: 720px;
  margin: 0;
  padding: 0 var(--space-4);
  list-style: none;
  background-color: var(--color-surface);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
}

.requests li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-3) 0;
}

.requests li + li {
  border-top: 1px solid var(--color-line);
}

.requests__who {
  flex: 1 1 260px;
  overflow-wrap: anywhere;
}

.requests__detail,
.requests__note {
  display: block;
  font-size: var(--fs-small);
  color: var(--color-text-soft);
}

.requests__actions {
  display: flex;
  gap: var(--space-2);
}
</style>
