import type { AlternativeProgramme, GroupeProgramme } from '../types';

/**
 * Remise en forme des programmes du catalogue : certaines règles du Cnam sont écrites sur plusieurs
 * blocs successifs, que la page (et donc le catalogue) présente à plat ou imbrique à tort.
 */

const REGLE_DOMAINES = /(\d+)\s+UE\s+dans\s+au\s+moins\s+(\d+)\s+domaines(?:.*?parmi\s+les\s+(\d+))?/i;
const TITRE_DOMAINE = /^UE\s+du\s+(?:bloc|domaine)\s/i;

const sansContenu = (g: GroupeProgramme) => !g.ues?.length && !g.sousGroupes?.length;

/**
 * « Trois UE à choisir parmi » dont la liste est un sous-groupe anonyme : la liste revient au groupe.
 * Les autres sous-groupes, qui ont leurs propres ECTS (« 6 crédits à choisir parmi »), sont des choix
 * indépendants : ils deviennent des groupes à part entière.
 */
function aplatir(g: GroupeProgramme): GroupeProgramme[] {
  const anonymes = (g.sousGroupes ?? []).filter(s => !s.libelle && s.ects === undefined && !s.sousGroupes?.length);
  if (g.type !== 'choix' || anonymes.length === 0) return [g];
  const { sousGroupes = [], ...reste } = g;
  return [
    { ...reste, ues: [...new Set([...(g.ues ?? []), ...anonymes.flatMap(s => s.ues ?? [])])] },
    ...sousGroupes.filter(s => !anonymes.includes(s)),
  ];
}

export function normaliserGroupes(groupes: GroupeProgramme[]): GroupeProgramme[] {
  const plats = groupes.flatMap(aplatir);
  const resultat: GroupeProgramme[] = [];
  for (let i = 0; i < plats.length; i++) {
    const g = plats[i];
    const regle = g.type === 'choix' && g.ects && sansContenu(g) ? REGLE_DOMAINES.exec(g.libelle) : null;
    if (!regle) {
      resultat.push(g);
      continue;
    }
    // « 4 UE dans au moins 3 domaines » : les blocs qui suivent sont les domaines de ce choix.
    const maximum = regle[3] ? Number(regle[3]) : Infinity;
    const domaines: GroupeProgramme[] = [];
    while (domaines.length < maximum && plats[i + 1]?.type === 'choix' && TITRE_DOMAINE.test(plats[i + 1].libelle)) {
      domaines.push(plats[++i]);
    }
    resultat.push(domaines.length ? { ...g, sousGroupes: domaines, regle: { ues: Number(regle[1]), domaines: Number(regle[2]) } } : g);
  }
  return resultat;
}

/**
 * Découpage sur mesure d'un parcours : le catalogue n'y donne que des listes « UE obligatoires » anonymes.
 * Une UE absente d'ici (programme modifié) reste affichée dans un bloc « UE obligatoires ».
 */
const DOMAINES = 'domaines';
const SECTIONS: Record<string, { titre: string; ues: string[] }[]> = {
  // Licence informatique générale (L3)
  LG02501A: [
    { titre: 'Tronc commun', ues: ['UTC501', 'UTC502', 'UTC503', 'UTC504', 'UTC505', 'TED001'] },
    { titre: DOMAINES, ues: [] },
    { titre: 'Management et anglais', ues: ['GDN100', 'ANG320'] },
    { titre: 'Expérience professionnelle', ues: ['UAAL0S', 'UAAL0T'] },
  ],
  // Ingénieur informatique, parcours Cybersécurité
  CYC9106A: [
    { titre: 'Tronc commun', ues: ['UTC501', 'UTC502', 'UTC503', 'UTC504', 'UTC505', 'TED001'] },
    { titre: DOMAINES, ues: [] },
    { titre: 'Cœur cybersécurité', ues: ['RSX112', 'CYB103', 'CYB108', 'CYB201', 'CYB202', 'SMB215'] },
    { titre: 'Anglais : une UE au choix', ues: ['ANG100', 'ANG330'] },
    { titre: 'Ouverture : 6 crédits au choix', ues: ['NTA101', 'CFA109', 'DSY101', 'DRS101'] },
    {
      titre: 'Métier d\'ingénieur et expérience',
      ues: ['UAAD91', 'ENG210', 'ENG251', 'ENG261', 'ENG270', 'MSE212', 'UA2B30', 'UAEP05', 'UAEP06', 'UAEP07', 'UAM91C'],
    },
  ],
};

