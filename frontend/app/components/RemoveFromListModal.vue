<script setup lang="ts">
// Confirmation du retrait d'un webtoon de la liste (US-08), depuis la liste
// et depuis la fiche.
const open = defineModel<boolean>('open', { required: true })
defineProps<{ title?: string; removing: boolean }>()
const emit = defineEmits<{ confirm: [] }>()
</script>

<template>
  <AppModal v-model:open="open" :persistent="removing">
    <template #title>{{ t('Retirer ce webtoon de ta liste ?') }}</template>
    <p>
      {{ t('Ta progression, ta note et ton commentaire sur {0} seront perdus. Le webtoon reste dans le catalogue.', [title]) }}
    </p>
    <template #actions>
      <AppButton
        variant="outline"
        size="sm"
        :aria-disabled="removing"
        @click="!removing && (open = false)"
      >
        {{ t('Annuler') }}
      </AppButton>
      <AppButton variant="secondary" size="sm" :aria-disabled="removing" @click="emit('confirm')">
        {{ removing ? t('Retrait...') : t('Retirer') }}
      </AppButton>
    </template>
  </AppModal>
</template>
