import type { Statut } from '../types';
import { etatNoeud, type EtatNoeud } from '../domain/arbre';
import { useApp } from '../contexte';
import Icone from './Icone';

export const LIBELLES_ETAT: Record<EtatNoeud, string> = {
  validee: 'Validée',
  en_cours: 'En cours',
  planifiee: 'À faire',
  ajournee: 'Ajournée',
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

/** Origine d'une UE hors catalogue actif : retirée du catalogue Cnam ou ajoutée par l'utilisateur. */
export const PuceOrigine: React.FC<{ code: string }> = ({ code }) => {
  const { ue } = useApp();
  const u = ue(code);
  if (u.perso) return <span className="puce puce--perso" title="UE ajoutée par vous">Perso</span>;
  if (u.retiree) return <span className="puce puce--retiree" title="Retirée du catalogue Cnam">Retirée</span>;
  return null;
};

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

/** Issues moins courantes, proposées dans la fiche UE. */
const OPTIONS_ETENDUES: [Statut, string][] = [...OPTIONS, ['failed', 'Ajournée'], ['exempted', 'Dispensée']];

export const LIBELLES_STATUT: Record<Statut, string> = {
  not_selected: 'Non suivie',
  ...(Object.fromEntries(OPTIONS_ETENDUES) as Record<Exclude<Statut, 'not_selected'>, string>),
};

/**
 * Sélecteur de statut ; un second clic sur le statut actif retire l'UE du suivi.
 * « etendu » ajoute Ajournée et Dispensée ; sinon ils n'apparaissent que si l'UE a déjà ce statut.
 */
export const SelecteurStatut: React.FC<{ code: string; etendu?: boolean }> = ({ code, etendu }) => {
  const { etat, majStatut } = useApp();
  const actuel = etat.progression[code]?.statut ?? 'not_selected';
  const options = etendu ? OPTIONS_ETENDUES : OPTIONS_ETENDUES.filter(([s]) => OPTIONS.some(([o]) => o === s) || s === actuel);
  return (
    <div className={`segmente${etendu ? ' segmente--etendu' : ''}`} role="group" aria-label={`Statut de ${code}`}>
      {options.map(([statut, libelle]) => (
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

/** Bouton compact pour ajouter une UE non suivie à « À faire ». */
export const BoutonAjouter: React.FC<{ code: string }> = ({ code }) => {
  const { majStatut } = useApp();
  return (
    <button type="button" className="bouton bouton--petit" onClick={() => majStatut(code, 'to_do')} aria-label={`Ajouter ${code} à faire`}>
      <Icone nom="plus" taille={14} /> Ajouter
    </button>
  );
};

/**
 * Ligne d'UE réutilisable : pastille d'état, intitulé, code, ECTS et une action.
 * « statut » : sélecteur à trois états (le statut n'est alors pas répété en puce) ;
 * « ajouter » : bouton compact tant que l'UE n'est pas suivie ; « aucune » : lecture seule.
 */
export const LigneUE: React.FC<{ code: string; extra?: React.ReactNode; action?: 'statut' | 'ajouter' | 'aucune' }> = ({ code, extra, action = 'statut' }) => {
  const { ue, ctx, etat, ouvrirFiche } = useApp();
  const u = ue(code);
  const etatUE = etatNoeud(ctx, code);
  const suivie = (etat.progression[code]?.statut ?? 'not_selected') !== 'not_selected';
  const afficherPuce = action !== 'statut' || etatUE === 'verrouillee';
  return (
    <div className={`ligne-ue${action === 'ajouter' ? ' ligne-ue--compacte' : ''}`}>
      <span className="pastille-statut" data-etat={etatUE} title={LIBELLES_ETAT[etatUE]} />
      <button type="button" className="ligne-ue__titre" onClick={() => ouvrirFiche(code)}>
        <span className="ligne-ue__nom" title={u.nom}>{u.nom}</span>
        <span className="ligne-ue__meta">
          <span className="code-ue">{code}</span>
          <PuceEcts ects={u.ects} />
          <PuceOrigine code={code} />
          {afficherPuce && <PuceEtat code={code} />}
          {extra}
        </span>
      </button>
      {action === 'statut' && <SelecteurStatut code={code} />}
      {action === 'ajouter' && !suivie && <BoutonAjouter code={code} />}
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
