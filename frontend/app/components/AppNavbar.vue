<script setup lang="ts">
// Header sur une seule ligne. Rond de profil aux initiales, sans photo
// (decision du 25/12/2026, qui remplace la V3 "pas d'avatar").
const allLinks = [
  { to: '/', label: t('Accueil') },
  { to: '/catalogue', label: t('Catalogue') },
  { to: '/liste', label: t('Ma liste') },
  { to: '/statistiques', label: t('Statistiques') },
]

const route = useRoute()

// Compte connecte (roadmap etape 24). Sans session, seul le catalogue est
// lisible : les autres liens meneraient a la connexion. null = aucune
// session ; undefined (etat pas encore resolu, tests de composant) garde la
// barre complete.
const { user, isAdmin, logout } = useAuth()
const signedOut = computed(() => user.value === null)
const links = computed(() =>
  signedOut.value ? allLinks.filter((link) => isPublicPage(link.to)) : allLinks
)
// Retour a la page courante apres la connexion ; inutile sur /connexion.
const loginTarget = computed(() =>
  signedOut.value && !isAuthPage(route.path) ? loginLocation(route.fullPath) : null
)
const pendingSignups = computed(() => user.value?.pendingSignups ?? 0)
const accountLabel = computed(() => {
  const label = t('Menu du compte de {0}, {1}', [
    user.value?.username ?? '',
    initials(user.value?.username ?? ''),
  ])
  return pendingSignups.value
    ? `${label}, ${countLabel(pendingSignups.value, 'demande', 'demandes')} ${t("d'inscription à traiter")}`
    : label
})
const loggingOut = ref(false)
async function handleLogout() {
  if (loggingOut.value) return
  loggingOut.value = true
  try {
    await logout()
  } finally {
    loggingOut.value = false
  }
}

// Les sous-routes activent leur section (/catalogue/:id => Catalogue). Les
// pages ne sont pas imbriquees cote routeur, la classe router-link-active ne
// suffit donc pas. "page" sur la page exacte, "true" sur une sous-page
// (element courant d'un ensemble, au sens ARIA).
function ariaCurrent(to: string): 'page' | 'true' | undefined {
  if (route.path === to) return 'page'
  if (to !== '/' && route.path.startsWith(`${to}/`)) return 'true'
  return undefined
}

// Recherche globale (decision V8) : la page catalogue lit ?q= et applique
// sa propre recherche.
const query = ref('')
const searchId = useId()
function submitSearch() {
  const q = query.value.trim()
  void navigateTo({ path: '/catalogue', query: q ? { q } : {} })
}

// Menu replie (< 1024px). Le panneau suit le bouton dans le DOM : Tab y entre
// naturellement, sans deplacer le focus de force ni le pieger.
const menuOpen = ref(false)
const toggleRef = ref<HTMLButtonElement | null>(null)
const panelId = useId()

function closeMenu(returnFocus = false) {
  if (!menuOpen.value) return
  menuOpen.value = false
  if (returnFocus) toggleRef.value?.focus()
}

watch(
  () => route.fullPath,
  () => {
    closeMenu()
  }
)
</script>

<template>
  <header class="nav" @keydown.esc="closeMenu(true)">
    <NuxtLink to="/" class="nav__brand">
      <img src="/logo-icon.png" alt="" class="nav__logo" width="43" height="38">
      {{ t('Le Fil des Chapitres') }}
    </NuxtLink>

    <button
      ref="toggleRef"
      type="button"
      class="nav__toggle"
      :aria-expanded="menuOpen"
      :aria-controls="panelId"
      :aria-label="menuOpen ? t('Fermer le menu') : t('Ouvrir le menu')"
      @click="menuOpen = !menuOpen"
    >
      <svg
width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        stroke-width="1.75" stroke-linecap="round" aria-hidden="true">
        <path v-if="menuOpen" d="M6 6l12 12M18 6 6 18" />
        <path v-else d="M4 7h16M4 12h16M4 17h16" />
      </svg>
    </button>

    <div :id="panelId" class="nav__panel" :class="{ 'is-open': menuOpen }">
      <nav class="nav__links-wrapper" :aria-label="t('Navigation principale')">
        <ul class="nav__links">
          <li v-for="link in links" :key="link.to">
            <NuxtLink
              :to="link.to"
              class="nav__link"
              :aria-current="ariaCurrent(link.to)"
              @click="closeMenu()"
            >
              {{ link.label }}
            </NuxtLink>
          </li>
        </ul>
      </nav>

      <form role="search" :aria-label="t('Recherche du site')" action="/catalogue" class="nav__search" @submit.prevent="submitSearch">
        <label :for="searchId" class="sr-only">{{ t('Rechercher un titre dans le catalogue') }}</label>
        <svg
