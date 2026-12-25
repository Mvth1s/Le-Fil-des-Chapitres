<script setup lang="ts">
import type { Genre, Webtoon, WebtoonCoverChange, WebtoonFormPayload } from '~/types/webtoon'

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

// Fiche trouvee par la recherche : le formulaire est recree avec ses valeurs.
const picked = shallowRef<Partial<Webtoon>>()
const formKey = ref(0)
function usePicked(value: Partial<Webtoon>) {
  picked.value = value
  errors.value = {}
  formKey.value++
}

// La couverture envoyee a besoin de l'id du webtoon : elle part APRES la
// creation (roadmap etape 21). Si son envoi echoue, le webtoon existe deja :
// on va sur sa fiche avec un message, la couverture se renvoie depuis la
// page de modification.
async function handleSubmit(payload: WebtoonFormPayload, cover: WebtoonCoverChange) {
  errors.value = {}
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
    await router.push(`/catalogue/${webtoon.id}`)
  } finally {
    uploading.value = false
    submitting.value = false
  }
}
</script>

<template>
  <main class="page page--form">
    <NuxtLink to="/catalogue" class="back-link text-secondary">{{ t('← Retour au catalogue') }}</NuxtLink>
    <AppPageHeader
      :eyebrow="t('Catalogue')"
      :title="t('Ajouter un webtoon')"
      :subtitle="t('Le titre rejoint le catalogue commun ; tu pourras ensuite l\'ajouter à ta liste.')"
    />
    <WebtoonLookup @pick="usePicked" />
    <WebtoonForm
      :key="formKey"
      :initial-value="picked"
      :genres="genres ?? []"
      :submit-label="submitLabel"
      :errors="errors"
      :submitting="submitting"
      @submit="handleSubmit"
    />
  </main>
</template>

<style scoped>
.back-link {
  display: inline-block;
  margin-bottom: var(--space-4);
}
</style>
