<script setup lang="ts">
// Page publique (roadmap etape 26). Tout changement de donnee gardee, de
// duree ou d'hebergeur doit etre repris ici : docs/SECURITE.md section 2.8.
const CONTACT = 'mag.d3v+lefildeschapitres@pm.me'
const UPDATED = '24 décembre 2026'

const kept = [
  {
    what: 'Ton compte',
    detail: 'Pseudo, adresse e-mail, mot de passe (chiffré à sens unique, illisible), rôle.',
    why: 'Te connecter.',
    until: "Jusqu'à la suppression du compte.",
  },
  {
    what: 'Tes lectures',
    detail: 'Liste, chapitres lus, notes, commentaires, dates, tags et historique.',
    why: "C'est le service lui-même.",
    until: "Jusqu'à leur suppression ou celle du compte.",
  },
  {
    what: 'Ta session',
    detail: 'Un identifiant aléatoire, dans un cookie et sur le serveur.',
    why: 'Rester connecté.',
    until: '14 jours sans visite, 90 jours au plus.',
  },
  {
    what: "Ta demande d'inscription",
    detail:
      "Pseudo, adresse e-mail, mot de passe chiffré et ton mot de présentation. Ton pseudo est aussi envoyé sur Discord (société américaine) pour prévenir la personne qui gère le site.",
    why: "Décider d'ouvrir ton compte.",
    until: "Effacée si elle est refusée, ou après 30 jours sans réponse. Le mot de présentation s'efface dès l'accord.",
  },
  {
    what: 'Les invitations',
    detail: "L'adresse e-mail invitée, si l'invitation est nominative.",
    why: 'Réserver le lien à la bonne personne.',
    until: 'Effacée avec le compte, ou sur demande.',
  },
  {
    what: 'Ton adresse IP',
    detail: "En mémoire pour limiter les essais de connexion ; tronquée dans le journal des connexions.",
    why: 'Protéger les comptes.',
    until: "15 minutes en mémoire. Le journal suit la durée réglée chez l'hébergeur.",
  },
]
</script>

<template>
  <main class="page privacy">
    <AppPageHeader
      eyebrow="Le site"
      title="Confidentialité"
      :subtitle="`Ce que le site garde sur toi, où, et comment l'effacer. Mis à jour le ${UPDATED}.`"
    />

    <section>
      <h2>En bref</h2>
      <ul>
        <li>Pas de publicité, pas de mesure d'audience, aucune donnée vendue ni partagée.</li>
        <li>Ta liste n'est visible que par toi. Le catalogue, lui, est public.</li>
        <li>Tu peux tout télécharger et tout effacer toi-même, sans rien demander.</li>
      </ul>
    </section>

    <section>
      <h2>Qui est responsable ?</h2>
      <p>
        Le Fil des Chapitres est un projet personnel et non commercial de Mvth1s. Pour toute
        question : <a :href="`mailto:${CONTACT}`">{{ CONTACT }}</a>.
      </p>
    </section>

    <section>
      <h2>Ce que le site garde</h2>
      <ul class="privacy__items">
        <li v-for="item in kept" :key="item.what">
          <h3>{{ item.what }}</h3>
          <p>{{ item.detail }}</p>
          <p><strong>Pourquoi :</strong> {{ item.why }}</p>
          <p><strong>Combien de temps :</strong> {{ item.until }}</p>
        </li>
      </ul>
      <p>
        Ces données servent à te fournir le service que tu as demandé en créant ton compte. Celles
        qui protègent les comptes reposent sur l'intérêt légitime à sécuriser le site.
      </p>
      <p>
        Les webtoons que tu ajoutes au catalogue sont communs à tous. Le site retient qui les a
        ajoutés, sans jamais l'afficher ; ce lien disparaît avec ton compte.
      </p>
    </section>

    <section>
      <h2>Où sont tes données ?</h2>
      <ul>
        <li>
          <strong>alwaysdata</strong> (société française, serveurs en région parisienne) garde la
          base de données et les couvertures envoyées.
        </li>
        <li>
          <strong>Vercel</strong> (société américaine) affiche les pages, depuis Paris. Tes données y
          passent sans y être enregistrées par le site ; Vercel voit les adresses IP. Étant
          américaine, elle peut relever du droit des États-Unis. Voir
          <a href="https://vercel.com/legal/privacy-notice" target="_blank" rel="noopener noreferrer">sa politique</a>.
        </li>
      </ul>
    </section>

    <section>
      <h2>Cookies et sites extérieurs</h2>
      <p>
        Un seul cookie, <code>lfdc_session</code>, pour rester connecté. Ton choix de thème est
        retenu dans ton navigateur et n'est pas envoyé.
      </p>
      <p>
        Certaines couvertures viennent d'autres sites : ton navigateur les y télécharge
        directement, et ces sites voient ton adresse IP. Les liens de lecture mènent aussi à des
        sites tiers, avec leurs propres règles.
      </p>
    </section>

    <section>
      <h2>Tes droits</h2>
      <ul>
        <li>
          <strong>Récupérer</strong> tes données :
          <NuxtLink to="/liste/donnees">Mes données</NuxtLink>.
        </li>
        <li>
          <strong>Effacer</strong> ton compte : <NuxtLink to="/compte">Mon compte</NuxtLink>. C'est
          immédiat sur le site. Des copies de sauvegarde peuvent subsister un temps : les trois
          dernières faites avant une mise à jour, et celles de l'hébergeur, gardées quelques jours.
        </li>
        <li>
          <strong>Corriger, limiter ou t'opposer</strong> : écris à l'adresse ci-dessus.
        </li>
        <li>
          Si la réponse ne te convient pas, tu peux saisir la
          <a href="https://www.cnil.fr/fr/plaintes" target="_blank" rel="noopener noreferrer">CNIL</a>.
        </li>
      </ul>
    </section>
  </main>
</template>

<style scoped>
.privacy section {
  max-width: 760px;
  margin-bottom: var(--space-6);
}

.privacy h2 {
  margin: 0 0 var(--space-3);
  font-size: var(--fs-h3);
}

.privacy h3 {
  margin: 0 0 var(--space-1);
  font-size: var(--fs-body);
}

.privacy p {
  margin: 0 0 var(--space-3);
  line-height: var(--lh-body);
}

.privacy li {
  margin-bottom: var(--space-2);
  line-height: var(--lh-body);
}

.privacy a {
  color: var(--color-text);
  text-decoration-color: var(--color-accent);
  text-underline-offset: var(--space-1);
  overflow-wrap: anywhere;
}

.privacy__items {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: var(--space-4);
  margin: 0 0 var(--space-4);
  padding: 0;
  list-style: none;
}

.privacy__items li {
  margin: 0;
  padding: var(--space-4);
  background-color: var(--color-surface);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
}

.privacy__items p {
  margin: 0 0 var(--space-1);
  font-size: var(--fs-small);
}
</style>
