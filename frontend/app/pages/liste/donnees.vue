<script setup lang="ts">
import type { ImportItem, ImportReport } from '~/types/user-data'

// Import / export des donnees (roadmap etape 20). Sous-page de "Ma liste",
// comme les tags. Export : simples liens de telechargement (le backend
// renvoie Content-Disposition: attachment, relaye par le proxy Nitro).
// Import en deux temps : apercu (rien n'est ecrit) puis application, en
// une seule transaction cote backend (tout ou rien).
const apiBase = useApiBase()
const toast = useToast()

const fileInput = ref<HTMLInputElement | null>(null)
const fileName = ref('')
// Contenu JSON du fichier, renvoye tel quel a l'application.
const payload = shallowRef<unknown>(null)
const report = ref<ImportReport | null>(null)
const failure = ref<string[]>([])
const analyzing = ref(false)
const applying = ref(false)

const canApply = computed(() => canApplyImport(report.value) && !report.value?.applied)

// Message de la region role="status" (toujours presente, voir le template).
const statusMessage = computed(() => {
  if (analyzing.value) return t('Analyse du fichier...')
  if (applying.value) return t('Import en cours...')
  return ''
})

function resetImport() {
  payload.value = null
  report.value = null
  failure.value = []
  fileName.value = ''
  if (fileInput.value) fileInput.value.value = ''
}

async function handleFileChange(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  report.value = null
  failure.value = []
  payload.value = null
  if (!file) return
  fileName.value = file.name

  analyzing.value = true
  try {
    const parsed = await readImportFile(file)
    if (!parsed.ok) {
      failure.value = [parsed.message]
      return
    }
    payload.value = parsed.data
    report.value = await $fetch<ImportReport>(`${apiBase}/user/import`, {
      method: 'POST',
      query: { mode: 'preview' },
      body: parsed.data as Record<string, unknown>,
    })
  } catch (err) {
    failure.value = importFailureMessages(err)
  } finally {
    analyzing.value = false
  }
}

async function handleApply() {
  if (!canApply.value || applying.value || payload.value === null) return
  applying.value = true
  failure.value = []
  try {
    report.value = await $fetch<ImportReport>(`${apiBase}/user/import`, {
      method: 'POST',
      query: { mode: 'apply' },
      body: payload.value as Record<string, unknown>,
    })
    // Les pages deja chargees (liste, tags, catalogue) relisent leurs
    // donnees a la prochaine visite.
    clearNuxtData((key) => ['user-list', 'user-tags'].includes(key) || isCataloguePageKey(key))
    toast.success(t('Import terminé.'))
  } catch (err) {
    // 422 avec rapport : la base a change depuis l'apercu et une entree est
    // desormais en erreur. Rien n'a ete ecrit ; on affiche le nouveau rapport.
    const data = (err as { data?: unknown } | undefined)?.data
    if (data && typeof data === 'object' && 'summary' in data) {
      report.value = data as ImportReport
      failure.value = [t("L'import a été refusé : rien n'a été modifié. Corrige les erreurs ci-dessous.")]
    } else {
      failure.value = importFailureMessages(err)
    }
  } finally {
    applying.value = false
  }
}

function entryLabel(item: { index: number | null; title: string | null }) {
  if (item.index === null) return t('Fichier')
  return t('Entrée {0}{1}', [item.index + 1, item.title ? ` (${item.title})` : ''])
}

function itemDetail(item: ImportItem) {
  return [webtoonResolutionLabel(item), ...item.warnings.map(translateMessage)].filter(Boolean).join(' ')
}

const sections = computed(() => {
  if (!report.value) return []
  return [
    { key: 'create', title: t('Ajouts à ta liste'), items: report.value.toCreate },
    { key: 'update', title: t('Mises à jour'), items: report.value.toUpdate },
    { key: 'unchanged', title: t('Inchangés'), items: report.value.unchanged },
  ].filter((section) => section.items.length > 0)
})
</script>

