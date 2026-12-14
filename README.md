# BetterCnam

Suivez votre parcours au Cnam : UE, diplôme visé, planification des semestres, arbre de compétences et un peu de jeu pour garder le rythme. L'application est auto-hébergée, par exemple sur une Raspberry Pi chez vous, et vos données ne quittent pas votre serveur.

## Fonctionnalités

- **Tableau de bord** : avancement du diplôme visé en ECTS (par année), UE en cours, prochaines UE accessibles, activité récente.
- **Catalogue des UE** : plus de 1 100 UE du Cnam, recherche sans accents (code, intitulé, thématique), filtres par statut, département et diplôme. La fiche détaillée de chaque UE affiche les prérequis, objectifs, compétences, diplômes concernés et un lien vers cnam.fr.
- **Suivi** : statut (à faire, en cours, validée, ajournée, dispensée), note, semestre de passage, commentaire. Tout est synchronisé entre vos appareils.
- **Planification** : colonnes par semestre en glisser-déposer et charge en ECTS avec plafond. Des alertes signalent une UE non ouverte ce semestre dans votre centre, un prérequis mal ordonné, une surcharge ou une UE oubliée sur un semestre passé. La **planification automatique** répartit le reste du diplôme et estime votre date de fin.
- **Comparateur de diplômes** : ce que valent vos UE validées dans chacun des diplômes du Cnam (pourcentage, ECTS restants), pour repérer les passerelles.
- **Alertes catalogue** : après chaque mise à jour du catalogue, le tableau de bord signale les changements qui touchent vos UE suivies et vos diplômes visés.
- **Arbre de compétences** : le programme du diplôme bloc par bloc (choix « X ECTS parmi », parcours alternatifs, liens de prérequis), plus une vue des thématiques acquises de la découverte à l'expertise.
- **Statistiques** : moyenne pondérée par les ECTS, médiane, répartition des notes, ECTS validés par semestre.
- **Gamification** (optionnelle, à activer dans les réglages) : XP (pondérée par les ECTS et la note), niveaux et titres, 18 badges, série de semaines d'activité.
- **Données** : export et import JSON (y compris les exports de l'ancienne version), migration automatique proposée depuis le localStorage de la v1.
- Thème clair, sombre ou automatique ; interface adaptée au mobile.

## Déploiement sur Raspberry Pi

Prérequis sur la Pi : Raspberry Pi OS 64 bits, **Node.js ≥ 22.18** ([NodeSource](https://github.com/nodesource/distributions)), `rsync` et `curl`.

Depuis votre poste, dans le dépôt :

```bash
./deploy/deploy.sh pi@raspberrypi.local
```

Le script :
1. lance les tests et construit le front sur votre poste (la Pi n'a pas besoin des outils de build) ;
2. envoie le projet par `rsync` ;
3. exécute `deploy/install.sh` sur la Pi, qui :
   - crée l'utilisateur système `bettercnam` ;
   - installe le projet dans `/opt/bettercnam` (seule dépendance de production : Hono, environ 2 Mo) ;
   - installe et démarre les services.

Relancez la même commande pour chaque mise à jour.

| Élément | Emplacement |
|---|---|
| Service | `bettercnam.service` (port 8080, redémarrage automatique, durci) |
| Base de données | `/var/lib/bettercnam/bettercnam.sqlite` |
| Sauvegardes | `/var/lib/bettercnam/sauvegardes/` (chaque nuit, 7 conservées) via `bettercnam-sauvegarde.timer` |
| Configuration | `/etc/bettercnam.env` (voir `deploy/bettercnam.env.exemple`) |
| Journaux | `journalctl -u bettercnam` |

**Accès hors du réseau local** : définissez `BETTERCNAM_TOKEN` dans `/etc/bettercnam.env` (l'application demandera ce jeton) et placez un reverse proxy HTTPS devant (voir `deploy/Caddyfile.exemple`).

**Restaurer une sauvegarde** : `sudo systemctl stop bettercnam`, copiez le fichier voulu sur `/var/lib/bettercnam/bettercnam.sqlite`, puis `sudo systemctl start bettercnam`.

## Développement

```bash
npm install
npm run dev:server   # API sur :8080 (rechargement automatique)
npm run dev          # front Vite sur :5173, /api relayé vers :8080
npm test             # tests front (Vitest) et API (node:test)
npm run build        # front de production dans web/dist
npm start            # serveur + front sur :8080
```

### Configuration

| Variable | Défaut | Rôle |
|---|---|---|
| `PORT` | `8080` | Port d'écoute |
| `HOST` | `0.0.0.0` | Interface d'écoute |
| `BETTERCNAM_DB` | `data/bettercnam.sqlite` | Base SQLite |
| `BETTERCNAM_WEB` | `web/dist` | Front construit |
| `BETTERCNAM_TOKEN` | *(vide)* | Si défini, l'API exige `Authorization: Bearer <jeton>` |
| `BETTERCNAM_SAUVEGARDES` | `data/sauvegardes` | Dossier des sauvegardes (`npm run sauvegarde -w server`) |
| `BETTERCNAM_SAUVEGARDES_NB` | `7` | Nombre de sauvegardes conservées |

### Mettre à jour le catalogue

Le catalogue (UE, diplômes, ouvertures par centre et semestre) vient de [CnamUEScrapper](https://github.com/lionrayonnant/CnamUEScrapper), qui le met à jour chaque mois :

```bash
npm run update-data                                   # depuis GitHub
npm run update-data -- --from ../CnamUEScrapper/data  # depuis une copie locale
```

Les UE qui disparaissent du catalogue sont conservées, marquées « Retirée » (`scripts/ues-retirees.json`, à commiter avec les données). Les UE absentes du catalogue peuvent aussi être ajoutées depuis l'application (UE personnelles).

Chaque mise à jour compare l'ancien et le nouveau catalogue et enregistre les différences dans `web/public/data/changements.json` (12 dernières mises à jour) : l'application en tire les alertes du tableau de bord.

Committez ensuite `web/public/data/` et redéployez.

## Architecture

```text
web/      React 18 + TypeScript, Vite. Aucune dépendance d'interface externe.
  src/domain/   logique métier pure et testée : évaluation des programmes, planification, XP et badges, statistiques
  src/vues/     tableau de bord, UE, arbre, planification, statistiques, profil, réglages
  public/data/  catalogue : ues.json (index), ues-details.json et offres.json (chargés à la demande), diplomes.json
server/   Node ≥ 22.18 (TypeScript exécuté nativement) + Hono + node:sqlite
  src/db.ts     schéma et accès SQLite : progression, journal d'événements, profil, badges
  src/app.ts    API REST /api/*
deploy/   systemd, sauvegardes, scripts d'installation et de déploiement
scripts/  mise à jour du catalogue
```

## Auteur

[lionrayonnant](https://github.com/lionrayonnant). Suggestions et bugs : ouvrez une issue.
