import { estStatutValide, type EntreeProgression, type GroupeProgramme, type Offre, type PreferencesPlanification } from '../types';
import { estValidee, ectsUE, libellePrerequis, prerequisCites, prerequisManquants, type Contexte, type EvaluationDiplome, type EvaluationGroupe } from './arbre';
import { ordreSemestre, semestreDe } from './semestres';

export const ECTS_MAX_DEFAUT = 24;
const HORIZON = 20; // semestres

// --------------------------------------------------------------------------- semestres

export const semestreSuivant = (s: string): string => {
  const debut = Number(s.slice(0, 4));
  if (s.endsWith('S1')) return `${s.slice(0, 7)} S2`;
  return `${debut + 1}-${String((debut + 2) % 100).padStart(2, '0')} S1`;
};

export const sequenceSemestres = (depuis: string, nombre: number): string[] => {
  const liste = [depuis];
  while (liste.length < nombre) liste.push(semestreSuivant(liste[liste.length - 1]));
  return liste;
};

const periode = (s: string): 'S1' | 'S2' => (s.endsWith('S2') ? 'S2' : 'S1');

/**
 * Unités d'activité (codes « UA… ») : expérience professionnelle, stage, rapport. Elles se valident
 * hors des semestres de cours et ne comptent donc pas dans la charge.
 */
export const estUniteActivite = (code: string): boolean => /^UA[A-Z0-9]/.test(code);

// --------------------------------------------------------------------------- disponibilité

export type Disponibilite = 'ouverte' | 'fermee' | 'inconnue';

const estADistance = (m: string) => /distance/i.test(m);

/** Ouvertures retenues selon les préférences (centre, distance). */
export function offresRetenues(offres: Offre[] | undefined, prefs: PreferencesPlanification = {}): Offre[] {
  return (offres ?? [])
    .filter(o => !prefs.centre || o.centre === prefs.centre)
    .map(o => (prefs.distanceSeulement ? { ...o, modalites: o.modalites.filter(estADistance) } : o))
    .filter(o => !prefs.distanceSeulement || o.modalites.length > 0);
}

/**
 * L'UE peut-elle être suivie ce semestre ? Une UE annuelle commence au S1 et occupe les deux semestres.
 * « inconnue » quand le catalogue n'a aucune information d'ouverture pour cette UE.
 */
export function disponibilite(offres: Offre[] | undefined, semestre: string, prefs: PreferencesPlanification = {}): Disponibilite {
  if (!offres || offres.length === 0) return 'inconnue';
  const p = periode(semestre);
  const ouverte = offresRetenues(offres, prefs).some(o => o.periode === p || o.periode === 'S1S2' || (o.periode === 'annuel' && p === 'S1'));
  return ouverte ? 'ouverte' : 'fermee';
}

export const estAnnuelle = (offres: Offre[] | undefined, prefs: PreferencesPlanification = {}): boolean => {
  const retenues = offresRetenues(offres, prefs);
  return retenues.length > 0 && retenues.every(o => o.periode === 'annuel');
};

/** Semestres où l'UE est ouverte, résumé lisible (« S1 », « S2 », « S1 et S2 », « annuelle »). */
export function resumeOuverture(offres: Offre[] | undefined, prefs: PreferencesPlanification = {}): string | null {
  const r = offresRetenues(offres, prefs);
  if (!offres?.length) return null;
  if (r.length === 0) return prefs.centre ? `non ouverte à ${prefs.centre}` : 'non ouverte';
  const s1 = r.some(o => o.periode === 'S1' || o.periode === 'S1S2');
  const s2 = r.some(o => o.periode === 'S2' || o.periode === 'S1S2');
  const annuel = r.some(o => o.periode === 'annuel');
  if (s1 && s2) return 'S1 et S2';
  if (s1) return annuel ? 'S1 ou annuelle' : 'S1';
  if (s2) return annuel ? 'S2 ou annuelle' : 'S2';
  return 'annuelle';
}

