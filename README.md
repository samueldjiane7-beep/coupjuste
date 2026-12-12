# Coup Juste

Guide et comparateur indépendant des raquettes de padel.

- `src/data.js` : la base de raquettes (une ligne par modèle, sources incluses). C'est le seul fichier à modifier pour ajouter une raquette ou un prix.
- `src/core.js` : notes Coup Juste, quiz, pages et guides.
- `src/client.js` : filtres, comparateur, quiz dans le navigateur.
- `node build.mjs` génère :
  - `dist/site/` : le site statique (une page par raquette, plan du site, données structurées Product). À mettre en ligne tel quel sur Vercel, Netlify ou un hébergement OVH.
  - `dist/artifact/` : la version une page pour tester.

Mise en ligne sur Vercel : créer un projet, dossier racine = ce dossier, commande de build `node build.mjs`, dossier de sortie `dist/site`.
Avant la mise en ligne : remplir les champs « À compléter » des mentions légales et de la confidentialité (dans `src/core.js`), et remplacer `CJ.site` par le vrai domaine.

## Hébergement (Cloudflare Pages ou Netlify, gratuit)
0. Version actuelle : GitHub Pages (.github/workflows/site.yml), adresse https://samueldjiane7-beep.github.io/coupjuste/
1. Avec un domaine : relier ce dépôt à Cloudflare Pages (ou Netlify), ou garder GitHub Pages et changer CJ_BASE et CJ_SITE.
2. Commande de build : `node build.mjs` · Dossier de sortie : `dist/site` · Node 20 ou plus.
3. Ajouter le domaine (ex. coupjuste.fr) dans l'onglet « Domaines personnalisés ».

## Prix chaque semaine
`.github/workflows/prix.yml` lance `tools/update_prices.mjs` chaque lundi : il relit les prix des boutiques, puis `build.mjs`
ajoute le relevé à `tools/prices_history.json` (courbe des fiches) et le commit déclenche la republication.

## À faire avant l'ouverture au public
- Remplacer les photos des boutiques (version de test) par celles des flux d'affiliation ou des marques.
- Remplir les mentions légales et la confidentialité, et vérifier `CJ.site`.
