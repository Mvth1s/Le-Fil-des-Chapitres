<script setup lang="ts">
// Titre de l'onglet : chaque page donne le sien (AppPageHeader, AuthPanel),
// l'accueil garde le nom du site seul.
useHead({
  htmlAttrs: { lang: currentLocale() },
  titleTemplate: (title) => (title ? `${title} - Le Fil des Chapitres` : 'Le Fil des Chapitres'),
})
</script>

<template>
  <div>
    <NuxtRouteAnnouncer />
    <a href="#contenu" class="skip-link">{{ t('Aller au contenu') }}</a>
    <AppNavbar />
    <AuthUnavailableNotice />
    <!-- Cible du lien d'evitement : chaque page porte son propre <main>. -->
    <div id="contenu" tabindex="-1">
      <NuxtPage />
    </div>
    <AppFooter />
    <AppToast />
  </div>
</template>
