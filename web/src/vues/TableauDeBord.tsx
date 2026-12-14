import { useApp, lienVue } from '../contexte';
import { prochainesUEs } from '../domain/arbre';
import { moyennePonderee } from '../domain/stats';
import { BarreProgression, formaterDate, LigneUE } from '../components/communs';
import type { Evenement } from '../types';
import { BADGES } from '../domain/gamification';

const LIBELLE_STATUT: Record<string, string> = {
  not_selected: 'retirée du suivi',
  to_do: 'ajoutée à faire',
  in_progress: 'commencée',
  completed: 'validée',
};

const ICONE_EVENEMENT = (e: Evenement): string => {
  if (e.type === 'badge') return '🏅';
  if (e.type === 'import') return '📥';
  if (e.type === 'note') return '📝';
  return ({ completed: '✅', in_progress: '📖', to_do: '📌', not_selected: '➖' } as Record<string, string>)[String(e.donnees.vers)] ?? '•';
};

const TableauDeBord: React.FC = () => {
  const { etat, ctx, evaluations, ue, ouvrirFiche } = useApp();
  const entrees = Object.values(etat.progression);
  const validees = entrees.filter(e => e.statut === 'completed');
  const enCours = entrees.filter(e => e.statut === 'in_progress');
  const ectsValides = validees.reduce((s, e) => s + (ue(e.code).ects ?? 0), 0);
  const moyenne = moyennePonderee(entrees, c => ue(c).ects);
  const prochaines = [...new Set(evaluations.flatMap(ev => prochainesUEs(ctx, ev, 6)))].slice(0, 6);
  const activite = etat.evenements.slice(-8).reverse();

  return (
    <>
      <div className="entete-vue">
        <div>
          <h1>Tableau de bord</h1>
          <p>Votre parcours au Cnam en un coup d'œil.</p>
        </div>
      </div>

      <div className="grille" style={{ marginBottom: '1rem' }}>
        {evaluations.length === 0 && (
          <div className="carte carte--accent">
            <div className="carte__titre">Objectif</div>
            <h2 style={{ fontSize: '1.3rem', marginBottom: '0.5rem' }}>Quel diplôme préparez-vous ?</h2>
            <p className="discret" style={{ marginBottom: '1rem' }}>
              Choisissez-le pour suivre vos ECTS par année et par bloc, et voir les prochaines UE accessibles.
            </p>
            <a className="bouton" href={lienVue('reglages')}>Choisir mon diplôme</a>
          </div>
        )}
        {evaluations.map(ev => (
          <div key={ev.diplome.code} className="carte carte--accent">
            <div className="carte__titre">
              <span>{ev.diplome.nature || 'Diplôme visé'}</span>
              <span>{ev.diplome.code}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '1rem', flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: '1.25rem', maxWidth: '40ch' }}>{ev.diplome.intitule}</h2>
              <div className="kpi__valeur" style={{ fontSize: '2.4rem' }}>{Math.round(ev.pourcentage)}%</div>
            </div>
            <div style={{ margin: '0.9rem 0 0.4rem' }}>
              <BarreProgression valides={ev.valides} enCours={ev.enCours} total={ev.requis} taille="epaisse" libelle="Avancement du diplôme" />
            </div>
            <p className="discret">
              {ev.valides} / {ev.requis} ECTS du programme validés{ev.enCours > 0 && ` · ${ev.enCours} en cours`}
              {ev.complet && ' · 🎓 programme complet !'}
            </p>
            {ev.annees.length > 1 && (
              <div className="annees">
                {ev.annees.map(a => (
                  <div key={a.nom} className="annee-ligne">
                    <strong>{a.nom}</strong>
                    <BarreProgression valides={a.valides} enCours={a.enCours} total={a.requis} taille="fine" libelle={a.nom} />
                    <span className="discret">{a.valides}/{a.requis}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="grille grille--kpi" style={{ marginBottom: '1rem' }}>
        <div className="carte">
          <div className="kpi__valeur">{ectsValides}<small> ECTS</small></div>
          <div className="kpi__libelle">validés au total</div>
        </div>
        <div className="carte">
          <div className="kpi__valeur">{validees.length}</div>
          <div className="kpi__libelle">UE validées</div>
        </div>
        <div className="carte">
          <div className="kpi__valeur">{enCours.length}</div>
          <div className="kpi__libelle">UE en cours</div>
        </div>
        <div className="carte">
          <div className="kpi__valeur">{moyenne ?? '—'}{moyenne !== null && <small>/20</small>}</div>
          <div className="kpi__libelle">moyenne pondérée</div>
        </div>
      </div>

      <div className="grille grille--2">
        <div className="carte">
          <div className="carte__titre">En cours</div>
          {enCours.length === 0 ? (
            <p className="vide">Aucune UE en cours.<br /><a href={lienVue('ues')}>Trouver une UE</a></p>
          ) : (
            <div className="liste-ue">{enCours.map(e => <LigneUE key={e.code} code={e.code} />)}</div>
          )}
        </div>

        <div className="carte">
          <div className="carte__titre">Prochaines UE accessibles</div>
          {evaluations.length === 0 ? (
            <p className="vide">Choisissez un diplôme pour obtenir des suggestions.</p>
          ) : prochaines.length === 0 ? (
            <p className="vide">Rien à proposer : tout est en cours ou validé 🎉</p>
          ) : (
            <div className="liste-ue">{prochaines.map(c => <LigneUE key={c} code={c} />)}</div>
          )}
        </div>

        <div className="carte">
          <div className="carte__titre">Activité récente</div>
          {activite.length === 0 ? (
            <p className="vide">Votre historique apparaîtra ici.</p>
          ) : (
            <ul className="chronologie">
              {activite.map(e => (
                <li key={`${e.id}-${e.creeLe}`}>
                  <span aria-hidden="true">{ICONE_EVENEMENT(e)}</span>
                  <div>
                    {e.code ? (
                      <button type="button" className="ligne-ue__titre" onClick={() => ouvrirFiche(e.code!)}>
                        <span className="code-ue">{e.code}</span>
                      </button>
                    ) : null}{' '}
                    {e.type === 'statut' && LIBELLE_STATUT[String(e.donnees.vers)]}
                    {e.type === 'note' && `note : ${e.donnees.note}/20`}
                    {e.type === 'badge' && `badge « ${BADGES.find(b => b.id === e.donnees.id)?.nom ?? String(e.donnees.id)} » obtenu`}
                    {e.type === 'import' && `import de ${e.donnees.ues} UE`}
                    <div className="quand">{formaterDate(e.creeLe)}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  );
};

export default TableauDeBord;
