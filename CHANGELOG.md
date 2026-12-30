# Changelog

## Non publié

### Ajouté
- **Année d'entrée** par diplôme (réglages) : les années précédentes ne sont ni affichées, ni comptées, ni planifiées. La licence informatique (LG02501A) commence en L3 par défaut, avec l'expérience prévue pour les admis directs.

### Corrigé
- **Diplômes d'ingénieur en informatique** : « 4 UE dans au moins 3 domaines de compétences » est évalué comme un seul choix de 24 ECTS (auparavant un bloc impossible à remplir, plus 5 domaines tous obligatoires). « Trois UE à choisir » se remplit jusqu'à 18 ECTS. Chaque année compte bien 60 ECTS. La planification automatique suit la même règle.
- Quand un choix est satisfait, les UE restantes sont repliées derrière « Voir les N UE non nécessaires » et ne sont plus proposées.

### Modifié
- **Trois onglets au lieu de cinq** : Parcours (remplace le tableau de bord et l'arbre), Mes UE, Planning. Les statistiques s'ouvrent depuis la moyenne dans Mes UE, le comparateur depuis les réglages.
- **Parcours** : seule l'année en cours est dépliée, les blocs terminés tiennent sur une ligne, et un choix ne montre que les UE retenues (les autres options sont à un clic). Chaque UE indique ses prérequis manquants et les UE obligatoires qu'elle prépare.
- **Mes UE** : uniquement les UE suivies. Le catalogue n'apparaît que dans les résultats de recherche, UE du diplôme d'abord.
- **Planning** : contraintes repliées, une seule alerte de prérequis par UE (en plus de « Non ouverte ce semestre » et « Semestre déjà passé »).
- **Fiche UE** : thématiques, département et liste des autres diplômes retirés.
- **Couleurs** : fond neutre, bleu pour l'action et « en cours », vert pour le validé, gris pour le reste.
- **Parcours Cybersécurité (CYC9106A)** : blocs regroupés et nommés.

### Performances
- Catalogue inchangé : il n'est plus renvoyé à chaque visite (ETag, réponse 304), soit environ 270 Ko de moins. Il se charge aussi en parallèle de l'application.
- L'interface n'est plus redessinée à chaque enregistrement ni à l'ouverture d'une fiche, et la recherche ne normalise les textes qu'une fois.

### Retiré
- Indicateurs, activité récente et suggestions du tableau de bord, vue « Compétences », liens tracés entre UE, filtres par statut et département.

## 2.4.0 — 2026-12

Identité visuelle sobre, alignée sur Matinale : lisibilité et données d'abord.

### Modifié
- **Police du système** à la place de Fraunces, Inter et JetBrains Mono (paquets `@fontsource` retirés) ; chiffres tabulaires partout pour aligner les colonnes.
- **Palette papier chaud** (clair et sombre), accent rouille réservé aux liens, actions et onglet actif ; couleurs d'état réservées au statut des UE.
- **Sections séparées par des filets** au lieu de cartes encadrées et ombrées ; onglets et filtres en liens texte soulignés ; barre du haut sans flou.
- **Graphiques plats** : barres de progression sans hachures, histogramme des notes monochrome (seules les notes < 10 en rouge).
- Emojis décoratifs remplacés par des signes typographiques (arbre, activité récente, planification) ; animations « pop » des notifications et niveaux supprimées.

### Ajouté
- Test des contrastes (`web/src/styles.test.ts`) : textes et couleurs d'état ≥ 4,5:1 dans chaque thème.

## 2.3.0 — 2026-12

Un catalogue complet, et vos UE hors catalogue.

### Ajouté
- **UE personnelles** : « Mes UE › UE personnelle » (ou depuis une recherche sans résultat) crée une UE absente du catalogue (code, intitulé, ECTS, département). Elle est synchronisée avec votre profil, se suit comme les autres et compte dans vos ECTS. Depuis la fiche, on peut la modifier ou la supprimer (le suivi est conservé).
- **UE retirées du catalogue** : les UE qui disparaissent du catalogue Cnam restent disponibles, marquées « Retirée » (liste versionnée dans `scripts/ues-retirees.json`, initialisée avec les 181 UE du catalogue 2025 absentes en 2026, dont SEC105). Leur fiche permet de compléter l'intitulé et les ECTS.
- **Catalogue plus complet** : CnamUEScrapper parcourt désormais aussi les diplômes absents de la recherche par UE et récupère la fiche des UE seulement citées dans un programme (via leur permalien) : beaucoup moins d'UE « incomplètes » (ex. CYB202 a désormais prérequis, objectifs et compétences).

## 2.2.0 — 2026-12

L'outil se recentre sur le parcours : où en suis-je, quel diplôme viser, qu'est-ce qui a changé.

### Ajouté
- **Comparer les diplômes** : chaque diplôme du catalogue est évalué avec vos UE validées (pourcentage, ECTS restants, UE qui comptent) pour repérer les passerelles ; « Viser ce diplôme » l'ajoute à vos objectifs.
- **Statuts « Ajournée » et « Dispensée »** (fiche UE) : une UE dispensée (VAE, VES, équivalence) compte comme validée, sans note ; une UE ajournée ne valide pas, garde sa note et sort de la planification jusqu'à ce que vous la repassiez en « À faire ». La fiche rappelle les ajournements passés.
- **Alertes de changements du catalogue** : `npm run update-data` tient un historique des différences (`data/changements.json`) ; le tableau de bord signale les UE suivies retirées, aux ECTS, prérequis ou ouvertures modifiés, et les programmes de diplômes visés modifiés.
- **Gamification discrète par défaut** : ni niveau, ni badge, ni notification ; le mode complet se réactive dans les réglages (XP et badges restent calculés).

### Modifié
- Base de données en version 2 (migration automatique au démarrage).

## 2.1.0 — 2026-12

Nouvelle identité visuelle et passe d'ergonomie.

### Identité « Carnet de parcours »
- Palette papier et encre (fond crème, bleu nuit), vermillon réservé aux actions ; l'app ne reprend plus le rouge institutionnel du Cnam.
- Typographies embarquées (aucun appel externe) : Fraunces pour les titres, Inter pour l'interface, JetBrains Mono pour les codes d'UE.
- Nouveau logo (jalons reliés vers un objectif) et favicon ; thème sombre revu.

### Ergonomie
- **Mes UE** : bascule « Mon suivi / Tout le catalogue » séparée des filtres de statut, compteurs par statut, bouton pour chercher dans le catalogue quand le suivi ne donne rien.
- Lignes d'UE : le statut n'est plus affiché deux fois (puce + sélecteur) ; les UE suggérées ont un simple bouton « Ajouter ».
- **Tableau de bord** : carte du diplôme sans aplat rouge, légende de la barre (validés / en cours), sous-titre contextuel (semestre, UE en cours), raccourcis vers l'arbre, Mes UE et la planification.
- **Arbre** : liens de prérequis affichés uniquement autour de l'UE survolée, légende distinguant clairement « Disponible » et « Prérequis manquants », libellé « Parcours suivi ».
- **Planification** : cartes plus légères (sélecteur de semestre discret), colonnes vides signalées comme zones de dépôt, charge lisible.
- **Fiche UE** : statut et alerte de prérequis dans l'en-tête fixe ; le bouton Fermer n'apparaît plus comme sélectionné à l'ouverture.
- Notifications : plusieurs badges obtenus d'un coup sont regroupés en une seule notification, trois au plus à l'écran.
- Pastille de niveau libellée dans l'en-tête.

## 2.0.0 — 2026-12

Refonte complète pour l'auto-hébergement (Raspberry Pi).

### Ajouté
- **Serveur** Node.js + SQLite (`node:sqlite`, Hono) : progression synchronisée entre appareils, jeton d'accès optionnel, sauvegardes quotidiennes.
- **Catalogue enrichi** via CnamUEScrapper (nouveau site du Cnam) : ECTS, prérequis, objectifs, compétences, diplômes et leurs programmes, ouvertures par centre et semestre.
- **Tableau de bord** : diplôme visé, ECTS par année, prochaines UE accessibles, activité récente.
- **Planification** : semestres en glisser-déposer, charge en ECTS, alertes (UE non ouverte, prérequis, surcharge), planification automatique avec date de fin estimée.
- **Arbre de compétences** : programme du diplôme bloc par bloc avec liens de prérequis, et vue des compétences acquises.
- **Gamification** : XP, niveaux, 18 badges, série de semaines d'activité.
- Fiche UE détaillée, statistiques (moyenne pondérée, ECTS par semestre), thème sombre, interface mobile.
- Déploiement : `deploy/deploy.sh`, service systemd durci, timer de sauvegarde, exemple Caddy.

### Modifié
- Create React App remplacé par Vite ; les dépendances de production du serveur font environ 2 Mo.
- L'interface est entièrement en français.

### Corrigé
- Une note de 0 était ignorée ou affichée vide.
- Médiane fausse avec un nombre pair de notes.
- Le filtre rapide ne pouvait plus être désactivé.

### Migration depuis la 1.x
Au premier lancement, l'application propose d'importer la progression enregistrée dans le navigateur. Les fichiers exportés par la 1.x peuvent aussi être importés depuis les réglages.