<template>
  <main class="page page--narrow">
    <AppPageHeader
      :eyebrow="t('Ton fil')"
      :title="t('Mes données')"
      :subtitle="t('Sauvegarde ta liste de lecture, ouvre-la dans un tableur ou retrouve-la après une réinstallation.')"
    />

    <p class="back">
      <NuxtLink to="/liste" class="back__link">{{ t('Retour à ma liste') }}</NuxtLink>
    </p>

    <section class="data-card" aria-labelledby="export-title">
      <h2 id="export-title">{{ t('Exporter') }}</h2>
      <p>
        <strong>JSON</strong> {{ t(': sauvegarde complète (titres, progression, notes, tags et historique), à réimporter ici.') }}
      </p>
      <p>
        <strong>CSV</strong> {{ t(": tableau d'une ligne par titre pour Excel ou LibreOffice Calc (UTF-8, séparateur point-virgule). Il ne se réimporte pas.") }}
      </p>
      <div class="data-card__actions">
        <AppButton :href="exportUrl(apiBase, 'json')" download variant="primary" size="sm">
          {{ t('Exporter en JSON') }}
        </AppButton>
        <AppButton :href="exportUrl(apiBase, 'csv')" download variant="outline" size="sm">
          {{ t('Exporter en CSV') }}
        </AppButton>
      </div>
    </section>

    <section class="data-card" aria-labelledby="import-title">
      <h2 id="import-title">{{ t('Importer') }}</h2>
      <p>
        {{ t("Choisis un export JSON. Tu verras d'abord ce qui va changer : rien n'est modifié avant ta confirmation. Si un titre est déjà dans ta liste, la progression la plus avancée est gardée.") }}
      </p>

      <label class="file-field" for="import-file">
        <span class="file-field__label">{{ t("Fichier d'export (.json, 2 Mo au plus)") }}</span>
        <input
          id="import-file"
          ref="fileInput"
          class="file-field__input"
          type="file"
          accept=".json,application/json"
          :disabled="analyzing || applying"
          @change="handleFileChange"
        >
      </label>

      <!-- Regions live toujours presentes dans le DOM : seul leur contenu
           change, sinon certains lecteurs d'ecran n'annoncent rien. -->
      <div class="import-feedback">
        <p class="text-secondary live-region" role="status">{{ statusMessage }}</p>

        <div class="live-region" role="alert">
          <div v-if="failure.length" class="import-failure">
            <p v-for="(line, i) in failure" :key="i">{{ line }}</p>
          </div>
        </div>

        <div class="live-region" aria-live="polite">
          <div v-if="report" class="import-report">
            <h3>{{ report.applied ? t('Import terminé') : t("Aperçu de l'import de {0}", [fileName]) }}</h3>
            <p class="import-report__summary">{{ importSummary(report) }}.</p>

            <div v-if="report.errors.length" class="import-errors">
              <h4>
                {{ t("{0} à corriger dans le fichier avant d'importer", [countLabel(report.errors.length, 'erreur', 'erreurs')]) }}
              </h4>
              <ul>
                <li v-for="(error, i) in report.errors" :key="i">
                  <strong>{{ entryLabel(error) }}</strong>{{ t(' : ') }}{{ translateMessage(error.message) }}
                </li>
              </ul>
            </div>

            <details v-for="section in sections" :key="section.key" class="import-section">
              <summary>{{ section.title }} ({{ section.items.length }})</summary>
              <ul>
                <li v-for="item in section.items" :key="item.index">
                  {{ item.title
                  }}<span v-if="itemDetail(item)" class="import-section__detail"
                    
                    >{{ t(' : ') }}{{ itemDetail(item) }}</span
                  >
                </li>
              </ul>
            </details>

            <details v-if="report.conflicts.length" class="import-section">
              <summary>{{ t('Conflits résolus ({0})', [report.conflicts.length]) }}</summary>
              <ul>
                <li v-for="conflict in report.conflicts" :key="conflict.index">
                  <strong>{{ conflict.title }}</strong>{{ t(' : ') }}{{ describeConflict(conflict) }}
                </li>
              </ul>
            </details>

            <details v-if="report.tagsToCreate.length" class="import-section">
              <summary>{{ t('Tags {0} ({1})', [report.applied ? t('créés') : t('à créer'), report.tagsToCreate.length]) }}</summary>
              <ul>
                <li v-for="name in report.tagsToCreate" :key="name">{{ name }}</li>
              </ul>
            </details>

            <div class="data-card__actions">
              <template v-if="!report.applied">
                <AppButton
                  variant="primary"
                  size="sm"
                  :aria-disabled="!canApply || applying"
                  :aria-describedby="report.errors.length ? 'apply-blocked' : undefined"
                  @click="handleApply"
                >
                  {{ applying ? t('Import en cours...') : t("Appliquer l'import") }}
                </AppButton>
                <AppButton variant="outline" size="sm" :aria-disabled="applying" @click="!applying && resetImport()">
                  {{ t('Annuler') }}
                </AppButton>
              </template>
              <template v-else>
                <AppButton to="/liste" variant="primary" size="sm">{{ t('Voir ma liste') }}</AppButton>
                <AppButton variant="outline" size="sm" @click="resetImport">{{ t('Importer un autre fichier') }}</AppButton>
              </template>
            </div>
            <p v-if="report.errors.length && !report.applied" id="apply-blocked" class="text-secondary">
              {{ t("L'import est bloqué tant que le fichier contient des erreurs.") }}
            </p>
          </div>
        </div>
      </div>
    </section>
  </main>
