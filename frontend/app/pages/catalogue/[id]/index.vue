<script setup lang="ts">
import type { TagWithCount } from '~/types/tag'
import type { Webtoon } from '~/types/webtoon'
import { USER_WEBTOON_STATUSES, type UserWebtoon, type UserWebtoonStatus } from '~/types/user-webtoon'

const route = useRoute()
const router = useRouter()
const apiBase = useApiBase()
// route.params.id est une route dynamique unique ([id].vue, pas [...id].vue) :
// toujours une string, jamais un tableau, mais le typage de vue-router
// reste generique.
const webtoonId = String(route.params.id)
const {
  data: webtoon,
  pending,
  error,
  refresh,
} = await useFetch<Webtoon>(`${apiBase}/webtoons/${webtoonId}`, {
  // Cle stable, independante de l'URL (voir catalogue/index.vue) : partagee
  // entre le SSR et l'hydratation.
  key: `webtoon-${webtoonId}`,
})
// Vraie page 404 (error.vue), avec le bon code HTTP.
if (error.value?.status === 404) throw createError({ status: 404, fatal: true })

// Informations connues seulement : une ligne vide n'apprend rien.
const alternativeTitles = computed(() =>
  webtoon.value ? splitAlternativeTitles(webtoon.value) : { main: [], more: [] }
)
const facts = computed(() => {
  const value = webtoon.value
  if (!value) return []
  return [
    { label: t('Artiste'), value: value.artist },
    { label: t('Pays'), value: value.originCountry },
    { label: t('Publication'), value: releasePeriodLabel(value) },
    { label: t('Dernier chapitre en français'), value: value.latestChapterFr },
    { label: t('Dernier chapitre en anglais'), value: value.latestChapterEn },
  ].filter((fact) => fact.value)
})

const { user, isAdmin } = useAuth()
// Visiteur sans session : fiche en lecture seule. Le backend ne renvoie pas le
// liens de lecture.
const signedOut = computed(() => user.value === null)
const deleting = ref(false)
const confirmOpen = ref(false)
const toast = useToast()
const { restore } = useWebtoonRestore()

async function handleDelete() {
  // Garde contre le double clic : le bouton utilise aria-disabled (et non
  // disabled) pour conserver le focus pendant la requete.
  if (deleting.value) return
  deleting.value = true
  try {
    // Suppression douce (roadmap etape 19) : le webtoon part en corbeille,
    // sa progression est conservee. "Annuler" le restaure immediatement.
    const title = webtoon.value?.title
    await $fetch(`${apiBase}/webtoons/${webtoonId}`, { method: 'DELETE' })
    confirmOpen.value = false
    toast.success(t('Déplacé dans la corbeille.'), {
      label: t('Annuler'),
      handler: async () => {
        await restore(webtoonId, title)
      },
    })
    await router.push('/catalogue')
  } catch (error) {
    toast.error(adminActionErrorMessage(error, t('La suppression a échoué. Réessaie dans un instant.')))
  } finally {
    deleting.value = false
  }
}

// Section "Ma liste" (US-05). Meme cle que pages/liste/index.vue : le cache
// partage reste a jour quand on navigue ensuite vers /liste.
const [
  { data: listEntries, pending: listPending, error: listError, refresh: refreshList },
  { data: userTags },
] = await Promise.all([
  useFetch<UserWebtoon[]>(`${apiBase}/user/list`, {
    key: 'user-list',
    immediate: !signedOut.value,
  }),
  useFetch<TagWithCount[]>(`${apiBase}/user/tags`, {
    key: 'user-tags',
    immediate: !signedOut.value,
  }),
])

const listEntry = computed(() =>
  listEntries.value?.find((entry) => entry.webtoonId === webtoonId)
)

const statusOptions = USER_WEBTOON_STATUSES.map((value) => ({
  value,
  label: t(STATUS_LABELS[value]),
}))
const newStatus = ref<UserWebtoonStatus>('plan_to_read')
const adding = ref(false)
const listTitle = ref<HTMLElement | null>(null)

