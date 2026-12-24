<script setup lang="ts">
import type { TrashedWebtoon } from '~/types/webtoon'

// Reservee a l'administrateur (roadmap etape 25) : middleware/admin.ts.
definePageMeta({ middleware: 'admin' })

// Corbeille (roadmap etape 19). Sous-page du catalogue : la navigation
// marque "Catalogue" comme section courante, et le catalogue renvoie ici
// par son bouton "Corbeille". GET /api/trash purge d'abord les elements
// expires (plus de 30 jours) : la liste affichee est toujours a jour.
const apiBase = useApiBase()
const toast = useToast()
const { restore } = useWebtoonRestore()
const {
  data: items,
  pending,
  error,
  refresh,
} = await useFetch<TrashedWebtoon[]>(`${apiBase}/trash`, { key: 'trash' })

const listRef = ref<HTMLElement | null>(null)

/**
 * Retire l'element de la liste, puis deplace le focus : sans cela il serait
 * perdu avec le bouton qui vient de disparaitre (clavier, lecteur d'ecran).
 * Cible : la ligne suivante (meme index apres retrait), sinon la
 * precedente, sinon le titre de la page (corbeille videe).
 */
async function removeFromList(id: string) {
  const index = (items.value ?? []).findIndex((item) => item.id === id)
  // data de useFetch est un shallowRef : on remplace le tableau.
  items.value = (items.value ?? []).filter((item) => item.id !== id)
  await nextTick()
  const rows = listRef.value?.querySelectorAll<HTMLElement>('.trash-row') ?? []
  const target = rows[index] ?? rows[index - 1]
  if (target) target.focus()
  else document.querySelector<HTMLElement>('.app-page-header__title')?.focus()
}

// Une seule action a la fois par element (double clic, clic pendant la
// requete) : identifiants des elements en cours de traitement.
const busyIds = ref(new Set<string>())

async function handleRestore(item: TrashedWebtoon) {
  if (busyIds.value.has(item.id)) return
  busyIds.value = new Set(busyIds.value).add(item.id)
  try {
    if (await restore(item.id, item.title)) await removeFromList(item.id)
  } finally {
    const next = new Set(busyIds.value)
    next.delete(item.id)
    busyIds.value = next
  }
}

// Suppression definitive : confirmation obligatoire, irreversible.
const removeOpen = ref(false)
const removeTarget = ref<TrashedWebtoon | null>(null)
const removing = ref(false)

function askRemove(item: TrashedWebtoon) {
  removeTarget.value = item
  removeOpen.value = true
}

async function handleRemove() {
  const target = removeTarget.value
  if (!target || removing.value) return
  removing.value = true
  try {
    await $fetch(`${apiBase}/trash/${target.id}`, { method: 'DELETE' })
    // Modale fermee d'abord : son retour de focus (vers le bouton retire)
    // passe avant celui de removeFromList.
    removeOpen.value = false
    await removeFromList(target.id)
    toast.success(`${target.title} a été supprimé définitivement.`)
  } catch (error) {
    toast.error(adminActionErrorMessage(error, 'La suppression a échoué. Réessaie dans un instant.'))
  } finally {
    removing.value = false
  }
}
</script>

