import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Catalogue, Donnees } from './store';
import type { Etat, Statut, UE } from './types';
import { evaluerDiplome, type Contexte, type EvaluationDiplome } from './domain/arbre';
import { anneeEntree } from './domain/programme';
import { semestreDe } from './domain/semestres';
import { fusionnerUEsPerso } from './domain/uesPerso';
import { BADGES, badgesObtenus, calculerXP, niveauPourXP, serieSemaines, type ContexteBadges, type DetailXP, type Niveau } from './domain/gamification';

// --------------------------------------------------------------------------- routage

export const VUES = ['parcours', 'ues', 'planification', 'statistiques', 'profil', 'reglages', 'diplomes'] as const;
export type Vue = (typeof VUES)[number];

const lireHash = (): { vue: Vue; fiche: string | null } => {
  const [chemin, requete] = window.location.hash.replace(/^#\/?/, '').split('?');
  const vue = (VUES as readonly string[]).includes(chemin) ? (chemin as Vue) : 'parcours';
  const fiche = new URLSearchParams(requete).get('ue');
  return { vue, fiche };
};

export function useRoute() {
  const [route, setRoute] = useState(lireHash);
  useEffect(() => {
    const maj = () => setRoute(lireHash());
    window.addEventListener('hashchange', maj);
    return () => window.removeEventListener('hashchange', maj);
  }, []);
  return route;
}

export const lienVue = (vue: Vue) => `#/${vue}`;

/** La fiche s'ouvre par-dessus la vue courante. */
const ouvrirFiche = (code: string) => {
  window.location.hash = `${lienVue(lireHash().vue)}?ue=${encodeURIComponent(code)}`;
};
const fermerFiche = () => {
  window.location.hash = lienVue(lireHash().vue);
};

// --------------------------------------------------------------------------- contexte

interface Notification {
  id: number;
  icone: string;
  titre: string;
  texte: string;
}

interface ValeurApp {
  /** Catalogue Cnam enrichi des UE personnalisées. */
  catalogue: Catalogue;
  /** Catalogue Cnam seul (UE retirées comprises). */
  catalogueCnam: Catalogue;
  donnees: Donnees;
  etat: Etat;
  /** Progression + catalogue, pour les fonctions du domaine. */
  ctx: Contexte;
  /** Évaluation des diplômes visés (profil.diplomes). */
  evaluations: EvaluationDiplome[];
  ue: (code: string) => UE;
  ouvrirFiche: (code: string) => void;
  fermerFiche: () => void;
  majStatut: (code: string, statut: Statut) => void;
  /** Retient une alternative du programme ; null : choix automatique. */
  choisirParcours: (diplome: string, segment: string, index: number | null) => void;
  /** Faux en mode discret : XP, niveaux et badges masqués (ils restent calculés). */
  jeu: boolean;
  xp: DetailXP;
  niveau: Niveau;
  serie: { actuelle: number; record: number };
  ctxBadges: ContexteBadges;
  notifications: Notification[];
  fermerNotification: (id: number) => void;
}

const ContexteApp = createContext<ValeurApp | null>(null);

export function useApp(): ValeurApp {
  const v = useContext(ContexteApp);
  if (!v) throw new Error('useApp hors de FournisseurApp');
  return v;
}

export function FournisseurApp({ catalogue: catalogueCnam, donnees, etat, children }: {
  catalogue: Catalogue;
  donnees: Donnees;
  etat: Etat;
  children: React.ReactNode;
}) {
  const catalogue = useMemo<Catalogue>(
    () => ({ ...catalogueCnam, ues: fusionnerUEsPerso(catalogueCnam.ues, etat.profil.uesPerso) }),
    [catalogueCnam, etat.profil.uesPerso],
  );
  const ctx = useMemo<Contexte>(() => ({ progression: etat.progression, ues: catalogue.ues }), [etat.progression, catalogue.ues]);

  const evaluations = useMemo(
    () => (etat.profil.diplomes ?? [])
      .map(code => catalogue.diplomes[code])
      .filter(Boolean)
      .map(d => evaluerDiplome(ctx, d, etat.profil.parcours?.[d.code], anneeEntree(d.code, etat.profil.entrees))),
    [ctx, catalogue.diplomes, etat.profil.diplomes, etat.profil.parcours, etat.profil.entrees],
  );

  const ue = useCallback((code: string): UE =>
    catalogue.ues[code] ?? { code, nom: etat.progression[code]?.nom || code }, [catalogue.ues, etat.progression]);

  const majStatut = useCallback((code: string, statut: Statut) => {
    const entree = etat.progression[code];
    // Le semestre de validation est renseigné automatiquement s'il manque.
    const semestre = (statut === 'completed' || statut === 'failed') && !entree?.semestre ? { semestre: semestreDe(new Date()) } : {};
    // Une dispense n'a pas de note ; repasser une UE ajournée repart d'une page blanche côté note.
    const note = statut === 'exempted' || (entree?.statut === 'failed' && statut !== 'failed') ? { note: null } : {};
    donnees.majUE(ue(code), { statut, ...semestre, ...note });
  }, [etat.progression, donnees, ue]);

  const choisirParcours = useCallback((diplome: string, segment: string, index: number | null) => {
    const { [segment]: _, ...choix } = etat.profil.parcours?.[diplome] ?? {};
    if (index !== null) choix[segment] = index;
    donnees.majProfil({ parcours: { ...etat.profil.parcours, [diplome]: choix } });
  }, [etat.profil.parcours, donnees]);

  // ------------------------------------------------------------------ gamification
  const xp = useMemo(() => calculerXP(etat.progression, catalogue.ues, evaluations), [etat.progression, catalogue.ues, evaluations]);
  const niveau = useMemo(() => niveauPourXP(xp.total), [xp.total]);
  const serie = useMemo(() => serieSemaines(etat.evenements), [etat.evenements]);
  const jeu = etat.profil.gamification === 'complete';
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const compteur = useRef(0);

  const notifier = useCallback((n: Omit<Notification, 'id'>) => {
    if (!jeu) return;
    const id = ++compteur.current;
    setNotifications(l => [...l.slice(-2), { ...n, id }]);
    setTimeout(() => setNotifications(l => l.filter(x => x.id !== id)), 5000);
  }, [jeu]);
  const fermerNotification = useCallback((id: number) => setNotifications(l => l.filter(x => x.id !== id)), []);

  const ctxBadges = useMemo<ContexteBadges>(() => ({
    progression: etat.progression,
    ues: catalogue.ues,
    evenements: etat.evenements,
    evaluations,
    diplomesVises: etat.profil.diplomes ?? [],
  }), [etat.progression, etat.evenements, etat.profil.diplomes, catalogue.ues, evaluations]);

  // Enregistre les badges nouvellement mérités ; le serveur indique lesquels sont vraiment nouveaux.
  const enVol = useRef(new Set<string>());
  useEffect(() => {
    const nouveaux = badgesObtenus(ctxBadges).filter(id => !etat.badges[id] && !enVol.current.has(id));
    if (nouveaux.length === 0) return;
    nouveaux.forEach(id => enVol.current.add(id));
    donnees.enregistrerBadges(nouveaux).then(ids => {
      nouveaux.forEach(id => enVol.current.delete(id));
      const badges = BADGES.filter(b => ids.includes(b.id));
      // Plusieurs badges d'un coup : une seule notification plutôt qu'une pile qui masque l'écran.
      if (badges.length > 1) notifier({ icone: '🏅', titre: `${badges.length} badges débloqués`, texte: badges.map(b => b.nom).join(' · ') });
      else for (const b of badges) notifier({ icone: b.icone, titre: `Badge débloqué : ${b.nom}`, texte: b.description });
    });
  }, [ctxBadges, etat.badges, donnees, notifier]);

  const niveauPrecedent = useRef(niveau.niveau);
  useEffect(() => {
    if (niveau.niveau > niveauPrecedent.current) {
      notifier({ icone: '⬆️', titre: `Niveau ${niveau.niveau} atteint !`, texte: `Vous êtes désormais ${niveau.titre}.` });
    }
    niveauPrecedent.current = niveau.niveau;
  }, [niveau.niveau, niveau.titre, notifier]);

  const valeur = useMemo<ValeurApp>(
    () => ({
      catalogue, catalogueCnam, donnees, etat, ctx, evaluations, ue, ouvrirFiche, fermerFiche, majStatut, choisirParcours, jeu,
      xp, niveau, serie, ctxBadges, notifications, fermerNotification,
    }),
    [catalogue, catalogueCnam, donnees, etat, ctx, evaluations, ue, majStatut, choisirParcours, jeu, xp, niveau, serie, ctxBadges, notifications, fermerNotification],
  );
  return <ContexteApp.Provider value={valeur}>{children}</ContexteApp.Provider>;
}