width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m21 21-4.3-4.3" />
        </svg>
        <input
          :id="searchId"
          v-model="query"
          type="search"
          name="q"
          :placeholder="t('Rechercher...')"
          autocomplete="off"
        >
      </form>

      <div class="nav__setting">
        <span class="nav__setting-name" aria-hidden="true">{{ t('Langue') }}</span>
        <LanguageSwitcher />
      </div>

      <!-- Theme : dans le menu replie, sinon dans le menu du compte ou, sans
           compte, dans son propre menu. -->
      <div class="nav__setting nav__setting--compact">
        <span class="nav__setting-name" aria-hidden="true">{{ t('Thème') }}</span>
        <ThemeSwitcher />
      </div>
      <AppMenu v-if="!user" class="nav__theme-menu" :label="t('Thème')">
        <template #button>
          <svg
            width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            stroke-width="1.75" stroke-linecap="round" aria-hidden="true"
          >
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </svg>
        </template>
        <ThemeSwitcher />
      </AppMenu>

      <div v-if="loginTarget" class="nav__guest">
        <AppButton :to="loginTarget" variant="outline" size="sm">{{ t('Se connecter') }}</AppButton>
        <AppButton :to="SIGNUP_PATH" size="sm">{{ t('Créer un compte') }}</AppButton>
      </div>
    </div>

    <AppMenu v-if="user" class="nav__account" :label="accountLabel">
      <template #button>
        <span class="nav__avatar" aria-hidden="true">
          {{ initials(user.username) }}
          <!-- Nombre en CSS : le nom du bouton le dit deja. -->
          <span v-if="pendingSignups" class="nav__badge" :data-count="pendingSignups" />
        </span>
      </template>
      <div class="nav__identity">
        <strong>{{ user.username }}</strong>
        <span>{{ isAdmin ? t('Administrateur') : t('Membre') }}</span>
      </div>
      <NuxtLink to="/compte" class="menu-item">{{ t('Mon compte') }}</NuxtLink>
      <NuxtLink v-if="isAdmin" to="/demandes" class="menu-item">
        {{ t("Demandes d'inscription") }}
        <span v-if="pendingSignups" class="nav__count">{{ pendingSignups }}</span>
      </NuxtLink>
      <NuxtLink v-if="isAdmin" to="/a-verifier" class="menu-item">{{ t('Fiches à vérifier') }}</NuxtLink>
      <div class="nav__account-theme">
        <span aria-hidden="true">{{ t('Thème') }}</span>
        <ThemeSwitcher />
      </div>
      <button type="button" class="menu-item" :disabled="loggingOut" @click="handleLogout">
        {{ t('Se déconnecter') }}
      </button>
    </AppMenu>
  </header>
</template>

<style scoped>
.nav {
  position: sticky;
  top: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  gap: var(--space-5);
  height: 68px;
  padding: 0 28px;
  background-color: var(--color-bg);
  border-bottom: 1px solid var(--color-border);
}

.nav__brand {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 10px;
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 1.625rem;
  color: var(--color-text);
  text-decoration: none;
  white-space: nowrap;
}

.nav__logo {
  height: 38px;
  width: auto;
}

.nav__toggle {
  display: none;
}

.nav__panel {
  display: flex;
  flex: 1;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
}

.nav__links-wrapper {
  flex: 1;
}

.nav__links {
  display: flex;
  justify-content: center;
  gap: var(--space-1);
  list-style: none;
  margin: 0;
  padding: 0;
}

/* Texte en encre : le dore du UI kit (--color-accent-shade) n'atteint pas
   4.5:1 sur le fond creme. Le dore reste dans le soulignement. */
.nav__link {
  position: relative;
  display: flex;
  align-items: center;
  height: 44px;
  padding: 0 10px;
  font-family: var(--font-body);
  font-size: 1rem;
  color: var(--color-text);
  text-decoration: none;
  white-space: nowrap;
}

.nav__link[aria-current] {
  font-weight: 700;
}

.nav__link[aria-current]::after,
.nav__link:hover::after {
  content: '';
  position: absolute;
  left: 10px;
  right: 10px;
  bottom: 6px;
  height: 2px;
  background-color: var(--color-accent);
}

.nav__link:hover:not([aria-current])::after {
  background-color: var(--color-line);
}

.nav__search {
  display: flex;
  flex: 0 1 210px;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
  height: 44px;
  padding: 0 14px;
  color: var(--color-text-soft);
  background-color: var(--color-surface);
  border: 1px solid var(--color-field-border);
  border-radius: var(--radius-pill);
}

.nav__search svg {
  flex-shrink: 0;
}

