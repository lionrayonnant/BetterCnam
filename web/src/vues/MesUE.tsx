import { useDeferredValue, useMemo, useState } from 'react';
import { useApp } from '../contexte';
import { LigneUE } from '../components/communs';
import Icone from '../components/Icone';
import FormulaireUEPerso from '../components/FormulaireUEPerso';
import type { Statut } from '../types';

type Portee = 'suivi' | 'catalogue';
type FiltreStatut = 'tous' | Exclude<Statut, 'not_selected'>;

const FILTRES: [FiltreStatut, string][] = [
  ['tous', 'Toutes'],
  ['in_progress', 'En cours'],
  ['to_do', 'À faire'],
  ['completed', 'Validées'],
  ['failed', 'Ajournées'],
  ['exempted', 'Dispensées'],
];

const ORDRE: Record<Statut, number> = { in_progress: 0, to_do: 1, failed: 2, completed: 3, exempted: 4, not_selected: 5 };
const PAGE = 50;

/** Normalise pour une recherche insensible à la casse et aux accents. */
const normaliser = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

const MesUE: React.FC = () => {
  const { catalogue, etat, evaluations } = useApp();
  const [recherche, setRecherche] = useState('');
  const [portee, setPortee] = useState<Portee>('suivi');
  const [filtre, setFiltre] = useState<FiltreStatut>('tous');
  const [departement, setDepartement] = useState('');
  const [dansDiplomes, setDansDiplomes] = useState(false);
  const [limite, setLimite] = useState(PAGE);
  const [creation, setCreation] = useState<string | null>(null);
  const requete = useDeferredValue(normaliser(recherche.trim()));

  const departements = useMemo(
    () => [...new Set(Object.values(catalogue.ues).map(u => u.departement).filter((d): d is string => !!d))].sort(),
    [catalogue.ues],
  );
  const uesDiplomes = useMemo(() => new Set(evaluations.flatMap(ev => ev.ues)), [evaluations]);

  const statut = useMemo(() => (c: string): Statut => etat.progression[c]?.statut ?? 'not_selected', [etat.progression]);

  // Codes du périmètre choisi, filtrés par département, diplôme et recherche (sans le filtre de statut).
  const candidats = useMemo(() => {
    const tousLesCodes = portee === 'catalogue'
      ? new Set([...Object.keys(catalogue.ues), ...Object.keys(etat.progression)])
      : Object.keys(etat.progression).filter(c => statut(c) !== 'not_selected');
    return [...tousLesCodes]
      .filter(c => !departement || catalogue.ues[c]?.departement === departement)
      .filter(c => !dansDiplomes || uesDiplomes.has(c))
      .filter(c => {
        if (!requete) return true;
        const u = catalogue.ues[c];
        const texte = normaliser(`${c} ${u?.nom ?? etat.progression[c]?.nom ?? ''} ${(u?.thematiques ?? []).join(' ')}`);
        return requete.split(/\s+/).every(mot => texte.includes(mot));
      });
  }, [catalogue.ues, etat.progression, statut, portee, departement, dansDiplomes, uesDiplomes, requete]);

  const comptes = useMemo(() => {
    const r: Record<FiltreStatut, number> = { tous: candidats.length, to_do: 0, in_progress: 0, completed: 0, failed: 0, exempted: 0 };
    for (const c of candidats) {
      const s = statut(c);
      if (s !== 'not_selected') r[s]++;
    }
    return r;
  }, [candidats, statut]);

  const codes = useMemo(
    () => candidats
      .filter(c => filtre === 'tous' || statut(c) === filtre)
      .sort((a, b) => ORDRE[statut(a)] - ORDRE[statut(b)] || a.localeCompare(b)),
    [candidats, filtre, statut],
  );

  const changerPortee = (p: Portee) => {
    setPortee(p);
    setFiltre('tous');
    setLimite(PAGE);
  };

  const suivies = Object.values(etat.progression).filter(e => e.statut !== 'not_selected').length;
  const auCatalogue = useMemo(() => Object.values(catalogue.ues).filter(u => !u.retiree && !u.perso).length, [catalogue.ues]);
  const nbPerso = Object.keys(etat.profil.uesPerso ?? {}).length;

  return (
    <>
      <div className="entete-vue">
        <div>
          <h1>Unités d'enseignement</h1>
          <p>{suivies} UE suivies · {auCatalogue} au catalogue{nbPerso > 0 && ` · ${nbPerso} personnelle${nbPerso > 1 ? 's' : ''}`}</p>
        </div>
        <div className="entete-vue__actions">
          <button type="button" className="bouton" onClick={() => setCreation(c => (c === null ? '' : null))} aria-expanded={creation !== null}>
            <Icone nom="plus" taille={16} /> UE personnelle
          </button>
          <div className="segmente" role="group" aria-label="Périmètre">
            <button type="button" aria-pressed={portee === 'suivi'} onClick={() => changerPortee('suivi')}>Mon suivi</button>
            <button type="button" aria-pressed={portee === 'catalogue'} onClick={() => changerPortee('catalogue')}>Tout le catalogue</button>
          </div>
        </div>
      </div>

      {creation !== null && (
        <section className="carte" style={{ marginBottom: '1rem' }}>
          <div className="carte__titre">Ajouter une UE personnelle</div>
          <p className="discret" style={{ marginBottom: '0.75rem' }}>
            Pour une UE absente du catalogue : ancienne UE, UE d'un autre établissement, projet ou stage. Les UE retirées
            du catalogue Cnam (ex. SEC105) sont déjà disponibles dans « Tout le catalogue ».
          </p>
          <FormulaireUEPerso key={creation} codeSuggere={creation} onFermer={() => setCreation(null)} />
        </section>
      )}

      <div className="carte">
        <div className="filtres">
          <label className="champ-recherche">
            <span className="visually-hidden">Rechercher</span>
            <Icone nom="recherche" taille={16} />
            <input
              className="champ"
              type="search"
              value={recherche}
              placeholder={portee === 'suivi' ? 'Rechercher dans mes UE' : 'Code, intitulé ou thématique (ex. NFA031, java, réseau)'}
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
            {FILTRES.filter(([id]) => id === filtre || !(id === 'failed' || id === 'exempted') || comptes[id] > 0).map(([id, libelle]) => (
              <button key={id} type="button" aria-pressed={filtre === id} onClick={() => { setFiltre(id); setLimite(PAGE); }}>
                {libelle} <span className="compte">{comptes[id]}</span>
              </button>
            ))}
          </div>
          {evaluations.length > 0 && (
            <label className="case">
              <input type="checkbox" checked={dansDiplomes} onChange={e => setDansDiplomes(e.target.checked)} />
              Seulement mes diplômes
            </label>
          )}
        </div>

        {codes.length === 0 ? (
          <div className="vide">
            <span className="icone">🔍</span>
            {portee === 'suivi' && suivies === 0
              ? 'Vous ne suivez encore aucune UE.'
              : 'Aucune UE ne correspond à vos critères.'}
            {portee === 'suivi' && (
              <div>
                <button className="bouton bouton--principal" onClick={() => changerPortee('catalogue')}>
                  <Icone nom="recherche" taille={16} /> {recherche.trim() ? `Chercher « ${recherche.trim()} » dans le catalogue` : 'Parcourir le catalogue'}
                </button>
              </div>
            )}
            {portee === 'catalogue' && recherche.trim() && (
              <div>
                <button className="bouton" onClick={() => setCreation(/^[a-z]{2,5}\s?\d{2,4}[a-z]?$/i.test(recherche.trim()) ? recherche.trim() : '')}>
                  <Icone nom="plus" taille={16} /> L'ajouter comme UE personnelle
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="resultats">
              <p className="discret">{codes.length} résultat{codes.length > 1 ? 's' : ''}</p>
            </div>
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
