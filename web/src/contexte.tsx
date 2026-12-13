import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Catalogue, Donnees } from './store';
import type { Etat, Statut, UE } from './types';
import { evaluerDiplome, type Contexte, type EvaluationDiplome } from './domain/arbre';
import { semestreDe } from './domain/semestres';

// --------------------------------------------------------------------------- routage

export const VUES = ['tableau', 'ues', 'arbre', 'planification', 'statistiques', 'reglages'] as const;
export type Vue = (typeof VUES)[number];

const lireHash = (): { vue: Vue; fiche: string | null } => {
  const [chemin, requete] = window.location.hash.replace(/^#\/?/, '').split('?');
  const vue = (VUES as readonly string[]).includes(chemin) ? (chemin as Vue) : 'tableau';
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

// --------------------------------------------------------------------------- contexte

export interface ValeurApp {
  catalogue: Catalogue;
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
}

const ContexteApp = createContext<ValeurApp | null>(null);

export function useApp(): ValeurApp {
  const v = useContext(ContexteApp);
  if (!v) throw new Error('useApp hors de FournisseurApp');
  return v;
}

export function FournisseurApp({ catalogue, donnees, etat, children }: {
  catalogue: Catalogue;
  donnees: Donnees;
  etat: Etat;
  children: React.ReactNode;
}) {
  const ctx = useMemo<Contexte>(() => ({ progression: etat.progression, ues: catalogue.ues }), [etat.progression, catalogue.ues]);

  const evaluations = useMemo(
    () => (etat.profil.diplomes ?? [])
      .map(code => catalogue.diplomes[code])
      .filter(Boolean)
      .map(d => evaluerDiplome(ctx, d, etat.profil.parcours?.[d.code])),
    [ctx, catalogue.diplomes, etat.profil.diplomes, etat.profil.parcours],
  );

  const ue = useCallback((code: string): UE =>
    catalogue.ues[code] ?? { code, nom: etat.progression[code]?.nom || code }, [catalogue.ues, etat.progression]);

  const ouvrirFiche = useCallback((code: string) => {
    const { vue } = lireHash();
    window.location.hash = `/${vue}?ue=${encodeURIComponent(code)}`;
  }, []);

  const fermerFiche = useCallback(() => {
    const { vue } = lireHash();
    window.location.hash = `/${vue}`;
  }, []);

  const { majUE } = donnees;
  const majStatut = useCallback((code: string, statut: Statut) => {
    const entree = etat.progression[code];
    // Le semestre de validation est renseigné automatiquement s'il manque.
    const semestre = statut === 'completed' && !entree?.semestre ? { semestre: semestreDe(new Date()) } : {};
    majUE(ue(code), { statut, ...semestre });
  }, [etat.progression, majUE, ue]);

  const valeur = useMemo<ValeurApp>(
    () => ({ catalogue, donnees, etat, ctx, evaluations, ue, ouvrirFiche, fermerFiche, majStatut }),
    [catalogue, donnees, etat, ctx, evaluations, ue, ouvrirFiche, fermerFiche, majStatut],
  );
  return <ContexteApp.Provider value={valeur}>{children}</ContexteApp.Provider>;
}
