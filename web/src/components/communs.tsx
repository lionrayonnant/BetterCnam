import type { Statut } from '../types';
import { etatNoeud, type EtatNoeud } from '../domain/arbre';
import { useApp } from '../contexte';

export const LIBELLES_ETAT: Record<EtatNoeud, string> = {
  validee: 'Validée',
  en_cours: 'En cours',
  planifiee: 'À faire',
  disponible: 'Disponible',
  verrouillee: 'Prérequis manquants',
};

export const BarreProgression: React.FC<{
  valides: number; enCours?: number; total: number; taille?: 'fine' | 'epaisse'; libelle?: string; surcharge?: boolean;
}> = ({ valides, enCours = 0, total, taille, libelle, surcharge }) => {
  const pct = (v: number) => `${total > 0 ? Math.min(100, (v / total) * 100) : 0}%`;
  return (
    <div
      className={`barre${taille ? ` barre--${taille}` : ''}`}
      role="progressbar"
      aria-label={libelle}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={valides}
      data-surcharge={surcharge || undefined}
    >
      <div className="barre__encours" style={{ width: pct(valides + enCours) }} />
      <div className="barre__valide" style={{ width: pct(valides) }} />
    </div>
  );
};

export const PuceEcts: React.FC<{ ects?: number | null }> = ({ ects }) =>
  ects ? <span className="puce puce--ects">{ects} ECTS</span> : null;

export const PuceEtat: React.FC<{ code: string }> = ({ code }) => {
  const { ctx } = useApp();
  const etat = etatNoeud(ctx, code);
  if (etat === 'disponible') return null;
  return <span className={`puce puce--${etat}`}>{LIBELLES_ETAT[etat]}</span>;
};

const OPTIONS: [Statut, string][] = [
  ['to_do', 'À faire'],
  ['in_progress', 'En cours'],
  ['completed', 'Validée'],
];

/** Sélecteur de statut ; un second clic sur le statut actif retire l'UE du suivi. */
export const SelecteurStatut: React.FC<{ code: string }> = ({ code }) => {
  const { etat, majStatut } = useApp();
  const actuel = etat.progression[code]?.statut ?? 'not_selected';
  return (
    <div className="segmente" role="group" aria-label={`Statut de ${code}`}>
      {OPTIONS.map(([statut, libelle]) => (
        <button
          key={statut}
          type="button"
          data-statut={statut}
          aria-pressed={actuel === statut}
          onClick={() => majStatut(code, actuel === statut ? 'not_selected' : statut)}
        >
          {libelle}
        </button>
      ))}
    </div>
  );
};

/** Ligne d'UE réutilisable : pastille d'état, code, intitulé, ECTS et sélecteur de statut. */
export const LigneUE: React.FC<{ code: string; extra?: React.ReactNode; sansStatut?: boolean }> = ({ code, extra, sansStatut }) => {
  const { ue, ctx, ouvrirFiche } = useApp();
  const u = ue(code);
  return (
    <div className="ligne-ue">
      <span className="pastille-statut" data-etat={etatNoeud(ctx, code)} />
      <button type="button" className="ligne-ue__titre" onClick={() => ouvrirFiche(code)}>
        <span className="ligne-ue__nom" title={u.nom}>{u.nom}</span>
        <span className="ligne-ue__meta">
          <span className="code-ue">{code}</span>
          <PuceEcts ects={u.ects} />
          <PuceEtat code={code} />
          {extra}
        </span>
      </button>
      {!sansStatut && <SelecteurStatut code={code} />}
    </div>
  );
};

export const formaterDate = (iso: string): string => {
  const d = new Date(iso);
  const jours = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  if (jours <= 0) return "aujourd'hui";
  if (jours === 1) return 'hier';
  if (jours < 7) return `il y a ${jours} jours`;
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
};
