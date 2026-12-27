import { useState } from 'react';
import type { Statut } from '../types';
import { etatNoeud, type EtatNoeud } from '../domain/arbre';
import { useApp } from '../contexte';
import Icone from './Icone';

const LIBELLES_ETAT: Record<EtatNoeud, string> = {
  validee: 'Validée',
  en_cours: 'En cours',
  planifiee: 'À faire',
  ajournee: 'Ajournée',
  disponible: 'Disponible',
  verrouillee: 'Prérequis manquants',
};

/** Titre d'une vue ; `children` se place à droite. */
export const EnTete: React.FC<{ titre: string; sousTitre?: React.ReactNode; children?: React.ReactNode }> = ({ titre, sousTitre, children }) => (
  <div className="entete-vue">
    <div>
      <h1>{titre}</h1>
      {sousTitre && <p>{sousTitre}</p>}
    </div>
    {children}
  </div>
);

export const ChampRecherche: React.FC<{
  libelle: string; valeur: string; placeholder: string; onChange: (valeur: string) => void;
}> = ({ libelle, valeur, placeholder, onChange }) => (
  <label className="champ-recherche">
    <span className="visually-hidden">{libelle}</span>
    <Icone nom="recherche" taille={16} />
    <input className="champ" type="search" value={valeur} placeholder={placeholder} onChange={e => onChange(e.target.value)} />
  </label>
);

export const BarreProgression: React.FC<{
  valides: number; enCours?: number; total: number; libelle?: string;
}> = ({ valides, enCours = 0, total, libelle }) => {
  const pct = (v: number) => `${total > 0 ? Math.min(100, (v / total) * 100) : 0}%`;
  return (
    <div
      className="barre"
      role="progressbar"
      aria-label={libelle}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={valides}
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

const OPTIONS: [Statut, string][] = [
  ['to_do', 'À faire'],
  ['in_progress', 'En cours'],
  ['completed', 'Validée'],
  ['failed', 'Ajournée'],
  ['exempted', 'Dispensée'],
];

/** Sélecteur de statut ; un second clic sur le statut actif retire l'UE du suivi. */
export const SelecteurStatut: React.FC<{ code: string }> = ({ code }) => {
  const { etat, majStatut } = useApp();
  const actuel = etat.progression[code]?.statut ?? 'not_selected';
  return (
    <div className="segmente segmente--etendu" role="group" aria-label={`Statut de ${code}`}>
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

/** Ligne d'UE : pastille d'état, intitulé, code, puis note ou ECTS. Un clic ouvre la fiche, où l'on change le statut. */
export const LigneUE: React.FC<{ code: string; detail?: React.ReactNode; superflue?: boolean }> = ({ code, detail, superflue }) => {
  const { ue, ctx, etat, ouvrirFiche } = useApp();
  const u = ue(code);
  const e = etatNoeud(ctx, code);
  const note = etat.progression[code]?.note;
  return (
    <button type="button" className="ligne-ue" data-superflue={superflue || undefined} onClick={() => ouvrirFiche(code)}>
      <span className="pastille-statut" data-etat={e} title={LIBELLES_ETAT[e]}>{e === 'validee' && <Icone nom="check" taille={11} />}</span>
      <span className="ligne-ue__texte">
        <span className="ligne-ue__nom">{u.nom}</span>
        <span className="ligne-ue__meta">
          <span className="code-ue">{code}</span>
          <PuceOrigine code={code} />
          {detail && <span>{detail}</span>}
        </span>
        <span className="visually-hidden">{LIBELLES_ETAT[e]}</span>
      </span>
      <span className="ligne-ue__droite">{typeof note === 'number' ? <strong>{note}/20</strong> : u.ects ? `${u.ects} ECTS` : ''}</span>
    </button>
  );
};

/** Section repliable : un titre, un état à droite, un contenu. */
export const Repli: React.FC<{
  titre: string; etat?: React.ReactNode; ouvert?: boolean; niveau: 2 | 3; children: React.ReactNode;
}> = ({ titre, etat, ouvert = true, niveau, children }) => {
  const [deplie, setDeplie] = useState(ouvert);
  const Titre = niveau === 2 ? 'h2' : 'h3';
  return (
    <section className={`repli repli--${niveau}`}>
      <Titre>
        <button type="button" aria-expanded={deplie} onClick={() => setDeplie(!deplie)}>
          <span className="repli__chevron" aria-hidden="true" />
          <span className="repli__titre">{titre}</span>
          <span className="repli__etat">{etat}</span>
        </button>
      </Titre>
      {deplie && <div className="repli__corps">{children}</div>}
    </section>
  );
};
