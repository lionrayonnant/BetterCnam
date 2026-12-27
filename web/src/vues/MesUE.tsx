import { useDeferredValue, useMemo, useState } from 'react';
import { lienVue, useApp } from '../contexte';
import { creerRecherche } from '../domain/recherche';
import { moyennePonderee } from '../domain/stats';
import { ChampRecherche, EnTete, LigneUE, Repli } from '../components/communs';
import FormulaireUEPerso from '../components/FormulaireUEPerso';
import { estStatutValide, type EntreeProgression } from '../types';

const PAGE = 30;

const Groupe: React.FC<{ titre: string; codes: string[]; ouvert?: boolean }> = ({ titre, codes, ouvert }) =>
  codes.length === 0 ? null : (
    <Repli niveau={2} titre={titre} etat={codes.length} ouvert={ouvert}>
      {codes.map(c => <LigneUE key={c} code={c} />)}
    </Repli>
  );

/** UE suivies ; le reste du catalogue n'apparaît que dans les résultats d'une recherche. */
const MesUE: React.FC = () => {
  const { catalogue, etat, evaluations, ue } = useApp();
  const [recherche, setRecherche] = useState('');
  const [limite, setLimite] = useState(0);
  const [creation, setCreation] = useState<string | null>(null);
  const requete = useDeferredValue(recherche.trim());

  const suivies = useMemo(() => Object.values(etat.progression).filter(e => e.statut !== 'not_selected')
    .sort((a, b) => a.code.localeCompare(b.code)), [etat.progression]);
  const programme = useMemo(() => new Set(evaluations.flatMap(ev => ev.ues)), [evaluations]);
  const moyenne = moyennePonderee(suivies, c => ue(c).ects);

  const miennes = useMemo(() => new Set(suivies.map(e => e.code)), [suivies]);
  const chercher = useMemo(() => creerRecherche([...new Set([...miennes, ...Object.keys(catalogue.ues)])], c => {
    const u = ue(c);
    return `${c} ${u.nom} ${(u.thematiques ?? []).join(' ')}`;
  }), [miennes, catalogue.ues, ue]);

  const resultats = useMemo(() => {
    if (!requete) return null;
    const codes = chercher(requete);
    return {
      suivies: codes.filter(c => miennes.has(c)),
      programme: codes.filter(c => !miennes.has(c) && programme.has(c)),
      autres: codes.filter(c => !miennes.has(c) && !programme.has(c)).sort(),
    };
  }, [requete, chercher, miennes, programme]);

  const codes = (filtre: (e: EntreeProgression) => boolean) => suivies.filter(filtre).map(e => e.code);
  // Sans diplôme choisi, rien n'est « hors parcours ».
  const dansParcours = (e: EntreeProgression) => programme.size === 0 || programme.has(e.code);

  return (
    <>
      <EnTete titre="Mes UE">
        {moyenne !== null && <a href={lienVue('statistiques')}>Moyenne {moyenne.toLocaleString('fr-FR')}/20</a>}
      </EnTete>

      <ChampRecherche
        libelle="Rechercher une UE"
        placeholder="Rechercher une UE à consulter ou à ajouter"
        valeur={recherche}
        onChange={v => { setRecherche(v); setLimite(0); }}
      />

      {creation !== null ? (
        <section className="creation">
          <h2>Ajouter une UE absente du catalogue</h2>
          <FormulaireUEPerso codeSuggere={creation} onFermer={() => setCreation(null)} />
        </section>
      ) : resultats ? (
        <div key={requete}>
          <Groupe titre="Mes UE" codes={resultats.suivies} />
          <Groupe titre="Dans mon diplôme" codes={resultats.programme} />
          {resultats.autres.length > 0 && limite > 0 && (
            <section className="resultats">
              <h2>Reste du catalogue</h2>
              {resultats.autres.slice(0, limite).map(c => <LigneUE key={c} code={c} />)}
            </section>
          )}
          <div className="suite">
            {resultats.autres.length > limite && (
              <button type="button" className="lien" onClick={() => setLimite(l => l + PAGE)}>
                {limite === 0 ? `Voir aussi ${resultats.autres.length} UE hors de mon diplôme` : `Afficher plus (${resultats.autres.length - limite})`}
              </button>
            )}
            {resultats.suivies.length + resultats.programme.length === 0 && (
              <button type="button" className="lien" onClick={() => setCreation(/^[a-z]{2,5}\s?\d{2,4}[a-z]?$/i.test(recherche.trim()) ? recherche.trim() : '')}>
                Ajouter une UE absente du catalogue
              </button>
            )}
          </div>
        </div>
      ) : suivies.length === 0 ? (
        <p className="vide">Vous ne suivez encore aucune UE. Cherchez-en une, ou choisissez-la dans votre <a href={lienVue('parcours')}>parcours</a>.</p>
      ) : (
        <>
          <Groupe titre="En cours" codes={codes(e => e.statut === 'in_progress')} />
          <Groupe titre="À faire" codes={codes(e => e.statut === 'to_do')} />
          <Groupe titre="Ajournées" codes={codes(e => e.statut === 'failed')} />
          <Groupe titre="Validées" codes={codes(e => estStatutValide(e.statut) && dansParcours(e))} />
          <Groupe titre="Validées hors de mon diplôme" codes={codes(e => estStatutValide(e.statut) && !dansParcours(e))} ouvert={false} />
        </>
      )}
    </>
  );
};

export default MesUE;
