// UE retirées du catalogue Cnam : conservées pour que l'on puisse encore suivre une UE déjà passée
// (ex. SEC105). Leur liste est versionnée dans scripts/ues-retirees.json.

const CHAMPS_CONSERVES = ['nom', 'ects', 'nature', 'departement', 'thematiques'];

/**
 * Met à jour la liste des UE retirées : celles qui réapparaissent en sortent, celles qui
 * disparaissent du nouveau catalogue y entrent avec leurs dernières informations connues.
 * @param retirees  { CODE: { nom, ects?, …, vueLe } }
 * @param ancien    { generatedAt, ues } index précédent (peut contenir des UE déjà marquées retirées)
 * @param nouvelles { CODE: UE } nouvel index (sans les retirées)
 */
export function majRetirees(retirees, ancien, nouvelles) {
  const resultat = Object.fromEntries(Object.entries(retirees).filter(([code]) => !nouvelles[code]));
  const vueLe = ancien?.generatedAt?.slice(0, 10) ?? null;
  for (const [code, ue] of Object.entries(ancien?.ues ?? {})) {
    if (ue.retiree || nouvelles[code]) continue;
    const info = Object.fromEntries(CHAMPS_CONSERVES.filter(c => ue[c] != null).map(c => [c, ue[c]]));
    resultat[code] = { ...info, vueLe };
  }
  return Object.fromEntries(Object.entries(resultat).sort(([a], [b]) => a.localeCompare(b)));
}

/** Ajoute à l'index les UE retirées, marquées « retiree ». */
export function ajouterRetirees(index, retirees) {
  const resultat = { ...index };
  for (const [code, info] of Object.entries(retirees)) {
    if (!resultat[code]) resultat[code] = { code, ...info, retiree: true };
  }
  return resultat;
}
