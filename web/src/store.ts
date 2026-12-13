import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ChampsUE, ErreurApi } from './api';
import type { ChangementCatalogue } from './domain/changements';
import type { DetailsUE, Diplome, EntreeProgression, Etat, Evenement, Offre, Profil, UE } from './types';

// --------------------------------------------------------------------------- catalogue

export interface Catalogue {
  ues: Record<string, UE>;
  diplomes: Record<string, Diplome>;
  genereLe?: string;
}

const lireJson = async <T,>(chemin: string): Promise<T | null> => {
  const r = await fetch(chemin);
  if (!r.ok || !r.headers.get('content-type')?.includes('json')) return null;
  return (await r.json()) as T;
};

/** Accepte le format enrichi ({ues: {...}}) et l'ancien format (code → intitulé). */
export const normaliserUEs = (brut: unknown): Record<string, UE> => {
  if (!brut || typeof brut !== 'object') return {};
  const b = brut as { ues?: Record<string, UE> };
  if (b.ues && typeof b.ues === 'object') return b.ues;
  return Object.fromEntries(
    Object.entries(brut as Record<string, unknown>)
      .filter(([, v]) => typeof v === 'string')
      .map(([code, nom]) => [code, { code, nom: nom as string }]),
  );
};

export function useCatalogue() {
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([lireJson<unknown>('data/ues.json'), lireJson<{ generatedAt?: string; diplomes: Record<string, Diplome> }>('data/diplomes.json')])
      .then(([ues, diplomes]) => {
        if (!ues) throw new Error('Catalogue des UE introuvable');
        setCatalogue({
          ues: normaliserUEs(ues),
          diplomes: diplomes?.diplomes ?? {},
          genereLe: (ues as { generatedAt?: string }).generatedAt,
        });
      })
      .catch(e => setErreur(e instanceof Error ? e.message : String(e)));
  }, []);

  return { catalogue, erreur };
}

let detailsCache: Promise<Record<string, DetailsUE>> | null = null;

/** Textes détaillés des UE (prérequis, objectifs, compétences), chargés au premier besoin. */
export const chargerDetails = (): Promise<Record<string, DetailsUE>> => {
  detailsCache ??= lireJson<{ ues: Record<string, DetailsUE> }>('data/ues-details.json').then(d => d?.ues ?? {});
  return detailsCache;
};

let offresCache: Promise<Record<string, Offre[]>> | null = null;

/** Ouvertures des UE par centre et semestre, pour le planificateur. */
export const chargerOffres = (): Promise<Record<string, Offre[]>> => {
  offresCache ??= lireJson<{ offres: Record<string, Offre[]> }>('data/offres.json').then(d => d?.offres ?? {});
  return offresCache;
};

let changementsCache: Promise<ChangementCatalogue[]> | null = null;

/** Historique des changements du catalogue (absent avant la première mise à jour). */
export const chargerChangements = (): Promise<ChangementCatalogue[]> => {
  changementsCache ??= lireJson<{ historique?: ChangementCatalogue[] }>('data/changements.json')
    .then(d => d?.historique ?? [])
    .catch(() => []);
  return changementsCache;
};

// --------------------------------------------------------------------------- données utilisateur

const ANCIENNE_CLE = 'cnam_progression';

/** Progression de l'ancienne version (localStorage) pas encore migrée vers le serveur. */
export const lireAnciennesDonnees = (): Record<string, EntreeProgression> | null => {
  try {
    const brut = localStorage.getItem(ANCIENNE_CLE);
    const donnees = brut ? (JSON.parse(brut) as Record<string, EntreeProgression>) : null;
    return donnees && Object.values(donnees).some(e => e.statut !== 'not_selected') ? donnees : null;
  } catch {
    return null;
  }
};

export const archiverAnciennesDonnees = (): void => {
  try {
    const brut = localStorage.getItem(ANCIENNE_CLE);
    if (brut) localStorage.setItem(`${ANCIENNE_CLE}_migre`, brut);
    localStorage.removeItem(ANCIENNE_CLE);
  } catch {
    /* rien à faire */
  }
};

const DELAI_TEXTE = 600;

