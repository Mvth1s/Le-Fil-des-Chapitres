<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'
import { NuxtLink } from '#components'

type Variant = 'primary' | 'secondary' | 'outline' | 'ghost'
type Size = 'sm' | 'md'

const props = withDefaults(
  defineProps<{
    variant?: Variant
    size?: Size
    type?: 'button' | 'submit' | 'reset'
    disabled?: boolean
    // Formulaire soumis par un bouton place en dehors (actions d'une modale).
    form?: string
    // Lien avec l'apparence d'un bouton (jamais un <button> dans un <a>,
    // HTML invalide) : `to` = route interne (NuxtLink), `href` = lien externe
    // ouvert dans un nouvel onglet.
    to?: RouteLocationRaw
    href?: string
    // Avec href : lien de telechargement du meme site (export de donnees,
    // roadmap etape 20), ouvert sur place et non dans un nouvel onglet.
    download?: boolean
  }>(),
  {
    variant: 'primary',
    size: 'md',
    type: 'button',
    disabled: false,
    form: undefined,
    to: undefined,
    href: undefined,
    download: false,
  }
)

const tag = computed(() => (props.to ? NuxtLink : props.href ? 'a' : 'button'))
const tagAttrs = computed(() => {
  if (props.to) return { to: props.to }
  if (props.href && props.download) return { href: props.href, download: '' }
  if (props.href?.startsWith('mailto:')) return { href: props.href }
  if (props.href) return { href: props.href, target: '_blank', rel: 'noopener noreferrer' }
  return { type: props.type, disabled: props.disabled, form: props.form }
})
</script>

<template>
  <component :is="tag" v-bind="tagAttrs" class="app-button" :class="[`is-${variant}`, `is-${size}`]">
    <slot />
  </component>
</template>

<style scoped>
.app-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--spacing-xs);
  font-family: var(--font-body);
  font-weight: 700;
  border-radius: var(--radius-md);
  cursor: pointer;
  transition: opacity 0.15s ease;
  border: 2px solid transparent;
  /* Rendu en lien (to / href) : pas de soulignement par defaut. */
  text-decoration: none;
}

/* aria-disabled : desactive sans perdre le focus (ex. bouton de confirmation
   d'une modale pendant la requete). Le clic doit etre bloque par l'appelant. */
.app-button:disabled,
.app-button[aria-disabled='true'] {
  cursor: not-allowed;
  opacity: 0.5;
}

.app-button:not(:disabled):not([aria-disabled='true']):hover {
  opacity: 0.85;
}

.app-button:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

.is-sm {
  min-height: 44px;
  padding: var(--spacing-xs) var(--spacing-sm);
  font-size: var(--fs-small);
}

/* 19px + gras = "grand texte" au sens WCAG (>= 14pt/18.66px en gras). */
.is-md {
  padding: var(--spacing-sm) var(--spacing-lg);
  font-size: 19px;
}

/*
 * Texte en --color-on-primary : 5.24:1 sur l'olive en clair, 7.97:1 en
 * sombre. Conforme AA en texte courant, donc aussi en is-sm (14px), utilise
 * par la page "Mes donnees". (Avant l'etape 22, --color-text n'offrait que
 * 3.75:1, conforme seulement en grand texte.)
 */
.is-primary {
  background-color: var(--color-primary);
  color: var(--color-on-primary);
}

.is-secondary {
  background-color: var(--color-beige);
  color: var(--color-on-beige);
}

.is-outline {
  background-color: transparent;
  border-color: var(--color-primary);
  color: var(--color-text);
}

/* --color-primary en texte n'offre que 2.8:1 sur --color-bg (3.0:1 sur
   --color-surface), sous les 4.5:1 requis a 14px : le texte reste en
   --color-text (10.6:1) et le vert passe dans le soulignement, decoratif. */
.is-ghost {
  background-color: transparent;
  color: var(--color-text);
  text-decoration: underline;
  text-decoration-color: var(--color-primary);
  text-decoration-thickness: 2px;
  text-underline-offset: 4px;
}

.is-ghost:not(:disabled):not([aria-disabled='true']):hover {
  text-decoration-color: var(--color-text);
  opacity: 1;
}
</style>