</template>

<style scoped>
.back {
  margin: calc(-1 * var(--space-4)) 0 var(--space-5);
  text-align: center;
}

.back__link {
  font-size: var(--fs-small);
  font-style: italic;
  color: var(--color-text);
  text-decoration: underline;
  text-decoration-color: var(--color-accent);
  text-underline-offset: var(--space-1);
}

.data-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin-bottom: var(--space-5);
  padding: var(--space-5);
  background-color: var(--color-surface);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
}

.data-card h2 {
  margin: 0;
  font-size: var(--fs-h3);
}

.data-card p {
  margin: 0;
}

.data-card__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.file-field {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.file-field__label {
  font-size: var(--fs-small);
  font-weight: 700;
}

.file-field__input {
  max-width: 100%;
  padding: var(--space-2);
  font-family: var(--font-body);
  font-size: var(--fs-small);
  color: var(--color-text);
  background-color: var(--color-bg);
  border: 1px solid var(--color-field-border);
  border-radius: var(--radius-md);
}

.file-field__input:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

.import-feedback {
  display: flex;
  flex-direction: column;
}

/* Une region vide ne prend aucune place (un texte vide et le commentaire
   laisse par v-if ne comptent pas pour :empty) ; espace entre les regions
   non vides seulement. */
.live-region:not(:empty) ~ .live-region:not(:empty) {
  margin-top: var(--space-3);
}

.live-region {
  margin: 0;
}

.import-failure {
  padding: var(--space-3) var(--space-4);
  font-size: var(--fs-small);
  background-color: var(--color-rose-tint);
  border-left: 3px solid var(--color-rose-shade);
  border-radius: var(--radius-md);
}

.import-failure p {
  margin: 0;
}

.import-report {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding-top: var(--space-3);
  border-top: 1px solid var(--color-line);
}

.import-report h3,
.import-report h4 {
  margin: 0;
  font-size: var(--fs-body);
}

.import-errors {
  padding: var(--space-3) var(--space-4);
  font-size: var(--fs-small);
  background-color: var(--color-rose-tint);
  border-left: 3px solid var(--color-rose-shade);
  border-radius: var(--radius-md);
}

.import-errors ul,
.import-section ul {
  margin: var(--space-2) 0 0;
  padding-left: var(--space-5);
}

.import-section {
  font-size: var(--fs-small);
}

.import-section summary {
  font-weight: 700;
  cursor: pointer;
}

.import-section summary:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

.import-section__detail {
  font-style: italic;
  color: var(--color-text-soft);
}
</style>
