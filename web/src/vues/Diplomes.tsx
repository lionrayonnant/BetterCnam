import { useDeferredValue, useMemo, useState } from 'react';
import { lienVue, useApp } from '../contexte';
import { comparerDiplomes } from '../domain/comparateur';
import { estStatutValide } from '../types';
import { BarreProgression } from '../components/communs';
import Icone from '../components/Icone';

const PAGE = 20;
const normaliser = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** Comparateur : ce que valent les UE déjà validées dans chaque diplôme du catalogue. */
const Diplomes: React.FC = () => {
  const { catalogue, etat, ctx, donnees, ouvrirFiche } = useApp();
  const [recherche, setRecherche] = useState('');
  const [nature, setNature] = useState('');
  const [tous, setTous] = useState(false);
  const [limite, setLimite] = useState(PAGE);
  const [ouvert, setOuvert] = useState<string | null>(null);
  const requete = useDeferredValue(normaliser(recherche.trim()));
  const vises = etat.profil.diplomes ?? [];
  const aucuneValidee = !Object.values(etat.progression).some(e => estStatutValide(e.statut));

  const natures = useMemo(
    () => [...new Set(Object.values(catalogue.diplomes).map(d => d.nature).filter(Boolean))].sort(),
    [catalogue.diplomes],
  );

  const comparaisons = useMemo(
    () => comparerDiplomes(ctx, Object.values(catalogue.diplomes), etat.profil.parcours, tous, etat.profil.entrees),
    [ctx, catalogue.diplomes, etat.profil.parcours, etat.profil.entrees, tous],
  );

  const resultats = useMemo(() => {
    const mots = requete.split(/\s+/).filter(Boolean);
    return comparaisons
      .filter(c => !nature || c.evaluation.diplome.nature === nature)
      .filter(c => {
        const d = c.evaluation.diplome;
        const t = normaliser(`${d.code} ${d.intitule} ${d.nature}`);
        return mots.every(m => t.includes(m));
      });
  }, [comparaisons, nature, requete]);

  const viser = (code: string) => donnees.majProfil({ diplomes: [...vises, code] });

  return (
    <>
      <div className="entete-vue">
        <div>
          <h1>Comparer les diplômes</h1>
          <p>Ce que valent vos UE validées dans chaque diplôme du Cnam.</p>
        </div>
      </div>

      <div className="carte">
        <div className="filtres">
          <label className="champ-recherche">
            <span className="visually-hidden">Rechercher un diplôme</span>
            <Icone nom="recherche" taille={16} />
            <input
              className="champ"
              type="search"
              value={recherche}
              placeholder="Intitulé ou code (ex. licence, DEUST, LG025)"
              onChange={e => { setRecherche(e.target.value); setLimite(PAGE); }}
            />
          </label>
          <select className="champ" value={nature} onChange={e => { setNature(e.target.value); setLimite(PAGE); }} aria-label="Type de diplôme">
            <option value="">Tous les types</option>
            {natures.map(n => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>
        <div className="filtres">
          <label className="case">
            <input type="checkbox" checked={tous} onChange={e => { setTous(e.target.checked); setLimite(PAGE); }} />
            Inclure les diplômes où aucune de mes UE ne compte
          </label>
        </div>

        {resultats.length === 0 ? (
          <div className="vide">
            <span className="icone">🎓</span>
            {aucuneValidee && !tous
              ? 'Validez (ou déclarez dispensée) une première UE pour voir les diplômes où elle compte.'
              : 'Aucun diplôme ne correspond à vos critères.'}
          </div>
        ) : (
          <>
            <p className="discret resultats">{resultats.length} diplôme{resultats.length > 1 ? 's' : ''}</p>
            <div className="comparateur">
              {resultats.slice(0, limite).map(({ evaluation: ev, restants, uesComptees }) => {
                const d = ev.diplome;
                const vise = vises.includes(d.code);
                return (
                  <article key={d.code} className="comparateur__ligne">
                    <div className="comparateur__entete">
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <strong>{d.intitule}</strong>
                        <div className="discret">
                          {d.nature} · <span className="code-ue">{d.code}</span>
                          {d.niveauSortie && ` · ${d.niveauSortie}`}
                        </div>
                      </div>
                      <div className="comparateur__pct">{Math.round(ev.pourcentage)}<small> %</small></div>
                    </div>
                    <BarreProgression valides={ev.valides} enCours={ev.enCours} total={ev.requis} libelle={`Avancement : ${d.intitule}`} />
                    <div className="comparateur__pied">
                      <span className="discret">
                        {ev.valides} / {ev.requis} ECTS · <strong style={{ color: 'var(--texte)' }}>reste {restants}</strong>
                        {uesComptees.length > 0 && (
                          <>
                            {' · '}
                            <button type="button" className="lien" aria-expanded={ouvert === d.code} onClick={() => setOuvert(o => (o === d.code ? null : d.code))}>
                              {uesComptees.length} UE comptent
                            </button>
                          </>
                        )}
                      </span>
                      <span style={{ display: 'flex', gap: '0.4rem' }}>
                        <a className="bouton bouton--petit bouton--icone" href={d.url} target="_blank" rel="noreferrer" aria-label={`Fiche ${d.code} sur cnam.fr`}>
                          <Icone nom="externe" taille={14} />
                        </a>
                        {vise
                          ? <a className="bouton bouton--petit" href={lienVue('parcours')}>Visé · voir le parcours</a>
                          : <button type="button" className="bouton bouton--petit" onClick={() => viser(d.code)}>Viser ce diplôme</button>}
                      </span>
                    </div>
                    {ouvert === d.code && (
                      <div className="ligne-ue__meta" style={{ marginTop: '0.5rem' }}>
                        {uesComptees.map(c => (
                          <button key={c} type="button" className="puce puce--validee" onClick={() => ouvrirFiche(c)}>{c}</button>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
            {resultats.length > limite && (
              <div style={{ textAlign: 'center', marginTop: '1rem' }}>
                <button className="bouton" onClick={() => setLimite(l => l + PAGE)}>Afficher plus ({resultats.length - limite} restants)</button>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
};

export default Diplomes;
