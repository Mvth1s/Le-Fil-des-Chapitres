<script setup lang="ts">
import type { Genre, Webtoon, WebtoonCoverChange, WebtoonFormPayload } from '~/types/webtoon'

// Reservee a l'administrateur (roadmap etape 25) : middleware/admin.ts.
definePageMeta({ middleware: 'admin' })

const route = useRoute()
const router = useRouter()
const apiBase = useApiBase()
// route.params.id est une route dynamique unique : toujours une string,
// meme si le typage de vue-router reste generique (voir catalogue/[id]/index.vue).
const webtoonId = String(route.params.id)

const {
  data: webtoon,
  error: fetchError,
} = await useFetch<Webtoon>(`${apiBase}/webtoons/${webtoonId}`, {
  // Cle stable, independante de l'URL (voir catalogue/index.vue) : partagee
  // entre le SSR et l'hydratation.
  key: `webtoon-${webtoonId}`,
})
if (fetchError.value?.status === 404) throw createError({ status: 404, fatal: true })
const { data: genres } = await useFetch<Genre[]>(`${apiBase}/genres`, { key: 'genres' })

const { uploadCover, removeCover } = useCoverUpload()
const toast = useToast()
const errors = ref<Record<string, string>>({})
const submitting = ref(false)
const uploading = ref(false)
const submitLabel = computed(() =>
  uploading.value ? t('Envoi de la couverture...') : t('Enregistrer les modifications')
)

// Fiche d'abord, couverture ensuite (roadmap etape 21). Si l'envoi de la
// couverture echoue, la fiche est deja enregistree : on reste sur la page,
// l'erreur s'affiche sous le selecteur de fichier pour un nouvel essai.
async function handleSubmit(payload: WebtoonFormPayload, cover: WebtoonCoverChange) {
  errors.value = {}
  submitting.value = true
  try {
    try {
      await $fetch(`${apiBase}/webtoons/${webtoonId}`, {
        method: 'PUT',
        body: payload,
      })
    } catch (error) {
      // Droits retires entre-temps (roadmap etape 25) : refus explique.
      if (isForbiddenError(error)) {
        toast.error(t(ADMIN_ONLY_MESSAGE))
        return
      }
      errors.value = extractValidationErrors(error)
      if (Object.keys(errors.value).length === 0) {
        toast.error(t("L'enregistrement a échoué. Réessaie dans un instant."))
      }
      return
    }
    try {
      if (cover.file) {
        uploading.value = true
        await uploadCover(webtoonId, cover.file)
      } else if (cover.remove) {
        await removeCover(webtoonId)
      }
    } catch (error) {
      errors.value = { cover: coverUploadErrorMessage(error) }
      return
    }
    await router.push(`/catalogue/${webtoonId}`)
  } finally {
    uploading.value = false
    submitting.value = false
  }
}
</script>

<template>
  <main class="page page--form">
    <NuxtLink :to="`/catalogue/${webtoonId}`" class="back-link text-secondary">
      {{ t('← Retour à la fiche') }}
    </NuxtLink>

    <div v-if="fetchError" class="error-box">
      <p>{{ t('Impossible de charger ce webtoon pour le moment.') }}</p>
    </div>

    <template v-else-if="webtoon">
      <AppPageHeader :eyebrow="t('Catalogue')" :title="t('Modifier {0}', [webtoon.title])" />
      <WebtoonForm
        :initial-value="webtoon"
        :genres="genres ?? []"
        :submit-label="submitLabel"
        :errors="errors"
        :submitting="submitting"
        @submit="handleSubmit"
      />
    </template>
  </main>
</template>

<style scoped>
.back-link {
  display: inline-block;
  margin-bottom: var(--space-4);
}

.error-box {
  margin-top: var(--spacing-md);
}
</style>