// Le bouton qui avait le focus a disparu (ajout, retrait, +1 a la fin de la
// lecture) : focus sur le titre du bloc (clavier, lecteur d'ecran).
async function focusListTitle() {
  await nextTick()
  listTitle.value?.focus()
}

async function refreshAndFocus() {
  await refreshList()
  await focusListTitle()
}

// Venu de la liste : le lien de retour y ramene par l'historique, qui rend
// aussi la position dans la page. Connu du navigateur seulement.
const backToList = ref<string | null>(null)
onMounted(() => {
  const { back } = (window.history.state ?? {}) as { back?: unknown }
  if (typeof back === 'string' && /^\/liste(\?|$)/.test(back)) backToList.value = back
})

// Progression et "+1 chapitre" (meme logique que WebtoonCard).
const { increment, pendingIds } = useChapterIncrement(listEntries)
const progress = computed(() =>
  listEntry.value && webtoon.value
    ? progressPercent(listEntry.value.chaptersRead, webtoon.value.chaptersTotal)
    : null
)
const canIncrement = computed(
  () => !!listEntry.value && !!webtoon.value && canIncrementEntry(listEntry.value, webtoon.value)
)

async function handleIncrement() {
  if (!listEntry.value) return
  const updated = await increment(listEntry.value)
  // Lecture terminee : le bouton +1 disparait.
  if (updated && updated.status !== 'reading') await focusListTitle()
}

// Modification sur place, memes regles que le crayon de la liste.
const {
  errors: editErrors,
  globalError: editGlobalError,
  saving,
  removing,
  save,
  remove,
} = useReadingEntryEdit(listEntries, pendingIds)
const removeOpen = ref(false)

async function savePersonalLink(personalLink: string | null) {
  editErrors.value = { personalLink: personalLinkError(personalLink ?? '') }
  if (editErrors.value.personalLink || !listEntry.value) return false
  return save(listEntry.value, { personalLink })
}

async function handleRemove() {
  if (!listEntry.value || !(await remove(listEntry.value))) return
  removeOpen.value = false
  await focusListTitle()
}

async function handleAddToList() {
  if (adding.value) return
  adding.value = true
  try {
    await $fetch(`${apiBase}/user/list`, {
      method: 'POST',
      body: { webtoonId, status: newStatus.value, readingLanguage: currentLocale() },
    })
    toast.success(t('Webtoon ajouté à ta liste de lecture.'))
    await refreshAndFocus()
  } catch (error) {
    if (isAlreadyInListError(error)) {
      toast.error(t('Ce webtoon est déjà dans ta liste de lecture.'))
      await refreshAndFocus()
    } else {
      const firstMessage = Object.values(extractValidationErrors(error))[0]
      toast.error(firstMessage ?? t("L'ajout à ta liste a échoué. Réessaie dans un instant."))
    }
  } finally {
    adding.value = false
  }
}
</script>

