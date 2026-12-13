# Changelog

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
