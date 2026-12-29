<script setup lang="ts">
import type {
  Genre,
  LookupDetails,
  WebtoonCoverChange,
  WebtoonFormPayload,
} from '~/types/webtoon'

const apiBase = useApiBase()
const router = useRouter()
const toast = useToast()
const { uploadCover } = useCoverUpload()
const { isAdmin } = useAuth()
const errors = ref<Record<string, string>>({})
const submitting = ref(false)
const uploading = ref(false)
const submitLabel = computed(() =>
  uploading.value ? t('Envoi de la couverture...') : t('Ajouter au catalogue')
)

const { data: genres } = await useFetch<Genre[]>(`${apiBase}/genres`, { key: 'genres' })

// Trois etapes portees par l'adresse, pour que "Precedent" fonctionne :
// recherche, fiche trouvee (?source=), saisie a la main (?manuel=1).
const route = useRoute()
const sourceId = computed(() => {
  const value = queryValue(route.query, 'source')
  return /^[0-9a-z]{1,12}$/.test(value) ? value : ''
})
const manual = computed(() => queryValue(route.query, 'manuel') === '1')
const details = shallowRef<LookupDetails | null>(null)
const loadFailure = ref('')
const editing = ref(false)
const choice = ref<ListChoiceValue>({ add: true, status: 'plan_to_read', link: '' })
const linkError = ref('')

async function loadDetails() {
  const id = sourceId.value
  details.value = null
  loadFailure.value = ''
  editing.value = false
  errors.value = {}
  if (!id) return
  try {
    const found = await $fetch<LookupDetails>(`${apiBase}/catalogue-lookup/${id}`)
    // Une autre fiche a pu etre choisie entre-temps.
    if (sourceId.value !== id) return
    details.value = found
    await nextTick()
    document.getElementById('preview-title')?.focus()
  } catch (error) {
    if (sourceId.value === id) loadFailure.value = lookupFailure(error)
  }
}
onMounted(loadDetails)
watch(sourceId, loadDetails)

const prefill = computed(() =>
  details.value ? { ...details.value, author: details.value.author ?? '' } : undefined
)

async function addAsIs() {
  if (!details.value) return
  await handleSubmit(lookupPayload(details.value), { file: null, remove: false })
  // Refus du serveur : le formulaire montre le champ en cause.
  if (Object.keys(errors.value).length > 0) editing.value = true
}

// La couverture envoyee a besoin de l'id du webtoon : elle part APRES la
// creation (roadmap etape 21). Si son envoi echoue, le webtoon existe deja :
// on va sur sa fiche avec un message, la couverture se renvoie depuis la
// page de modification.
async function handleSubmit(payload: WebtoonFormPayload, cover: WebtoonCoverChange) {
  if (submitting.value) return
  errors.value = {}
  linkError.value = choice.value.add ? personalLinkError(choice.value.link) : ''
  if (linkError.value) return
  submitting.value = true
  try {
    let webtoon: { id: string }
    try {
      webtoon = await $fetch<{ id: string }>(`${apiBase}/webtoons`, {
        method: 'POST',
        body: payload,
      })
    } catch (error) {
      errors.value = extractValidationErrors(error)
      if (Object.keys(errors.value).length === 0) {
        toast.error(t("L'enregistrement a échoué. Réessaie dans un instant."))
      }
      return
    }
    if (cover.file) {
      uploading.value = true
      try {
        await uploadCover(webtoon.id, cover.file)
      } catch (error) {
        // Roadmap etape 25 : seul l'administrateur modifie une fiche. Un
        // autre compte ne peut renvoyer la couverture que juste apres la
        // creation (15 minutes) : il lui faut l'aide de l'administrateur.
        const retry = isAdmin.value
          ? t('Tu peux la renvoyer depuis « Modifier ».')
          : t("Demande à l'administrateur de l'ajouter.")
        toast.error(
          t("Webtoon ajouté, mais la couverture n'a pas été envoyée : {0} {1}", [coverUploadErrorMessage(error), retry])
        )
      }
    }
    if (choice.value.add) await addToList(webtoon.id)
    await router.push(`/catalogue/${webtoon.id}`)
  } finally {
    uploading.value = false
    submitting.value = false
  }
}

// La fiche existe deja a ce stade : un echec ici se rattrape sur la fiche.
async function addToList(webtoonId: string) {
  try {
    await $fetch(`${apiBase}/user/list`, {
      method: 'POST',
      body: {
        webtoonId,
        status: choice.value.status,
        readingLanguage: currentLocale(),
        personalLink: choice.value.link.trim() || undefined,
      },
    })
  } catch {
    toast.error(t("Webtoon ajouté au catalogue, mais pas à ta liste. Réessaie depuis sa fiche."))
  }
}
</script>

<template>
  <main class="page page--form">
    <NuxtLink v-if="sourceId || manual" to="/catalogue/new" class="back-link text-secondary">
      {{ t('← Chercher un autre titre') }}
    </NuxtLink>
    <NuxtLink v-else to="/catalogue" class="back-link text-secondary">{{ t('← Retour au catalogue') }}</NuxtLink>
    <AppPageHeader
      :eyebrow="t('Catalogue')"
      :title="t('Ajouter un webtoon')"
      :subtitle="t('Le titre rejoint le catalogue commun à tous, et ses chapitres sont suivis chaque nuit.')"
    />

    <!-- v-show : les resultats restent la au retour. -->
    <WebtoonLookup v-show="!sourceId && !manual" />

    <template v-if="sourceId && !editing">
      <p v-if="loadFailure" class="notice" role="alert">
        {{ loadFailure }}
        <NuxtLink :to="{ path: '/catalogue/new', query: { manuel: '1' } }">{{ t('Remplir la fiche à la main') }}</NuxtLink>
      </p>
      <p v-else-if="!details" class="notice" role="status">{{ t('Chargement de la fiche...') }}</p>
      <LookupPreview
        v-else
        v-model="choice"
        :details="details"
        :submitting="submitting"
        :link-error="linkError"
        @add="addAsIs"
        @edit="editing = true"
      />
    </template>

    <WebtoonForm
      v-if="manual || (sourceId && editing)"
      :key="sourceId"
      :initial-value="sourceId ? prefill : undefined"
      :genres="genres ?? []"
      :submit-label="submitLabel"
      :errors="errors"
      :submitting="submitting"
      @submit="handleSubmit"
    >
      <template #before-submit>
        <ListChoice v-model="choice" :link-error="linkError" />
      </template>
    </WebtoonForm>
  </main>
</template>

<style scoped>
.back-link {
  display: inline-block;
  margin-bottom: var(--space-4);
}

.notice {
  padding: var(--space-5);
  text-align: center;
  background-color: var(--color-surface);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
}

.notice a {
  color: var(--color-text);
}
</style>
