#!/usr/bin/env bash
# Installation (ou mise à jour) de BetterCnam sur la Raspberry Pi.
# À lancer sur la Pi, depuis le dossier envoyé par deploy.sh :  sudo ./deploy/install.sh
set -euo pipefail

DEST=/opt/bettercnam
SOURCE="$(cd "$(dirname "$0")/.." && pwd)"

[[ $EUID -eq 0 ]] || { echo "À lancer avec sudo." >&2; exit 1; }

version_node=$(node -p 'process.versions.node' 2>/dev/null || echo 0)
if ! node -e 'const [a,b]=process.versions.node.split(".").map(Number); process.exit(a>22||(a===22&&b>=18)?0:1)' 2>/dev/null; then
  echo "Node.js >= 22.18 requis (trouvé : $version_node). Voir https://github.com/nodesource/distributions" >&2
  exit 1
fi

id bettercnam &>/dev/null || useradd --system --home /var/lib/bettercnam --shell /usr/sbin/nologin bettercnam
install -d -o bettercnam -g bettercnam /var/lib/bettercnam

if [[ "$SOURCE" != "$DEST" ]]; then
  install -d "$DEST"
  rsync -a --delete --exclude node_modules --exclude /data "$SOURCE"/ "$DEST"/
fi
[[ -f "$DEST/web/dist/index.html" ]] || { echo "web/dist manquant : lancez « npm run build » avant le déploiement." >&2; exit 1; }

cd "$DEST"
npm ci --omit=dev --workspace server --no-audit --no-fund

[[ -f /etc/bettercnam.env ]] || install -m 640 -g bettercnam deploy/bettercnam.env.exemple /etc/bettercnam.env
install -m 644 deploy/bettercnam.service deploy/bettercnam-sauvegarde.service deploy/bettercnam-sauvegarde.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now bettercnam-sauvegarde.timer
systemctl enable bettercnam.service
systemctl restart bettercnam.service

port=$(sed -n 's/^PORT=//p' /etc/bettercnam.env | tail -1)
port=${port:-8080}
# Le démarrage peut dépasser quelques secondes sur une Pi : on réessaie jusqu'à 15 s.
for _ in $(seq 15); do
  sleep 1
  code=$(curl -s -o /dev/null -w '%{http_code}' "http://localhost:${port}/api/sante" || true)
  [[ "$code" == 200 || "$code" == 401 ]] && break
done
if [[ "$code" == 200 || "$code" == 401 ]]; then
  echo "BetterCnam est démarré : http://$(hostname -I | awk '{print $1}'):${port}"
else
  echo "Le service ne répond pas (HTTP ${code:-aucune réponse}), voir : journalctl -u bettercnam -n 50" >&2
  exit 1
fi