/** Regroupe et ordonne les groupes d'un segment selon les sections du parcours, s'il en a. */
export function decouper(groupes: GroupeProgramme[], codeDiplome: string): GroupeProgramme[] {
  const sections = SECTIONS[codeDiplome];
  if (!sections) return groupes;
  const resultat: GroupeProgramme[] = [];
  const places = new Set<GroupeProgramme>();
  const connues = new Set(sections.flatMap(s => s.ues));
  const obligatoires = groupes.filter(g => g.type === 'obligatoire').flatMap(g => g.ues ?? []);
  for (const s of sections) {
    const ues = s.ues.filter(c => obligatoires.includes(c));
    if (ues.length) resultat.push({ type: 'obligatoire', libelle: s.titre, ues });
    for (const g of groupes) {
      if (g.type !== 'choix' || places.has(g)) continue;
      if (s.titre === DOMAINES ? g.sousGroupes : g.ues?.some(c => s.ues.includes(c))) {
        places.add(g);
        resultat.push(g.sousGroupes ? g : { ...g, libelle: s.titre });
      }
    }
  }
  const autres = obligatoires.filter(c => !connues.has(c));
  if (autres.length) resultat.push({ type: 'obligatoire', libelle: '', ues: autres });
  return [...resultat, ...groupes.filter(g => g.type === 'choix' && !places.has(g))];
}

/** Années d'entrée par défaut : licence informatique suivie depuis la L3, après un bac+2. */
const ENTREES: Record<string, number> = { LG02501A: 2 };

export const anneeEntree = (codeDiplome: string, entrees: Record<string, number> = {}): number =>
  entrees[codeDiplome] ?? ENTREES[codeDiplome] ?? 0;

const cache = new WeakMap<AlternativeProgramme, GroupeProgramme[]>();

/** Groupes d'une alternative, remis en forme (mémorisés : le comparateur évalue tout le catalogue). */
export function groupesAlternative(a: AlternativeProgramme, codeDiplome = ''): GroupeProgramme[] {
  let g = cache.get(a);
  if (!g) cache.set(a, (g = decouper(normaliserGroupes(a.groupes), codeDiplome)));
  return g;
}

/** « 1ere annee » → « 1re année » (le catalogue n'a pas d'accents ici). */
export const titreAnnee = (nom: string): string =>
  nom.replace(/^1ere\b/i, '1re').replace(/^(\d)eme\b/i, '$1e').replace(/\bannee\b/i, 'année');

/** Titre court d'un groupe : « UE du bloc génie logiciel à choisir parmi » → « Génie logiciel ». */
export function titreGroupe(g: GroupeProgramme): string {
  if (g.regle) return `${g.regle.ues} UE dans au moins ${g.regle.domaines} domaines de compétences`;
  const court = g.libelle
    .replace(/\s*(?:à choisir|au choix)\s*parmi.*$/i, '')
    .replace(/^(?:\d+\s+)?UE\s+du\s+(?:bloc|domaine)\s+/i, '')
    .replace(/[\s:]+$/, '')
    .trim();
  if (!court) return g.type === 'obligatoire' ? 'UE obligatoires' : 'Au choix';
  const titre = court[0].toUpperCase() + court.slice(1);
  return /^(?:\d+|une?|deux|trois|quatre|cinq|six)\s+(?:UE|UA|crédits)$/i.test(titre) ? `${titre} au choix` : titre;
}