// --------------------------------------------------------------------------- plan courant

export interface ContextePlan extends Contexte {
  offres: Record<string, Offre[]>;
  prefs: PreferencesPlanification;
  /** Semestre en cours (par défaut : celui de la date du jour). */
  semestreCourant?: string;
}

const courant = (c: ContextePlan) => c.semestreCourant ?? semestreDe(new Date());
const plafond = (c: ContextePlan) => c.prefs.ectsMax || ECTS_MAX_DEFAUT;

/** Semestre auquel une UE suivie est rattachée dans le plan (les UE en cours sans semestre vont au semestre courant). */
export function semestrePlanifie(c: ContextePlan, e: EntreeProgression): string | null {
  // Une tentative ajournée appartient au passé : l'UE est à replanifier (statut « à faire »).
  if (e.statut === 'not_selected' || e.statut === 'failed') return null;
  if (e.semestre) return e.semestre;
  return e.statut === 'in_progress' ? courant(c) : null;
}

/** Charge en ECTS par semestre ; une UE annuelle compte pour moitié sur chacun des deux semestres. */
export function chargeParSemestre(c: ContextePlan, affectations: Record<string, string>): Map<string, number> {
  const charge = new Map<string, number>();
  const ajouter = (s: string, n: number) => charge.set(s, (charge.get(s) ?? 0) + n);
  for (const [code, s] of Object.entries(affectations)) {
    if (estUniteActivite(code)) continue;
    const ects = ectsUE(c, code) || 3;
    if (estAnnuelle(c.offres[code], c.prefs) && s.endsWith('S1')) {
      ajouter(s, ects / 2);
      ajouter(semestreSuivant(s), ects / 2);
    } else ajouter(s, ects);
  }
  return charge;
}

export type TypeAlerte = 'fermee' | 'prerequis' | 'surcharge' | 'passe';

export interface Alerte {
  type: TypeAlerte;
  code?: string;
  semestre: string;
  message: string;
  /** Prérequis en cause (type « prerequis »). */
  prerequis?: string;
}

/** Affectations (UE → semestre) des UE suivies non validées. */
export function affectationsActuelles(c: ContextePlan): Record<string, string> {
  const r: Record<string, string> = {};
  for (const e of Object.values(c.progression)) {
    if (estStatutValide(e.statut)) continue;
    const s = semestrePlanifie(c, e);
    if (s) r[e.code] = s;
  }
  return r;
}

export function alertesPlan(c: ContextePlan, affectations = affectationsActuelles(c)): Alerte[] {
  const alertes: Alerte[] = [];
  const maintenant = ordreSemestre(courant(c));
  for (const [code, s] of Object.entries(affectations)) {
    if (estUniteActivite(code)) continue;
    if (ordreSemestre(s) < maintenant && c.progression[code]?.statut === 'to_do') {
      alertes.push({ type: 'passe', code, semestre: s, message: `${code} est planifiée sur un semestre déjà passé` });
    }
    if (disponibilite(c.offres[code], s, c.prefs) === 'fermee') {
      alertes.push({ type: 'fermee', code, semestre: s, message: `${code} n'est pas ouverte au ${periode(s)}${c.prefs.centre ? ` à ${c.prefs.centre}` : ''}` });
    }
    for (const g of prerequisManquants(c, code)) {
      const planifiees = g.filter(p => affectations[p]).map(p => affectations[p]);
      if (planifiees.some(sp => ordreSemestre(sp) < ordreSemestre(s))) continue;
      const libelle = libellePrerequis(g);
      alertes.push({
        type: 'prerequis', code, semestre: s, prerequis: libelle,
        message: planifiees.length
          ? `${libelle} (prérequis de ${code}) est planifiée au même semestre ou après`
          : `${libelle}, prérequis de ${code}, n'est ni validée ni planifiée`,
      });
    }
  }
  for (const [s, ects] of chargeParSemestre(c, affectations)) {
    if (ects > plafond(c)) alertes.push({ type: 'surcharge', semestre: s, message: `${s} : ${ects} ECTS, au-delà de votre plafond de ${plafond(c)}` });
  }
  return alertes;
}

