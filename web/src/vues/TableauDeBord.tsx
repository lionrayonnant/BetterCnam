import { useApp, lienVue } from '../contexte';
import { prochainesUEs } from '../domain/arbre';
import { titreAnnee } from '../domain/programme';
import { moyennePonderee } from '../domain/stats';
import { BarreProgression, formaterDate, LigneUE } from '../components/communs';
import { estStatutValide, type Evenement } from '../types';
import { BADGES } from '../domain/gamification';
import { semestreDe } from '../domain/semestres';
import AlertesCatalogue from '../components/AlertesCatalogue';

const LIBELLE_STATUT: Record<string, string> = {
  not_selected: 'retirée du suivi',
  to_do: 'ajoutée à faire',
  in_progress: 'commencée',
  completed: 'validée',
  failed: 'ajournée',
  exempted: 'dispensée',
};

const ICONE_EVENEMENT = (e: Evenement): string => {
  if (e.type === 'badge') return '★';
  if (e.type === 'import') return '↓';
  if (e.type === 'note') return '✎';
  return ({ completed: '✓', exempted: '✓', failed: '↻', in_progress: '▸', to_do: '○', not_selected: '–' } as Record<string, string>)[String(e.donnees.vers)] ?? '•';
};

const TableauDeBord: React.FC = () => {
  const { etat, ctx, evaluations, ue, ouvrirFiche, jeu } = useApp();
  const entrees = Object.values(etat.progression);
  const validees = entrees.filter(e => estStatutValide(e.statut));
  const enCours = entrees.filter(e => e.statut === 'in_progress');
  const ectsValides = validees.reduce((s, e) => s + (ue(e.code).ects ?? 0), 0);
  const moyenne = moyennePonderee(entrees, c => ue(c).ects);
  const prochaines = [...new Set(evaluations.flatMap(ev => prochainesUEs(ctx, ev, 6)))].slice(0, 6);
  const activite = etat.evenements.filter(e => jeu || e.type !== 'badge').slice(-8).reverse();

  const semestre = semestreDe(new Date());
  const sousTitre = enCours.length > 0
    ? `Semestre ${semestre} · ${enCours.length} UE en cours`
    : `Semestre ${semestre} · aucune UE en cours`;

  return (
    <>
      <div className="entete-vue">
        <div>
          <h1>Tableau de bord</h1>
          <p>{sousTitre}</p>
        </div>
      </div>

      <div className="grille" style={{ marginBottom: '1rem' }}>
        <AlertesCatalogue />
        {evaluations.length === 0 && (
          <div className="carte carte--accent">
            <div className="carte__titre">Pour commencer</div>
            <h2 className="titre-vedette" style={{ marginBottom: '0.5rem' }}>Quel diplôme préparez-vous ?</h2>
            <p style={{ color: 'var(--texte-2)', marginBottom: '1rem', maxWidth: '60ch' }}>
              Choisissez-le pour suivre vos ECTS par année et par bloc, et voir les prochaines UE accessibles.
            </p>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <a className="bouton bouton--principal" href={lienVue('reglages')}>Choisir mon diplôme</a>
              <a className="bouton" href={lienVue('diplomes')}>Où comptent mes UE ?</a>
            </div>
          </div>
        )}
        {evaluations.map(ev => (
          <div key={ev.diplome.code} className="carte carte--accent">
            <div className="carte__titre">
              <span>{ev.diplome.nature || 'Diplôme visé'} · <span className="code-ue" style={{ color: 'inherit' }}>{ev.diplome.code}</span></span>
              <a href={lienVue('arbre')}>Voir l'arbre →</a>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '0.5rem 1.5rem', flexWrap: 'wrap' }}>
              <h2 className="titre-vedette" style={{ maxWidth: '44ch' }}>{ev.diplome.intitule}</h2>
              <div className="pourcentage">{Math.round(ev.pourcentage)}<small> %</small></div>
            </div>
            <div style={{ margin: '0.9rem 0 0.5rem' }}>
              <BarreProgression valides={ev.valides} enCours={ev.enCours} total={ev.requis} taille="epaisse" libelle="Avancement du diplôme" />
            </div>
            <div className="legende" style={{ justifyContent: 'space-between' }}>
              <span>
                <strong style={{ color: 'var(--texte)' }}>{ev.valides} / {ev.requis} ECTS</strong>&nbsp;validés
                {ev.complet && ' · programme complet'}
              </span>
              <span style={{ gap: '1rem' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}><i className="barre-valide" />validés</span>
                {ev.enCours > 0 && <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}><i className="barre-encours" />{ev.enCours} en cours</span>}
              </span>
            </div>
            <p className="discret" style={{ marginTop: '0.5rem' }}>
              <a href={lienVue('diplomes')}>Comparer avec les autres diplômes →</a>
            </p>
            {ev.annees.length > 1 && (
              <div className="annees">
                {ev.annees.map(a => (
                  <div key={a.nom} className="annee-ligne">
                    <strong>{titreAnnee(a.nom)}</strong>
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
        <div className="carte kpi">
          <div className="kpi__valeur">{ectsValides}<small>ECTS</small></div>
          <div className="kpi__libelle">validés au total</div>
        </div>
        <div className="carte kpi">
          <div className="kpi__valeur">{validees.length}</div>
          <div className="kpi__libelle">UE validée{validees.length > 1 ? 's' : ''}</div>
        </div>
        <div className="carte kpi">
          <div className="kpi__valeur">{enCours.length}</div>
          <div className="kpi__libelle">UE en cours</div>
        </div>
        <div className="carte kpi">
          <div className="kpi__valeur">{moyenne ?? '—'}{moyenne !== null && <small>/20</small>}</div>
          <div className="kpi__libelle">moyenne pondérée</div>
        </div>
      </div>

      <div className="grille grille--2">
        <div className="carte">
          <div className="carte__titre"><span>En cours</span><a href={lienVue('ues')}>Mes UE →</a></div>
          {enCours.length === 0 ? (
            <div className="vide">
              Aucune UE en cours.
              <br /><a className="bouton bouton--petit" href={lienVue('ues')}>Trouver une UE</a>
            </div>
          ) : (
            <div className="liste-ue">{enCours.map(e => <LigneUE key={e.code} code={e.code} />)}</div>
          )}
        </div>

        <div className="carte">
          <div className="carte__titre"><span>Prochaines UE accessibles</span>{evaluations.length > 0 && <a href={lienVue('planification')}>Planifier →</a>}</div>
          {evaluations.length === 0 ? (
            <p className="vide">Choisissez un diplôme pour obtenir des suggestions.</p>
          ) : prochaines.length === 0 ? (
            <p className="vide">Rien à proposer : tout est en cours ou validé.</p>
          ) : (
            <div className="liste-ue">{prochaines.map(c => <LigneUE key={c} code={c} action="ajouter" />)}</div>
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
