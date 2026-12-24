<script setup lang="ts">
import type { TagWithCount } from '~/types/tag'
import type { UserWebtoon } from '~/types/user-webtoon'

// Gestion des tags personnels (roadmap etape 18). Sous-page de "Ma liste" :
// la navigation marque "Ma liste" comme section courante, et la liste de
// lecture renvoie ici par son lien "Gérer mes tags".
const apiBase = useApiBase()
const toast = useToast()
const {
  data: tags,
  pending,
  error,
  refresh,
} = await useFetch<TagWithCount[]>(`${apiBase}/user/tags`, { key: 'user-tags' })

// Liste de lecture deja chargee (cle partagee avec pages/liste/index.vue) :
// un renommage ou une suppression y est repercute sans attendre un
// rechargement, pour que les cartes et le filtre restent a jour.
const { data: cachedList } = useNuxtData<UserWebtoon[]>('user-list')

function syncCachedList(transform: (entry: UserWebtoon) => UserWebtoon) {
  if (cachedList.value) cachedList.value = cachedList.value.map(transform)
}

const limitReached = computed(() => (tags.value?.length ?? 0) >= TAGS_PER_USER_LIMIT)

// Une seule modale de formulaire pour la creation et la modification.
const formOpen = ref(false)
const formTarget = ref<TagWithCount | null>(null)
const formErrors = ref<Record<string, string>>({})
const formGlobalError = ref('')
const saving = ref(false)

const otherNames = computed(() =>
  (tags.value ?? []).filter((tag) => tag.id !== formTarget.value?.id).map((tag) => tag.name)
)

function openForm(tag: TagWithCount | null) {
  formTarget.value = tag
  formErrors.value = {}
  formGlobalError.value = ''
  formOpen.value = true
}

async function handleSubmit(payload: TagFormValues) {
  if (saving.value) return
  saving.value = true
  formErrors.value = {}
  formGlobalError.value = ''
  const target = formTarget.value
  try {
    const saved = await $fetch<TagWithCount>(
      target ? `${apiBase}/user/tags/${target.id}` : `${apiBase}/user/tags`,
      { method: target ? 'PUT' : 'POST', body: payload }
    )
    // data de useFetch est un shallowRef : on remplace le tableau.
    const others = (tags.value ?? []).filter((tag) => tag.id !== saved.id)
    tags.value = sortTagsByName([...others, saved])
    if (target) {
      const { entriesCount: _count, ...tag } = saved
      syncCachedList((entry) => ({
        ...entry,
        tags: sortTagsByName(entry.tags.map((item) => (item.id === tag.id ? tag : item))),
      }))
    }
    formOpen.value = false
    toast.success(target ? t('Le tag a été modifié.') : t('Le tag a été créé.'))
  } catch (err) {
    formErrors.value = extractValidationErrors(err)
    if (Object.keys(formErrors.value).length === 0) {
      formGlobalError.value =
        extractBusinessError(err) ?? t("L'enregistrement a échoué. Réessaie dans un instant.")
    }
  } finally {
    saving.value = false
  }
}

// Suppression : confirmation, le tag est retire des entrees, les entrees restent.
const removeOpen = ref(false)
const removeTarget = ref<TagWithCount | null>(null)
const removing = ref(false)

function askRemove(tag: TagWithCount) {
  removeTarget.value = tag
  removeOpen.value = true
}

async function handleRemove() {
  const target = removeTarget.value
  if (!target || removing.value) return
  removing.value = true
  try {
    await $fetch(`${apiBase}/user/tags/${target.id}`, { method: 'DELETE' })
    tags.value = (tags.value ?? []).filter((tag) => tag.id !== target.id)
    syncCachedList((entry) => ({
      ...entry,
      tags: entry.tags.filter((tag) => tag.id !== target.id),
    }))
    removeOpen.value = false
    toast.success(t('Le tag a été supprimé.'))
  } catch {
    toast.error(t('La suppression a échoué. Réessaie dans un instant.'))
  } finally {
    removing.value = false
  }
}

function entriesLabel(count: number) {
  return count === 0 ? t('Aucun titre') : countLabel(count, 'titre', 'titres')
}
</script>