export function useDonnees() {
  const [etat, setEtat] = useState<Etat | null>(null);
  const [erreur, setErreur] = useState<ErreurApi | null>(null);
  const [enregistrement, setEnregistrement] = useState(0);
  const minuteurs = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const enAttente = useRef(new Map<string, ChampsUE>());

  const charger = useCallback(async () => {
    try {
      setEtat(await api.etat());
      setErreur(null);
    } catch (e) {
      setErreur(e instanceof ErreurApi ? e : new ErreurApi(0, String(e)));
    }
  }, []);

  useEffect(() => {
    charger();
  }, [charger]);

  const signalerErreur = useCallback((e: unknown) => {
    setErreur(e instanceof ErreurApi ? e : new ErreurApi(0, String(e)));
    charger(); // resynchronise l'état local avec le serveur
  }, [charger]);

  const envoyer = useCallback(async (code: string) => {
    const champs = enAttente.current.get(code);
    enAttente.current.delete(code);
    minuteurs.current.delete(code);
    if (!champs) return;
    setEnregistrement(n => n + 1);
    try {
      const entree = await api.majUE(code, champs);
      setEtat(e => (e ? { ...e, progression: { ...e.progression, [code]: { ...e.progression[code], majLe: entree.majLe } } } : e));
    } catch (e) {
      signalerErreur(e);
    } finally {
      setEnregistrement(n => n - 1);
    }
  }, [signalerErreur]);

  /**
   * Met à jour une UE de façon optimiste. Les champs texte sont envoyés après une courte pause
   * de saisie ; les changements de statut et de note partent immédiatement.
   */
  const majUE = useCallback((ue: Pick<UE, 'code' | 'nom'>, champs: ChampsUE) => {
    const { code } = ue;
    setEtat(e => {
      if (!e) return e;
      const avant = e.progression[code];
      const apres: EntreeProgression = avant ? { ...avant, nom: avant.nom || ue.nom } : { code, nom: ue.nom, statut: 'not_selected' };
      for (const [cle, valeur] of Object.entries(champs)) {
        if (valeur === null || valeur === undefined || valeur === '') delete (apres as unknown as Record<string, unknown>)[cle];
        else (apres as unknown as Record<string, unknown>)[cle] = valeur;
      }
      const evenements: Evenement[] = [...e.evenements];
      const maintenant = new Date().toISOString();
      if (champs.statut && champs.statut !== (avant?.statut ?? 'not_selected')) {
        evenements.push({ id: -Date.now(), type: 'statut', code, donnees: { de: avant?.statut ?? 'not_selected', vers: champs.statut }, creeLe: maintenant });
      }
      if (typeof champs.note === 'number' && champs.note !== avant?.note) {
        evenements.push({ id: -Date.now() - 1, type: 'note', code, donnees: { note: champs.note }, creeLe: maintenant });
      }
      return { ...e, progression: { ...e.progression, [code]: apres }, evenements };
    });

    const cumul = { ...enAttente.current.get(code), ...champs };
    if (!avantNom(cumul)) cumul.nom = ue.nom;
    enAttente.current.set(code, cumul);
    clearTimeout(minuteurs.current.get(code));
    const texteSeul = Object.keys(champs).every(c => c === 'commentaire' || c === 'semestre');
    if (texteSeul) minuteurs.current.set(code, setTimeout(() => envoyer(code), DELAI_TEXTE));
    else envoyer(code);
  }, [envoyer]);

  const majProfil = useCallback(async (valeurs: Partial<Profil>) => {
    setEtat(e => (e ? { ...e, profil: { ...e.profil, ...valeurs } } : e));
    try {
      const profil = await api.majProfil(valeurs);
      setEtat(e => (e ? { ...e, profil } : e));
    } catch (e) {
      signalerErreur(e);
    }
  }, [signalerErreur]);

  const enregistrerBadges = useCallback(async (ids: string[]): Promise<string[]> => {
    if (ids.length === 0) return [];
    try {
      const { nouveaux, badges } = await api.ajouterBadges(ids);
      setEtat(e => (e ? { ...e, badges } : e));
      return nouveaux;
    } catch (e) {
      signalerErreur(e);
      return [];
    }
  }, [signalerErreur]);

  const importer = useCallback(async (donnees: unknown) => {
    const r = await api.importer(donnees);
    await charger();
    return r;
  }, [charger]);

  const effacer = useCallback(async () => {
    await api.effacer();
    await charger();
  }, [charger]);

  // Envoie les saisies en attente si l'onglet est fermé.
  useEffect(() => {
    const vider = () => {
      for (const code of [...enAttente.current.keys()]) envoyer(code);
    };
    window.addEventListener('pagehide', vider);
    return () => window.removeEventListener('pagehide', vider);
  }, [envoyer]);

  return { etat, erreur, enregistrement: enregistrement > 0, charger, majUE, majProfil, enregistrerBadges, importer, effacer };
}

const avantNom = (c: ChampsUE) => typeof c.nom === 'string' && c.nom.length > 0;

export type Donnees = ReturnType<typeof useDonnees>;