// --------------------------------------------------------------------------- planification automatique

/** UE encore à valider pour compléter le programme, en respectant les choix (« X ECTS parmi »). */
export function uesRestantes(c: ContextePlan, ev: EvaluationDiplome): string[] {
  const resultat: string[] = [];
  const suivie = (code: string) => {
    const s = c.progression[code]?.statut;
    return s === 'in_progress' || s === 'to_do';
  };
  // Pour un choix : d'abord les UE déjà suivies, puis celles ouvertes et sans prérequis manquant.
  const score = (code: string) =>
    (suivie(code) ? 0 : 10) + (disponibilite(c.offres[code], 'S1', c.prefs) === 'fermee' && disponibilite(c.offres[code], 'S2', c.prefs) === 'fermee' ? 5 : 0)
    + prerequisManquants(c, code).length;

  const choisir = (codes: string[], requis: number) => {
    let cumul = 0;
    // Une UE déjà retenue ailleurs (ex. obligatoire du parcours) ne compte pas pour ce choix.
    for (const code of [...codes].filter(x => !estValidee(c, x) && !resultat.includes(x)).sort((a, b) => score(a) - score(b) || ectsUE(c, b) - ectsUE(c, a))) {
      if (cumul >= requis) break;
      resultat.push(code);
      cumul += ectsUE(c, code) || 3;
    }
  };

  /** « N UE dans au moins M domaines » : les dernières UE vont d'office aux domaines manquants. */
  const choisirParDomaines = (g: EvaluationGroupe, regle: { ues: number; domaines: number }) => {
    const domaines = g.sousGroupes ?? [];
    const couverts = new Set(domaines.filter(d => d.valides > 0));
    let places = Math.ceil((g.requis - g.valides) / (g.requis / regle.ues));
    while (places > 0) {
      const nouveauDomaine = places <= regle.domaines - couverts.size;
      const [choix] = domaines
        .filter(d => !nouveauDomaine || !couverts.has(d))
        .flatMap(d => (d.groupe.ues ?? []).map(code => ({ d, code })))
        .filter(({ code }) => !estValidee(c, code) && !resultat.includes(code))
        .sort((a, b) => score(a.code) - score(b.code));
      if (!choix) break;
      resultat.push(choix.code);
      couverts.add(choix.d);
      places--;
    }
  };

  const traiter = (g: EvaluationGroupe) => {
    if (g.complet) return;
    const groupe: GroupeProgramme = g.groupe;
    if (groupe.regle && g.sousGroupes) {
      choisirParDomaines(g, groupe.regle);
      return;
    }
    if (g.sousGroupes?.length) {
      // Choix composé : on complète les sous-groupes les plus avancés jusqu'aux ECTS requis.
      let reste = g.requis - g.valides;
      const avance = (x: EvaluationGroupe) => x.valides + x.enCours + (x.groupe.ues ?? []).filter(suivie).length * 0.5;
      for (const s of [...g.sousGroupes].filter(x => !x.complet).sort((a, b) => avance(b) - avance(a))) {
        if (reste <= 0) break;
        const manque = s.requis - s.valides;
        choisir(s.groupe.ues ?? [], manque);
        reste -= manque;
      }
      return;
    }
    if (groupe.type === 'obligatoire') resultat.push(...(groupe.ues ?? []).filter(x => !estValidee(c, x)));
    else choisir(groupe.ues ?? [], g.requis - g.valides);
  };

  for (const annee of ev.annees) for (const segment of annee.segments) for (const g of segment.groupes) traiter(g);
  return [...new Set(resultat)];
}