<template>
  <main class="page">
    <AppPageHeader
      :eyebrow="t('Ton fil')"
      :title="t('Mes tags')"
      :subtitle="t('Classe tes lectures selon tes propres critères. Un tag supprimé disparaît de tes titres, qui restent dans ta liste.')"
    >
      <template #actions>
        <AppButton
          variant="secondary"
          size="sm"
          :aria-disabled="limitReached"
          @click="!limitReached && openForm(null)"
        >
          {{ t('Nouveau tag') }}
        </AppButton>
      </template>
    </AppPageHeader>

    <p class="back">
      <NuxtLink to="/liste" class="back__link">{{ t('Retour à ma liste') }}</NuxtLink>
    </p>

    <p v-if="limitReached" class="text-secondary">
      {{ t('Tu as atteint la limite de {0} tags. Supprime un tag pour en créer un autre.', [TAGS_PER_USER_LIMIT]) }}
    </p>

    <p v-if="pending" class="text-secondary">{{ t('Chargement des tags...') }}</p>

    <div v-else-if="error" class="error-box">
      <p>{{ t('Impossible de charger tes tags pour le moment.') }}</p>
      <AppButton variant="outline" size="sm" @click="refresh()">{{ t('Réessayer') }}</AppButton>
    </div>

    <div v-else-if="!tags?.length" class="empty">
      <h2>{{ t('Aucun tag pour le moment') }}</h2>
      <p>{{ t('Crée un tag ("relecture", "coup de cœur"...), puis attribue-le depuis ta liste.') }}</p>
      <AppButton variant="outline" size="sm" @click="openForm(null)">{{ t('Créer un tag') }}</AppButton>
    </div>

    <ul v-else class="tag-list" :aria-label="t('Mes tags')">
      <li v-for="tag in tags" :key="tag.id" class="tag-row">
        <TagPill :name="tag.name" :color="tag.color" />
        <span class="tag-row__count">{{ entriesLabel(tag.entriesCount) }}</span>
        <span class="tag-row__actions">
          <AppButton variant="ghost" size="sm" :aria-label="t('Modifier le tag {0}', [tag.name])" @click="openForm(tag)">
            {{ t('Modifier') }}
          </AppButton>
          <AppButton variant="ghost" size="sm" :aria-label="t('Supprimer le tag {0}', [tag.name])" @click="askRemove(tag)">
            {{ t('Supprimer') }}
          </AppButton>
        </span>
      </li>
    </ul>

    <AppModal v-model:open="formOpen" :persistent="saving">
      <template #title>{{ formTarget ? t('Modifier le tag') : t('Nouveau tag') }}</template>
      <TagForm
        :key="formTarget?.id ?? 'new'"
        :tag="formTarget"
        :existing-names="otherNames"
        :errors="formErrors"
        :global-error="formGlobalError"
        :submitting="saving"
        @submit="handleSubmit"
        @cancel="formOpen = false"
      />
    </AppModal>

    <AppModal v-model:open="removeOpen" :persistent="removing">
      <template #title>{{ t('Supprimer ce tag ?') }}</template>
      <p>
        {{ t('Le tag {0} sera retiré de {1}. Les titres restent dans ta liste.', [removeTarget?.name, removeTarget?.entriesCount === 1 ? t('ton titre') : t('tes titres')]) }}
      </p>
      <template #actions>
        <AppButton
          variant="outline"
          size="sm"
          :aria-disabled="removing"
          @click="!removing && (removeOpen = false)"
        >
          {{ t('Annuler') }}
        </AppButton>
        <AppButton variant="secondary" size="sm" :aria-disabled="removing" @click="handleRemove">
          {{ removing ? t('Suppression...') : t('Supprimer') }}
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

.tag-list {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
  background-color: var(--color-surface);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
}

.tag-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-4);
  padding: var(--space-3) var(--space-4);
}

.tag-row + .tag-row {
  border-top: 1px solid var(--color-line);
}

.tag-row__count {
  font-size: var(--fs-small);
  font-style: italic;
  color: var(--color-text-soft);
}

.tag-row__actions {
  display: flex;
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
