<script setup lang="ts">
import type { ReadingLanguage } from '~/types/user-webtoon'

// Chapitres lus au-dela de ceux de la fiche (administrateur). Aucun pseudo :
// le backend ne dit pas qui lit quoi.
interface ChapterReport {
  webtoonId: string
  title: string
  language: ReadingLanguage
  chapter: number
  known: number | null
}
// Plafond d'une requete (backend/app/validators/chapter_reports.ts).
const MAX_REPORTS = 1000

const apiBase = useApiBase()
const toast = useToast()
const { refresh: refreshUser } = useAuth()
const {
  data: reports,
  error,
  refresh,
} = await useFetch<ChapterReport[]>(`${apiBase}/chapter-reports`, { key: 'chapter-reports' })

const busy = ref(false)
const titleRef = ref<HTMLElement | null>(null)

async function answer(items: ChapterReport[], accept: boolean) {
  if (busy.value) return
  busy.value = true
  try {
    await $fetch(`${apiBase}/chapter-reports/${accept ? 'approve' : 'dismiss'}`, {
      method: 'POST',
      body: {
        reports: items
          .slice(0, MAX_REPORTS)
          .map(({ webtoonId, language, chapter }) => ({ webtoonId, language, chapter })),
      },
    })
    toast.success(
      accept
        ? t(items.length > 1 ? 'Fiches mises à jour.' : 'Fiche mise à jour.')
        : t('Signalement refusé.')
    )
  } catch (err) {
    toast.error(
      adminActionErrorMessage(err, t("L'enregistrement a échoué. Réessaie dans un instant."))
    )
  } finally {
    // Liste, et compteur du header.
    await Promise.all([refresh(), refreshUser()])
    busy.value = false
    // La ligne et son bouton ont disparu : le focus revient au titre.
    await nextTick()
    titleRef.value?.focus()
  }
}
</script>

<template>
  <section aria-labelledby="reports-title">
    <h2 id="reports-title" ref="titleRef" tabindex="-1">{{ t('Chapitres à confirmer') }}</h2>
    <div v-if="error" class="error-box" role="alert">
      <p>{{ t('Impossible de charger les chapitres à confirmer.') }}</p>
      <AppButton variant="outline" size="sm" @click="refresh()">{{ t('Réessayer') }}</AppButton>
    </div>
    <p v-else-if="!reports?.length">{{ t('Aucun chapitre à confirmer.') }}</p>
    <template v-else>
      <p>
        {{ t('Des membres ont lu plus loin que le dernier chapitre connu. Confirmer met la fiche à jour pour tout le monde.') }}
      </p>
      <AppButton
        v-if="reports.length > 1"
        size="sm"
        class="reports__all"
        :aria-disabled="busy"
        @click="answer(reports, true)"
      >
        {{ t('Tout confirmer ({0})', [reports.length]) }}
      </AppButton>
      <ul class="reports">
        <li v-for="report in reports" :key="`${report.webtoonId}-${report.language}`">
          <div class="reports__what">
            <NuxtLink :to="`/catalogue/${report.webtoonId}`">{{ report.title }}</NuxtLink>
            <span class="reports__detail">{{
              t('Lu en {0} : {1}. Connu : {2}.', [
                report.language.toUpperCase(),
                report.chapter,
                report.known ?? t('aucun'),
              ])
            }}</span>
          </div>
          <div class="reports__actions">
            <AppButton
              size="sm"
              :aria-disabled="busy"
              :aria-label="t('Confirmer le chapitre {0} de {1}', [report.chapter, report.title])"
              @click="answer([report], true)"
            >
              {{ t('Confirmer') }}
            </AppButton>
            <AppButton
              variant="outline"
              size="sm"
              :aria-disabled="busy"
              :aria-label="t('Refuser le chapitre {0} de {1}', [report.chapter, report.title])"
              @click="answer([report], false)"
            >
              {{ t('Refuser') }}
            </AppButton>
          </div>
        </li>
      </ul>
    </template>
  </section>
</template>

<style scoped>
.reports__all {
  margin-bottom: var(--space-3);
}

.reports {
  margin: 0;
  padding: 0 var(--space-4);
  list-style: none;
  background-color: var(--color-surface);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
}

.reports li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-3) 0;
}

.reports li + li {
  border-top: 1px solid var(--color-line);
}

.reports__what {
  flex: 1 1 200px;
  overflow-wrap: anywhere;
}

.reports__what a {
  color: var(--color-text);
  font-weight: 600;
}

.reports__detail {
  display: block;
  font-size: var(--fs-small);
  color: var(--color-text-soft);
}

.reports__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}
</style>