<template>
  <main class="page">
    <AppPageHeader
      eyebrow="La bibliothèque"
      title="Corbeille"
      subtitle="Les webtoons supprimés restent ici jusqu'à leur date de suppression définitive. Restaure-les pour retrouver ta progression, ta note et ton historique à l'identique."
    />

    <p class="back">
      <NuxtLink to="/catalogue" class="back__link">Retour au catalogue</NuxtLink>
    </p>

    <p v-if="pending" class="text-secondary">Chargement de la corbeille...</p>

    <div v-else-if="error" class="error-box" role="alert">
      <!-- Droits retires depuis l'ouverture de la session (roadmap etape 25). -->
      <p v-if="error.statusCode === 403">{{ ADMIN_ONLY_MESSAGE }}</p>
      <template v-else>
        <p>Impossible de charger la corbeille pour le moment.</p>
        <AppButton variant="outline" size="sm" @click="refresh()">Réessayer</AppButton>
      </template>
    </div>

    <div v-else-if="!items?.length" class="empty">
      <h2>La corbeille est vide</h2>
      <p>Un webtoon supprimé depuis sa fiche apparaît ici, prêt à être restauré.</p>
      <AppButton to="/catalogue" variant="outline" size="sm">Voir le catalogue</AppButton>
    </div>

    <ul v-else ref="listRef" class="trash-list" aria-label="Webtoons dans la corbeille">
      <!-- tabindex="-1" : cible de focus apres une restauration ou une
           suppression (voir removeFromList). -->
      <li v-for="item in items" :key="item.id" class="trash-row" tabindex="-1">
        <div class="trash-row__info">
          <h2 class="trash-row__title">{{ item.title }}</h2>
          <p class="trash-row__meta">{{ item.author }}</p>
          <p class="trash-row__meta">
            Supprimé le {{ formatTrashDate(item.deletedAt) }}.
            {{ purgeLabel(item.purgeAt) }}.
          </p>
        </div>
        <span class="trash-row__actions">
          <AppButton
            variant="outline"
            size="sm"
            :aria-label="`Restaurer ${item.title}`"
            :aria-disabled="busyIds.has(item.id)"
            @click="handleRestore(item)"
          >
            {{ busyIds.has(item.id) ? 'Restauration...' : 'Restaurer' }}
          </AppButton>
          <AppButton
            variant="ghost"
            size="sm"
            :aria-label="`Supprimer définitivement ${item.title}`"
            @click="askRemove(item)"
          >
            Supprimer définitivement
          </AppButton>
        </span>
      </li>
    </ul>

    <AppModal v-model:open="removeOpen" :persistent="removing">
      <template #title>Supprimer définitivement ?</template>
      <p>
        {{ removeTarget?.title }} sera supprimé pour de bon, avec la progression, la note, le
        commentaire et l'historique de lecture de tous les comptes qui le suivent. Cette action est
        irréversible.
      </p>
      <template #actions>
        <AppButton
          variant="outline"
          size="sm"
          :aria-disabled="removing"
          @click="!removing && (removeOpen = false)"
        >
          Annuler
        </AppButton>
        <AppButton variant="secondary" size="sm" :aria-disabled="removing" @click="handleRemove">
          {{ removing ? 'Suppression...' : 'Supprimer définitivement' }}
        </AppButton>
      </template>
    </AppModal>
  </main>
</template>

<style scoped>
.back {
  margin: calc(-1 * var(--space-4)) 0 var(--space-5);
}

.back__link {
  font-size: var(--fs-small);
  font-style: italic;
  color: var(--color-text);
  text-decoration: underline;
  text-decoration-color: var(--color-accent);
  text-underline-offset: var(--space-1);
}

.trash-list {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
  background-color: var(--color-surface);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
}

.trash-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3) var(--space-4);
  padding: var(--space-4);
}

.trash-row:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: -2px;
}

.trash-row + .trash-row {
  border-top: 1px solid var(--color-line);
}

.trash-row__info {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 0;
}

.trash-row__title {
  margin: 0;
  font-size: var(--fs-h3);
  overflow-wrap: anywhere;
}

/* --color-text-soft sur blanc : 6.9:1. */
.trash-row__meta {
  margin: 0;
  font-size: var(--fs-small);
  color: var(--color-text-soft);
}

.trash-row__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin-left: auto;
}

.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-6);
  text-align: center;
  background-color: var(--color-surface);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
}

.empty h2 {
  margin: 0;
  font-size: var(--fs-h3);
}

.empty p {
  max-width: 380px;
  margin: 0 0 var(--space-2);
  font-size: var(--fs-small);
  color: var(--color-text-soft);
}

.error-box {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-2);
}
</style>
