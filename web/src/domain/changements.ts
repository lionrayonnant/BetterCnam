import { estStatutValide, type EntreeProgression } from '../types';

/** Entrée de data/changements.json (produite par scripts/diff-catalogue.mjs). */
export interface ChangementCatalogue {
  du: string | null;
  au: string;
  ues: Record<string, { retiree?: true; ajoutee?: true; champs?: Record<string, [unknown, unknown] | true> }>;
  diplomes: Record<string, 'ajoute' | 'retire' | 'modifie'>;
}

export interface Alerte {
  code: string;
  type: 'ue' | 'diplome';
  message: string;
  au: string;
}

const listePrerequis = (v: unknown): string =>
  Array.isArray(v) && v.length ? (v as string[][]).map(g => g.join(' ou ')).join(', ') : 'aucun';

function messagesUE(champs: Record<string, [unknown, unknown] | true>): string[] {
  const m: string[] = [];
  if (Array.isArray(champs.ects)) m.push(`ECTS : ${champs.ects[0] ?? '?'} → ${champs.ects[1] ?? '?'}`);
  if (Array.isArray(champs.prerequisGroupes)) m.push(`prérequis : ${listePrerequis(champs.prerequisGroupes[1])} (avant : ${listePrerequis(champs.prerequisGroupes[0])})`);
  if (champs.offres) m.push('ouvertures (centres ou semestres) modifiées');
  if (Array.isArray(champs.nom)) m.push(`renommée « ${champs.nom[1]} »`);
  return m;
}

/**
 * Changements du catalogue postérieurs à `vuLe` qui concernent l'utilisateur : UE suivies non
 * validées (à faire, en cours, ajournées) et diplômes visés. Le plus récent l'emporte par code.
 */
export function alertesCatalogue(
  historique: ChangementCatalogue[],
  progression: Record<string, EntreeProgression>,
  diplomesVises: string[],
  vuLe?: string,
): Alerte[] {
  const parCle = new Map<string, Alerte>();
  const concernee = (code: string) => {
    const s = progression[code]?.statut;
    return !!s && s !== 'not_selected' && !estStatutValide(s);
  };
  for (const h of [...historique].sort((a, b) => a.au.localeCompare(b.au))) {
    if (vuLe && h.au <= vuLe) continue;
    for (const [code, c] of Object.entries(h.ues)) {
      if (!concernee(code)) continue;
      const messages = c.retiree ? ["n'est plus au catalogue"] : c.champs ? messagesUE(c.champs) : [];
      if (messages.length) parCle.set(`ue:${code}`, { code, type: 'ue', message: messages.join(' · '), au: h.au });
    }
    for (const [code, c] of Object.entries(h.diplomes)) {
      if (!diplomesVises.includes(code) || c === 'ajoute') continue;
      parCle.set(`diplome:${code}`, {
        code, type: 'diplome', au: h.au,
        message: c === 'retire' ? "n'est plus au catalogue" : 'programme modifié (UE, blocs ou ECTS)',
      });
    }
  }
  return [...parCle.values()].sort((a, b) => a.type.localeCompare(b.type) || a.code.localeCompare(b.code));
}