/* Contour porte par la pilule entiere ; un champ texte affiche de toute
   facon son focus a la souris comme au clavier. */
.nav__search:focus-within {
  border-color: var(--color-focus);
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

.nav__search input {
  flex: 1;
  align-self: stretch;
  min-height: 42px;
  min-width: 0;
  border: 0;
  background: none;
  font-family: var(--font-body);
  font-size: 1rem;
  color: var(--color-text);
}

.nav__search input:focus-visible {
  outline: none;
}

.nav__setting-name,
.nav__setting--compact {
  display: none;
}

.nav__guest {
  display: flex;
  flex-shrink: 0;
  gap: var(--space-2);
}

.nav__guest .app-button {
  min-height: 44px;
  padding: 0 var(--space-3);
  white-space: nowrap;
}

.nav__avatar {
  position: relative;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  font-weight: 700;
  color: var(--color-primary-ink);
  background-color: var(--color-primary-tint);
  border: 2px solid var(--color-primary);
  border-radius: 50%;
}

.nav__account :deep(.app-menu__button) {
  border: 0;
  border-radius: 50%;
}

.nav__account :deep(.app-menu__panel) {
  width: 300px;
}

.nav__theme-menu :deep(.app-menu__panel) {
  min-width: 0;
}

.nav__badge,
.nav__count {
  min-width: 20px;
  padding: 0 5px;
  font-size: var(--fs-small);
  font-weight: 700;
  line-height: 20px;
  text-align: center;
  color: var(--color-on-accent);
  background-color: var(--color-accent);
  border-radius: var(--radius-pill);
}

.nav__badge {
  position: absolute;
  top: -8px;
  right: -8px;
}

.nav__badge::before {
  content: attr(data-count);
}

.nav__identity {
  display: flex;
  flex-direction: column;
  padding: var(--space-2) var(--space-3) var(--space-3);
  margin-bottom: var(--space-1);
  overflow-wrap: anywhere;
  border-bottom: 1px solid var(--color-border);
}

.nav__identity span {
  font-size: var(--fs-small);
  color: var(--color-text-soft);
}

.nav__account-theme {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 52px;
  padding: 0 var(--space-3);
}

.nav__account-theme + .menu-item {
  margin-top: var(--space-1);
}

/* Liens, recherche et reglages replies derriere le bouton menu. Panneau en
   position absolue : la barre garde sa hauteur, sans animation. */
@media (max-width: 1023px) {
  .nav {
    gap: var(--space-3);
    padding: 0 var(--space-4);
  }

  .nav__brand {
    margin-right: auto;
  }

  .nav__toggle {
    display: grid;
    flex-shrink: 0;
    place-items: center;
    width: 44px;
    height: 44px;
    padding: 0;
    color: var(--color-text);
    background: none;
    border: 1px solid var(--color-field-border);
    border-radius: var(--radius-md);
    cursor: pointer;
  }

  .nav__panel {
    display: none;
  }

  .nav__panel.is-open {
    position: absolute;
    top: 100%;
    left: 0;
    right: 0;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    max-height: calc(100vh - 68px);
    padding: var(--space-3) var(--space-4) var(--space-4);
    overflow-y: auto;
    background-color: var(--color-bg);
    border-bottom: 1px solid var(--color-border);
    box-shadow: var(--shadow-lift);
  }

  .nav__links-wrapper,
  .nav__search {
    flex: none;
  }

  .nav__links {
    flex-direction: column;
    gap: 0;
  }

  .nav__link {
    height: 48px;
    padding: 0 var(--space-3);
    font-size: 1.125rem;
    border-radius: var(--radius-sm);
  }

  .nav__link[aria-current] {
    background-color: var(--color-bg-sunken);
  }

  .nav__link[aria-current]::after,
  .nav__link:hover::after {
    display: none;
  }

  .nav__setting {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 56px;
    padding: 0 var(--space-3);
    border-top: 1px solid var(--color-border);
  }

  .nav__setting--compact {
    flex-wrap: wrap;
    gap: var(--space-1) var(--space-3);
    padding-block: var(--space-2);
  }

  .nav__setting-name {
    display: inline;
  }

  .nav__theme-menu,
  .nav__account-theme {
    display: none;
  }

  .nav__guest .app-button {
    flex: 1;
  }
}

@media (max-width: 639px) {
  /* Texte agrandi : le nom passe sur deux lignes au lieu de pousser le menu
     hors de l'ecran. */
  .nav__brand {
    flex-shrink: 1;
    min-width: 0;
    font-size: 1.375rem;
    line-height: var(--lh-tight);
    white-space: normal;
  }
}

@media (max-width: 359px) {
  .nav__logo {
    display: none;
  }
}
</style>