<template>
  <main class="page">
    <a
      v-if="backToList"
      :href="backToList"
      class="back-link text-secondary"
      @click.exact.prevent="router.back()"
    >{{ t('← Retour à ma liste') }}</a>
    <NuxtLink v-else to="/catalogue" class="back-link text-secondary">{{ t('← Retour au catalogue') }}</NuxtLink>

    <p v-if="pending" class="text-secondary">{{ t('Chargement...') }}</p>

    <div v-else-if="error" class="error-box" role="alert">
      <p>{{ t('Impossible de charger cette fiche pour le moment.') }}</p>
      <AppButton variant="outline" size="sm" @click="refresh()">{{ t('Réessayer') }}</AppButton>
    </div>

    <article v-else-if="webtoon" class="detail">
      <AppCover
        :src="webtoon.coverUrl"
        :title="webtoon.title"
        :webtoon-id="webtoon.id"
        class="detail__cover"
      />

      <div class="detail__main">
        <AppPageHeader :eyebrow="t('Fiche du catalogue')" :title="webtoon.title" :subtitle="webtoon.author">
          <!-- Modifier et supprimer : administrateur seulement (roadmap etape 25). -->
          <template v-if="isAdmin" #actions>
            <AppButton :to="`/catalogue/${webtoonId}/edit`" variant="outline" size="sm">
              {{ t('Modifier') }}
            </AppButton>
            <AppButton variant="ghost" size="sm" :disabled="deleting" @click="confirmOpen = true">
              {{ t('Supprimer') }}
            </AppButton>
          </template>
        </AppPageHeader>

        <section
          v-if="webtoon.alternativeTitles?.length"
          class="detail__alt-titles"
          aria-labelledby="alt-titles-title"
        >
          <h2 id="alt-titles-title" class="detail__alt-titles-title">{{ t('Autres titres') }}</h2>
          <ul class="detail__alt-titles-list">
            <AlternativeTitleItem
              v-for="alternative in alternativeTitles.main"
              :key="alternative.id"
              :alternative="alternative"
            />
          </ul>
          <details v-if="alternativeTitles.more.length > 0" class="detail__alt-titles-more">
            <summary>{{ t('Voir plus ({0})', [alternativeTitles.more.length]) }}</summary>
            <ul class="detail__alt-titles-list">
              <AlternativeTitleItem
                v-for="alternative in alternativeTitles.more"
                :key="alternative.id"
                :alternative="alternative"
              />
            </ul>
          </details>
        </section>

        <div class="detail__meta">
          <!-- Rythme de parution (roadmap etape 17). -->
          <p class="text-secondary detail__publication">
            {{ t(PUBLICATION_STATUS_LABELS[webtoon.publicationStatus]) }}
            <template v-if="releaseScheduleLabel(webtoon)">
              <br>{{ releaseScheduleLabel(webtoon) }}
            </template>
          </p>
          <!-- Serie non terminee : le total = chapitres parus a ce jour. -->
          <p v-if="webtoon.chaptersTotal" class="text-secondary">
            {{
              webtoon.publicationStatus === 'finished'
                ? t('{0} chapitres au total', [webtoon.chaptersTotal])
                : t('{0} chapitres parus', [webtoon.chaptersTotal])
            }}
          </p>
        </div>

        <dl v-if="facts.length > 0" class="detail__facts">
          <div v-for="fact in facts" :key="fact.label">
            <dt>{{ fact.label }}</dt>
            <dd v-if="fact.label === t('Pays') && webtoon.originCountry">
              <CountryFlag :country="webtoon.originCountry" />
            </dd>
            <dd v-else>{{ fact.value }}</dd>
          </div>
        </dl>

        <div v-if="webtoon.genres.length > 0" class="detail__genres">
          <AppGenreTag v-for="genre in webtoon.genres" :key="genre.id" :name="genre.name" />
        </div>

        <WebtoonSummary :webtoon="webtoon" />

        <section v-if="webtoon.links?.length || listEntry" class="detail__read" aria-labelledby="links-title">
          <h2 id="links-title">{{ t('Lire ce webtoon') }}</h2>
          <ul v-if="webtoon.links?.length || listEntry?.personalLink" class="detail__links">
            <li v-if="listEntry?.personalLink">
              <AppButton :href="listEntry.personalLink" variant="outline" size="sm">
                {{ t('{0} (ton lien)', [linkSite(listEntry.personalLink)]) }}
              </AppButton>
            </li>
            <li v-for="link in webtoon.links" :key="link.url">
              <AppButton :href="link.url" variant="outline" size="sm">
                {{ linkSite(link.url) }} ({{ t(LINK_LANGUAGE_LABELS[link.language]) }})
              </AppButton>
            </li>
          </ul>
          <PersonalLink
            v-if="listEntry"
            :link="listEntry.personalLink"
            :saving="saving"
            :error="editErrors.personalLink"
            :save="savePersonalLink"
          />
        </section>

        <section class="my-list" aria-labelledby="my-list-title">
          <h2 id="my-list-title" ref="listTitle" tabindex="-1" class="my-list__title">{{ t('Ma liste') }}</h2>
          <template v-if="signedOut">
            <p class="my-list__visitor">
              {{ t('Connecte-toi pour ouvrir les liens de lecture et suivre ta progression.') }}
            </p>
            <AppButton
              :to="loginLocation(route.fullPath)"
              variant="outline"
              size="sm"
              class="my-list__login"
            >
              {{ t('Se connecter') }}
            </AppButton>
          </template>
          <p v-else-if="listPending && !listEntries" class="text-secondary" role="status">
            {{ t('Chargement...') }}
          </p>
          <div v-else-if="listError" class="error-box" role="alert">
            <p>{{ t('Impossible de vérifier ta liste de lecture pour le moment.') }}</p>
            <AppButton variant="outline" size="sm" @click="refreshList()">{{ t('Réessayer') }}</AppButton>
          </div>
          <div v-else-if="listEntry" class="my-list__entry">
            <!-- Live : statut et chapitres annonces apres un +1. -->
            <div class="my-list__summary" aria-live="polite">
              <AppStatusChip :status="listEntry.status" />
              <span class="my-list__chapters">
                {{ readingProgressLabel(listEntry, webtoon.chaptersTotal) }}
              </span>
            </div>
            <p v-if="remainingChaptersLabel(listEntry, webtoon)" class="my-list__remaining">
              {{ remainingChaptersLabel(listEntry, webtoon) }}
            </p>
            <div v-if="progress !== null" class="my-list__progress" aria-hidden="true">
              <div class="my-list__progress-bar" :style="{ width: `${progress}%` }" />
            </div>
            <button
              v-if="canIncrement"
              type="button"
              class="my-list__plus"
              :aria-disabled="pendingIds.has(listEntry.id)"
              @click="!pendingIds.has(listEntry.id) && handleIncrement()"
            >
              {{ t('+1 chapitre') }}
            </button>
            <ReadingEntryForm
              :key="listEntry.id"
              inline
              class="my-list__edit"
              :entry="listEntry"
              :tags="userTags ?? listEntry.tags"
              :errors="editErrors"
              :global-error="editGlobalError"
              :submitting="saving"
              @submit="save(listEntry, $event)"
            >
              <template #actions>
                <AppButton variant="ghost" size="sm" @click="removeOpen = true">
                  {{ t('Retirer de ma liste') }}
                </AppButton>
              </template>
            </ReadingEntryForm>
          </div>
          <form v-else class="my-list__form" @submit.prevent="handleAddToList">
            <AppSelect v-model="newStatus" :label="t('Statut de lecture')" :options="statusOptions" />
            <AppButton type="submit" :aria-disabled="adding">
              {{ adding ? t('Ajout...') : t('Ajouter à ma liste') }}
            </AppButton>
          </form>
        </section>

        <ReadingHistory
          v-if="listEntry"
          :entry-id="listEntry.id"
          :chapters-read="listEntry.chaptersRead"
        />
      </div>
    </article>

    <SimilarWebtoons v-if="webtoon" :webtoon-id="webtoonId" :entries="listEntries ?? undefined" />

    <RemoveFromListModal
      v-model:open="removeOpen"
      :title="webtoon?.title"
      :removing="removing"
      @confirm="handleRemove"
    />

    <AppModal v-model:open="confirmOpen" :persistent="deleting">
      <template #title>{{ t('Supprimer ce webtoon ?') }}</template>
      <p>
        {{ t('{0} sera déplacé dans la corbeille et disparaîtra du catalogue et de la liste de lecture de tous les comptes qui le suivent. Tu pourras le restaurer avec leur progression depuis la corbeille, qui indique sa date de suppression définitive.', [webtoon?.title]) }}
      </p>
      <template #actions>
        <AppButton
          variant="outline"
          size="sm"
          :aria-disabled="deleting"
          @click="!deleting && (confirmOpen = false)"
        >
          {{ t('Annuler') }}
        </AppButton>
        <AppButton
          variant="secondary"
          size="sm"
          :aria-disabled="deleting"
          @click="handleDelete"
        >
          {{ deleting ? t('Suppression...') : t('Supprimer') }}
        </AppButton>
      </template>
    </AppModal>
  </main>
