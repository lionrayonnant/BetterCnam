// Différences entre deux versions du catalogue, pour prévenir l'utilisateur des changements
// qui touchent son parcours (UE retirée, ECTS ou prérequis modifiés, ouvertures, programmes).

const CHAMPS_UE = ['nom', 'ects', 'prerequisGroupes'];
const egal = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
/** Les UE retirées conservées dans l'index comptent comme absentes. */
const active = ue => (ue && !ue.retiree ? ue : undefined);

/**
 * @param avant  { generatedAt, ues, offres, diplomes } (index tel qu'écrit dans web/public/data)
 * @param apres  idem, nouvelle version
 * @returns entrée d'historique, ou null si rien n'a changé
 */
export function diffCatalogue(avant, apres) {
  const ues = {};
  for (const code of new Set([...Object.keys(avant.ues), ...Object.keys(apres.ues)])) {
    const a = active(avant.ues[code]);
    const b = active(apres.ues[code]);
    if (!a && !b) continue;
    if (!b) ues[code] = { retiree: true };
    else if (!a) ues[code] = { ajoutee: true };
    else {
      const champs = {};
      for (const c of CHAMPS_UE) if (!egal(a[c], b[c])) champs[c] = [a[c] ?? null, b[c] ?? null];
      if (!egal(avant.offres[code], apres.offres[code])) champs.offres = true;
      if (Object.keys(champs).length) ues[code] = { champs };
    }
  }
  const diplomes = {};
  for (const code of new Set([...Object.keys(avant.diplomes), ...Object.keys(apres.diplomes)])) {
    const a = avant.diplomes[code];
    const b = apres.diplomes[code];
    if (!b) diplomes[code] = 'retire';
    else if (!a) diplomes[code] = 'ajoute';
    else if (!egal(a.annees, b.annees) || !egal(a.ects, b.ects)) diplomes[code] = 'modifie';
  }
  if (!Object.keys(ues).length && !Object.keys(diplomes).length) return null;
  return { du: avant.generatedAt ?? null, au: apres.generatedAt, ues, diplomes };
}

/** Ajoute une entrée à l'historique en gardant les plus récentes. */
export const ajouterHistorique = (historique, entree, max = 12) =>
  entree ? [...historique.filter(h => h.au !== entree.au), entree].slice(-max) : historique;
