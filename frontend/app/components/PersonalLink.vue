<script setup lang="ts">
// Fiche : le lien de lecture du membre, a cote des liens officiels plutot que
// dans les champs replies de "Ma liste".
const props = defineProps<{
  link: string | null
  saving?: boolean
  error?: string
  save: (link: string | null) => Promise<boolean>
}>()

const open = ref(false)
const value = ref('')
const form = ref<HTMLFormElement | null>(null)
const toggle = ref<{ $el: HTMLElement } | null>(null)

async function edit() {
  value.value = props.link ?? ''
  open.value = true
  await nextTick()
  form.value?.querySelector('input')?.focus()
}

// Le bouton d'ouverture revient : il reprend le focus.
async function close() {
  open.value = false
  await nextTick()
  toggle.value?.$el.focus()
}

async function submit() {
  if (props.saving) return
  if (await props.save(value.value.trim() || null)) await close()
}
</script>

<template>
  <form v-if="open" ref="form" class="personal-link" novalidate @submit.prevent="submit" @keydown.esc="close">
    <AppInput
      v-model="value"
      :label="t('Mon lien de lecture')"
      type="url"
      autocomplete="off"
      placeholder="https://..."
      :hint="t('Visible de toi seul, jamais dans le catalogue. Laisse vide pour le retirer.')"
      :error="error"
    />
    <div class="personal-link__actions">
      <AppButton type="submit" size="sm" :aria-disabled="saving">
        {{ saving ? t('Enregistrement...') : t('Enregistrer') }}
      </AppButton>
      <AppButton variant="outline" size="sm" @click="close">{{ t('Annuler') }}</AppButton>
    </div>
  </form>
  <AppButton v-else ref="toggle" variant="ghost" size="sm" @click="edit">
    {{ link ? t('Modifier mon lien') : t('Ajouter mon lien de lecture') }}
  </AppButton>
</template>

<style scoped>
.personal-link {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.personal-link__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}
</style>