</template>

<style scoped>
.back-link {
  display: inline-block;
  margin-bottom: var(--space-5);
}

/* Couverture a gauche, infos a droite ; une colonne sous 768px. */
.detail {
  display: grid;
  grid-template-columns: minmax(200px, 300px) minmax(0, 1fr);
  align-items: start;
  gap: var(--space-7);
}

.detail__cover {
  box-shadow: var(--shadow-card);
}

.detail__main {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
  min-width: 0;
}

/* AppPageHeader porte deja une marge basse : le gap du parent suffit. */
.detail__main > :first-child {
  margin-bottom: 0;
}

.detail__genres {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.detail__alt-titles-title {
  margin: 0 0 var(--space-1);
  font-size: var(--fs-small);
  font-weight: 600;
}

.detail__alt-titles-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0 var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
  overflow-wrap: anywhere;
}

/* Titres a la suite, pour garder l'essentiel de la fiche en haut de l'ecran. */
.detail__alt-titles-list li:not(:last-child)::after {
  content: ' \00b7';
}

/* 44px de haut au toucher, comme les boutons. */
.detail__alt-titles-more summary {
  padding: var(--space-3) 0;
  font-size: var(--fs-small);
  font-weight: 600;
  cursor: pointer;
}

.detail__alt-titles-more summary:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

