<script setup lang="ts">
import type { ReadingSite } from '~/types/webtoon'

// Sites de lecture (administrateur) : quand un site change de domaine, tous
// ses liens sont corriges d'un coup.
definePageMeta({ middleware: 'admin' })

const apiBase = useApiBase()
const toast = useToast()
const { data: sites, error, refresh } = await useFetch<ReadingSite[]>(`${apiBase}/reading-sites`, {
  key: 'reading-sites',
})

const editing = ref<ReadingSite | null>(null)
const open = computed({
  get: () => editing.value !== null,
  set: (value) => {
    if (!value) editing.value = null
  },
})
const host = ref('')
const errors = ref<Record<string, string>>({})
const saving = ref(false)

function edit(site: ReadingSite) {
  editing.value = site
  host.value = site.host
  errors.value = {}
}

async function save() {
  if (!editing.value || saving.value) return
  saving.value = true
  errors.value = {}
  try {
    const { updated } = await $fetch<{ updated: number }>(`${apiBase}/reading-sites`, {
      method: 'PUT',
      body: { from: editing.value.host, to: siteHost(host.value) },
    })
    editing.value = null
    toast.success(t('{0} mis à jour.', [countLabel(updated, 'lien', 'liens')]))
    clearNuxtData('webtoons-list')
    await refresh()
  } catch (err) {
    errors.value = extractValidationErrors(err)
    if (errors.value.to) errors.value.to = t('Indique un domaine, par exemple exemple.com.')
    else toast.error(adminActionErrorMessage(err, t('Le changement a échoué. Réessaie dans un instant.')))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <main class="page">
    <NuxtLink to="/catalogue" class="back-link text-secondary">{{ t('← Retour au catalogue') }}</NuxtLink>
    <AppPageHeader
      :eyebrow="t('Catalogue')"
      :title="t('Sites de lecture')"
      :subtitle="t('Un site a changé d\'adresse ? Corrige son domaine ici : tous ses liens suivent.')"
    />
    <div v-if="error" class="error-box" role="alert">
      <p>{{ t('Impossible de charger les sites pour le moment.') }}</p>
      <AppButton variant="outline" size="sm" @click="refresh()">{{ t('Réessayer') }}</AppButton>
    </div>
    <p v-else-if="sites?.length === 0">{{ t("Aucune fiche n'a encore de lien de lecture.") }}</p>
    <ul v-else class="sites">
      <li v-for="site in sites" :key="site.host">
        <span>
          <strong>{{ site.host }}</strong>
          <span class="sites__detail">
            {{ countLabel(site.links, 'lien', 'liens') }},
            {{ site.languages.map((language) => t(LINK_LANGUAGE_LABELS[language])).join(` ${t('et')} `) }}
          </span>
        </span>
        <AppButton
          variant="outline"
          size="sm"
          :aria-label="t('Changer le domaine de {0}', [site.host])"
          @click="edit(site)"
        >
          {{ t('Changer') }}
        </AppButton>
      </li>
    </ul>

    <AppModal v-model:open="open" :persistent="saving">
      <template #title>{{ t('Changer de domaine') }}</template>
      <form id="site-form" @submit.prevent="save">
        <AppInput
          v-model="host"
          :label="t('Nouveau domaine de {0}', [editing?.host])"
          autocomplete="off"
          :hint="t('Seul le domaine change, la suite de chaque adresse reste la même.')"
          :error="errors.to"
        />
      </form>
      <template #actions>
        <AppButton variant="ghost" :disabled="saving" @click="open = false">{{ t('Annuler') }}</AppButton>
        <AppButton type="submit" form="site-form" :disabled="saving">{{ t('Mettre à jour') }}</AppButton>
      </template>
    </AppModal>
  </main>
</template>

<style scoped>
.back-link {
  display: inline-block;
  margin-bottom: var(--space-4);
}

.sites {
  max-width: 720px;
  margin: 0;
  padding: 0 var(--space-4);
  list-style: none;
  background-color: var(--color-surface);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
}

.sites li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-3) 0;
  overflow-wrap: anywhere;
}

.sites li + li {
  border-top: 1px solid var(--color-line);
}

.sites__detail {
  display: block;
  font-size: var(--fs-small);
  color: var(--color-text-soft);
}
</style>
