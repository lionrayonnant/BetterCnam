import type { EntreeProgression, Etat, Evenement } from './types';

const CLE_JETON = 'bettercnam_jeton';

export class ErreurApi extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const lireJeton = (): string | null => {
  try {
    return localStorage.getItem(CLE_JETON);
  } catch {
    return null;
  }
};

export const enregistrerJeton = (jeton: string): void => {
  try {
    localStorage.setItem(CLE_JETON, jeton);
  } catch {
    /* stockage indisponible : le jeton sera redemandé */
  }
};

async function appel<T>(chemin: string, init: RequestInit = {}): Promise<T> {
  const jeton = lireJeton();
  const headers = new Headers(init.headers);
  if (init.body) headers.set('Content-Type', 'application/json');
  if (jeton) headers.set('Authorization', `Bearer ${jeton}`);
  let reponse: Response;
  try {
    reponse = await fetch(`api${chemin}`, { ...init, headers });
  } catch {
    throw new ErreurApi(0, 'Serveur injoignable');
  }
  if (!reponse.ok) {
    const corps = await reponse.json().catch(() => ({}));
    throw new ErreurApi(reponse.status, corps.erreur ?? `Erreur ${reponse.status}`);
  }
  return (reponse.status === 204 ? undefined : await reponse.json()) as T;
}

const json = (methode: string, corps: unknown): RequestInit => ({ method: methode, body: JSON.stringify(corps) });

export type ChampsUE = Partial<Pick<EntreeProgression, 'nom' | 'statut' | 'commentaire' | 'semestre'>> & { note?: number | null };

export const api = {
  etat: () => appel<Etat>('/etat'),
  majUE: (code: string, champs: ChampsUE) => appel<EntreeProgression>(`/progression/${code}`, json('PUT', champs)),
  supprimerUE: (code: string) => appel<void>(`/progression/${code}`, { method: 'DELETE' }),
  evenements: () => appel<Evenement[]>('/evenements'),
  majProfil: (valeurs: Record<string, unknown>) => appel<Record<string, unknown>>('/profil', json('PUT', valeurs)),
  ajouterBadges: (ids: string[]) =>
    appel<{ nouveaux: string[]; badges: Record<string, string> }>('/badges', json('POST', { ids })),
  exporter: () => appel<unknown>('/export'),
  importer: (donnees: unknown) => appel<{ ues: number }>('/import', json('POST', donnees)),
  effacer: () => appel<void>('/donnees', { method: 'DELETE' }),
};