.detail__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3) var(--space-5);
}

.detail__meta p {
  margin: 0;
}

.detail__facts {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: var(--space-3) var(--space-5);
  margin: 0;
}

.detail__facts dt {
  font-size: var(--fs-small);
  color: var(--color-text-soft);
}

.detail__facts dd {
  margin: 0;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.detail__read {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-3);
}

.detail__read h2 {
  margin: 0;
  font-size: var(--fs-h3);
}

.detail__read form {
  align-self: stretch;
}

.detail__links {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.my-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-5);
  background-color: var(--color-surface);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
}

.my-list__title {
  margin: 0;
  font-size: var(--fs-h3);
}

.my-list__visitor {
  margin: 0;
}

.my-list__login {
  align-self: flex-start;
}

.my-list__entry {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.my-list__summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2) var(--space-3);
}

/* --color-text-soft sur blanc : 6.9:1. */
.my-list__chapters,
.my-list__remaining {
  margin: 0;
  font-size: var(--fs-small);
  color: var(--color-text-soft);
}

.my-list__progress {
  height: 6px;
  border-radius: 6px;
  background-color: var(--color-bg-sunken);
  overflow: hidden;
}

.my-list__progress-bar {
  height: 100%;
  background-color: var(--color-accent);
  transition: width 240ms ease;
}

.my-list__edit {
  padding-top: var(--space-4);
  border-top: 1px solid var(--color-line);
}

/* Bouton +1 de WebtoonCard : --color-on-accent sur --color-accent, 5.03:1. */
.my-list__plus {
  align-self: flex-start;
  min-height: 44px;
  padding: 0 var(--space-4);
  border: 0;
  border-radius: var(--radius-pill);
  font-family: var(--font-body);
  font-size: var(--fs-small);
  color: var(--color-on-accent);
  background-color: var(--color-accent);
  cursor: pointer;
  transition: background-color 120ms ease;
}

.my-list__plus:hover {
  background-color: var(--color-accent-tint);
}

.my-list__plus[aria-disabled='true'] {
  cursor: not-allowed;
  opacity: 0.6;
}

.my-list__form {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: var(--space-3);
}

.error-box {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--spacing-sm);
}

.error-box p {
  margin: 0;
}

@media (max-width: 767px) {
  .detail {
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-5);
  }

  .detail__cover {
    width: min(240px, 100%);
  }
}
</style>