export interface ResultatPlanification {
  affectations: Record<string, string>;
  nonPlacees: string[];
  /** Unités d'activité (expérience professionnelle…) à valider en parallèle des cours. */
  horsSemestres: string[];
  fin: string | null;
}

/**
 * Répartit des UE sur les semestres à venir : chaque UE va au premier semestre où elle est ouverte,
 * où ses prérequis sont validés ou planifiés avant, et où le plafond d'ECTS n'est pas dépassé.
 * Les UE en cours restent sur leur semestre et comptent dans la charge.
 */
export function planifier(c: ContextePlan, codes: string[], depuis = semestreSuivant(courant(c))): ResultatPlanification {
  const fixes: Record<string, string> = {};
  for (const e of Object.values(c.progression)) {
    if (e.statut === 'in_progress') fixes[e.code] = semestrePlanifie(c, e)!;
  }
  const affectations: Record<string, string> = { ...fixes };
  const horsSemestres = codes.filter(x => !estValidee(c, x) && estUniteActivite(x));
  const aPlacer = codes.filter(x => !estValidee(c, x) && !fixes[x] && !estUniteActivite(x));
  const semestres = sequenceSemestres(depuis, HORIZON);
  const charge = chargeParSemestre(c, fixes);
  const nonPlacees: string[] = [];

  // Ordre topologique approximatif : les UE dont d'autres dépendent passent d'abord.
  const dependants = (code: string) => aPlacer.filter(x => prerequisCites(c, x).includes(code)).length;
  const restantes = [...aPlacer].sort((a, b) => dependants(b) - dependants(a));

  let progres = true;
  while (restantes.length > 0 && progres) {
    progres = false;
    for (const code of [...restantes]) {
      // Pour chaque groupe de prérequis non validé : après la plus tôt de ses UE placées ; si aucune
      // n'est placée mais qu'une reste à placer, on attend. Sinon (ni validée ni prévue) : simple alerte.
      let attendre = false;
      let apres = -Infinity;
      for (const g of prerequisManquants(c, code)) {
        const placees = g.filter(p => affectations[p]).map(p => ordreSemestre(affectations[p]));
        if (placees.length) apres = Math.max(apres, Math.min(...placees));
        else if (g.some(p => restantes.includes(p))) attendre = true;
      }
      if (attendre) continue;
      const ects = ectsUE(c, code) || 3;
      const annuelle = estAnnuelle(c.offres[code], c.prefs);
      const cible = semestres.find(s => {
        if (ordreSemestre(s) <= apres) return false;
        if (disponibilite(c.offres[code], s, c.prefs) === 'fermee') return false;
        const besoin = annuelle ? ects / 2 : ects;
        const libre = (x: string) => (charge.get(x) ?? 0) === 0 || (charge.get(x) ?? 0) + besoin <= plafond(c);
        return libre(s) && (!annuelle || libre(semestreSuivant(s)));
      });
      restantes.splice(restantes.indexOf(code), 1);
      progres = true;
      if (!cible) {
        nonPlacees.push(code);
        continue;
      }
      affectations[code] = cible;
      for (const [s, n] of chargeParSemestre(c, { [code]: cible })) charge.set(s, (charge.get(s) ?? 0) + n);
    }
  }
  nonPlacees.push(...restantes); // cycles de prérequis éventuels

  const planifies = Object.entries(affectations).filter(([code]) => !fixes[code]);
  for (const code of Object.keys(fixes)) delete affectations[code];
  const finUE = ([code, s]: [string, string]) => (estAnnuelle(c.offres[code], c.prefs) && s.endsWith('S1') ? semestreSuivant(s) : s);
  const fin = [...planifies, ...Object.entries(fixes)].map(finUE)
    .sort((a, b) => ordreSemestre(b) - ordreSemestre(a))[0] ?? null;
  return { affectations, nonPlacees, horsSemestres, fin };
}
