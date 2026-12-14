# CNAM Progress Tracker

Suivez et gérez votre progression dans vos UEs du CNAM de façon moderne, simple et personnalisée.

Vibecodé avec Cursor.

---

## 🚀 Fonctionnalités principales

- **Tableau d'avancement**
  - Visualisez toutes les UEs du CNAM
  - Filtrez par statut : À faire, En cours, Terminées
  - Recherche instantanée par code ou nom d'UE
  - Statut personnalisable pour chaque UE :
    - Not Selected (non suivie)
    - To Do (à faire)
    - In Progress (en cours)
    - Completed (terminée)
  - Ajoutez une note et un commentaire pour chaque UE terminée
  - Ajoutez des notes de progression pour les UEs en cours

- **Progression visuelle**
  - Cercle de progression animé avec pourcentage
  - Statistiques : nombre d'UEs terminées, en cours, à faire, total

- **Statistiques des notes**
  - Moyenne, médiane, meilleure et pire note
  - Nombre total de notes
  - Répartition graphique des notes par tranche

- **Gestion des données**
  - **Export** : sauvegardez toutes vos données dans un fichier JSON
  - **Import** : restaurez vos données depuis un fichier JSON
  - **Réinitialisation** : supprimez toutes vos données locales
  - Données stockées sur votre serveur, synchronisées entre vos appareils
  - Migration automatique proposée depuis l'ancienne version (localStorage)

- **Filtres avancés**
  - Filtre rapide par type d'UE (À faire, En cours, Terminées) via boutons
  - Filtre par statut global (select)
  - Affichage uniquement des UEs sélectionnées (checkbox)

- **Interface moderne et responsive**
  - Design épuré, couleurs douces, header rouge CNAM
  - Icônes pour chaque statut et chaque onglet
  - Adapté mobile/tablette/desktop

---

## 📦 Installation & Lancement

Prérequis : Node.js 22.18+ (TypeScript exécuté nativement, SQLite intégré via `node:sqlite`).

```bash
git clone https://github.com/lionrayonnant/BetterCnam.git
cd BetterCnam
npm install
npm run build   # construit le front dans web/dist
npm start       # serveur + front sur http://localhost:8080
```

Développement (deux terminaux) :

```bash
npm run dev:server   # API sur :8080 (rechargement automatique)
npm run dev          # front Vite sur :5173, /api est relayé vers :8080
npm test
```

### Configuration (variables d'environnement)

| Variable | Défaut | Rôle |
|---|---|---|
| `PORT` | `8080` | Port d'écoute |
| `HOST` | `0.0.0.0` | Interface d'écoute |
| `BETTERCNAM_DB` | `data/bettercnam.sqlite` | Base SQLite |
| `BETTERCNAM_WEB` | `web/dist` | Front construit |
| `BETTERCNAM_TOKEN` | *(vide)* | Si défini, l'API exige ce jeton (`Authorization: Bearer …`) |

### Mettre à jour le catalogue des UE

Les données viennent de [CnamUEScrapper](https://github.com/lionrayonnant/CnamUEScrapper) :

```bash
npm run update-data                                   # depuis GitHub
npm run update-data -- --from ../CnamUEScrapper/data  # depuis une copie locale
```

---

## 🎨 Technologies utilisées
- React + TypeScript, Vite, Vitest
- CSS moderne (responsive, flex, grid)
- Serveur Node.js (Hono) + SQLite

---

## 📱 Responsive
L'application est utilisable sur ordinateur, tablette et mobile.

---

## 🛡️ Confidentialité
Vos données restent sur **votre** serveur (par exemple une Raspberry Pi chez vous). Aucun service tiers n'est contacté.

---

## 📝 Auteur
- [lionrayonnant](https://github.com/lionrayonnant)

---

**Pour toute suggestion ou bug, ouvrez une issue sur le dépôt GitHub !**
