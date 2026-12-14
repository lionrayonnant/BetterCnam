#!/usr/bin/env bash
# Déploiement depuis votre poste vers la Raspberry Pi.
#   ./deploy/deploy.sh pi@raspberrypi.local
# Construit le front localement (la Pi n'a pas besoin des outils de build), envoie le projet
# puis lance l'installation sur la Pi.
set -euo pipefail

CIBLE="${1:?Usage : $0 utilisateur@hote}"
RACINE="$(cd "$(dirname "$0")/.." && pwd)"
DOSSIER_DISTANT="bettercnam-deploiement"

cd "$RACINE"
npm ci --no-audit --no-fund
npm test
npm run build

rsync -az --delete \
  --exclude node_modules --exclude .git --exclude 'data/*.sqlite*' --exclude data/sauvegardes \
  ./ "$CIBLE:$DOSSIER_DISTANT/"

ssh -t "$CIBLE" "sudo ./$DOSSIER_DISTANT/deploy/install.sh"
