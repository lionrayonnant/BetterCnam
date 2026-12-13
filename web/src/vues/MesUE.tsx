import { useDeferredValue, useMemo, useState } from 'react';
import { useApp } from '../contexte';
import { LigneUE } from '../components/communs';
import Icone from '../components/Icone';
import type { Statut } from '../types';

type FiltreStatut = 'suivies' | Statut | 'catalogue';

const FILTRES: [FiltreStatut, string][] = [
  ['suivies', 'Mes UE'],
  ['to_do', 'À faire'],
  ['in_progress', 'En cours'],
  ['completed', 'Validées'],
  ['catalogue', 'Tout le catalogue'],
];

const ORDRE: Record<Statut, number> = { in_progress: 0, to_do: 1, completed: 2, not_selected: 3 };
const PAGE = 50;

/** Normalise pour une recherche insensible à la casse et aux accents. */
const normaliser = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

const MesUE: React.FC = () => {
  const { catalogue, etat, evaluations } = useApp();
  const [recherche, setRecherche] = useState('');
  const [filtre, setFiltre] = useState<FiltreStatut>('suivies');
  const [departement, setDepartement] = useState('');
  const [dansDiplomes, setDansDiplomes] = useState(false);
  const [limite, setLimite] = useState(PAGE);
  const requete = useDeferredValue(normaliser(recherche.trim()));

  const departements = useMemo(
    () => [...new Set(Object.values(catalogue.ues).map(u => u.departement).filter((d): d is string => !!d))].sort(),
    [catalogue.ues],
  );
  const uesDiplomes = useMemo(() => new Set(evaluations.flatMap(ev => ev.ues)), [evaluations]);

  const codes = useMemo(() => {
    const statut = (c: string): Statut => etat.progression[c]?.statut ?? 'not_selected';
    // Une recherche porte sur tout le catalogue, sauf filtre de statut explicite.
    const tousLesCodes = new Set([...Object.keys(catalogue.ues), ...Object.keys(etat.progression)]);
    return [...tousLesCodes]
      .filter(c => {
        const s = statut(c);
        if (filtre === 'suivies') return requete ? true : s !== 'not_selected';
        if (filtre === 'catalogue') return true;
        return s === filtre;
      })
      .filter(c => !departement || catalogue.ues[c]?.departement === departement)
      .filter(c => !dansDiplomes || uesDiplomes.has(c))
      .filter(c => {
        if (!requete) return true;
        const u = catalogue.ues[c];
        const texte = normaliser(`${c} ${u?.nom ?? etat.progression[c]?.nom ?? ''} ${(u?.thematiques ?? []).join(' ')}`);
        return requete.split(/\s+/).every(mot => texte.includes(mot));
      })
      .sort((a, b) => ORDRE[statut(a)] - ORDRE[statut(b)] || a.localeCompare(b));
  }, [catalogue.ues, etat.progression, filtre, departement, dansDiplomes, uesDiplomes, requete]);

  const suivies = Object.values(etat.progression).filter(e => e.statut !== 'not_selected').length;

  return (
    <>
      <div className="entete-vue">
        <div>
          <h1>Unités d'enseignement</h1>
          <p>{suivies} UE suivies · {Object.keys(catalogue.ues).length} UE au catalogue</p>
        </div>
      </div>

      <div className="carte">
        <div className="filtres">
          <label className="recherche" style={{ position: 'relative' }}>
            <span className="visually-hidden">Rechercher</span>
            <span style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--texte-3)' }}>
              <Icone nom="recherche" taille={16} />
            </span>
            <input
              className="champ"
              style={{ paddingLeft: '2.2rem', width: '100%' }}
              type="search"
              value={recherche}
              placeholder="Code, intitulé ou thématique (ex. NFA031, java, réseau)"
              onChange={e => {
                setRecherche(e.target.value);
                setLimite(PAGE);
              }}
            />
          </label>
          {departements.length > 0 && (
            <select className="champ" value={departement} onChange={e => setDepartement(e.target.value)} aria-label="Département">
              <option value="">Tous les départements</option>
              {departements.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
          )}
        </div>
        <div className="filtres">
          <div className="puces-filtre" role="group" aria-label="Filtrer par statut">
            {FILTRES.map(([id, libelle]) => (
              <button key={id} type="button" aria-pressed={filtre === id} onClick={() => { setFiltre(id); setLimite(PAGE); }}>
                {libelle}
              </button>
            ))}
          </div>
          {evaluations.length > 0 && (
            <label className="discret" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
              <input type="checkbox" checked={dansDiplomes} onChange={e => setDansDiplomes(e.target.checked)} />
              Seulement mes diplômes
            </label>
          )}
        </div>

        {codes.length === 0 ? (
          <div className="vide">
            <span className="icone">🔍</span>
            {filtre === 'suivies' && !requete
              ? 'Vous ne suivez encore aucune UE. Recherchez-en une ci-dessus.'
              : 'Aucune UE ne correspond à vos critères.'}
          </div>
        ) : (
          <>
            <p className="discret" style={{ marginBottom: '0.25rem' }}>{codes.length} résultat{codes.length > 1 ? 's' : ''}</p>
            <div className="liste-ue">
              {codes.slice(0, limite).map(c => <LigneUE key={c} code={c} />)}
            </div>
            {codes.length > limite && (
              <div style={{ textAlign: 'center', marginTop: '1rem' }}>
                <button className="bouton" onClick={() => setLimite(l => l + PAGE)}>
                  Afficher plus ({codes.length - limite} restantes)
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
};

export default MesUE;
