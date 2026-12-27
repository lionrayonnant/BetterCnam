import { useMemo, useState } from 'react';
import { useApp } from '../contexte';
import { chargerOffres, useRessource } from '../store';
import {
  alertesPlan, affectationsActuelles, chargeParSemestre, ECTS_MAX_DEFAUT, planifier, resumeOuverture, semestrePlanifie,
  uesRestantes, type ContextePlan, type ResultatPlanification,
} from '../domain/planification';
import { ordreSemestre, semestreDe, sequenceSemestres } from '../domain/semestres';
import { somme } from '../domain/stats';
import { EnTete, PuceEcts } from '../components/communs';
import type { PreferencesPlanification } from '../types';

const A_PLANIFIER = '';
/** Constante, pour ne pas invalider les calculs mémorisés à chaque rendu. */
const SANS_PREFERENCES: PreferencesPlanification = {};

const Preferences: React.FC<{ prefs: PreferencesPlanification; centres: string[] }> = ({ prefs, centres }) => {
  const { donnees } = useApp();
  const maj = (champs: Partial<PreferencesPlanification>) => donnees.majProfil({ planification: { ...prefs, ...champs } });
  return (
    <div className="ligne-champs">
      <div>
        <label className="etiquette" htmlFor="pref-centre">Mon centre</label>
        <select id="pref-centre" className="champ" value={prefs.centre ?? ''} onChange={e => maj({ centre: e.target.value || undefined })}>
          <option value="">Tous les centres</option>
          {centres.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      <div>
        <label className="etiquette" htmlFor="pref-ects">ECTS max par semestre</label>
        <input
          id="pref-ects"
          className="champ"
          type="number"
          min={3}
          max={60}
          value={prefs.ectsMax ?? ECTS_MAX_DEFAUT}
          onChange={e => maj({ ectsMax: Math.max(3, Math.min(60, Number(e.target.value) || ECTS_MAX_DEFAUT)) })}
        />
      </div>
      <label className="discret" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', alignSelf: 'end', paddingBottom: '0.6rem', cursor: 'pointer' }}>
        <input type="checkbox" checked={!!prefs.distanceSeulement} onChange={e => maj({ distanceSeulement: e.target.checked })} />
        À distance uniquement
      </label>
    </div>
  );
};

const Planification: React.FC = () => {
  const { etat, ctx, evaluations, ue, donnees, ouvrirFiche } = useApp();
  const offres = useRessource(chargerOffres);
  const [proposition, setProposition] = useState<ResultatPlanification | null>(null);
  const [survol, setSurvol] = useState<string | null>(null);
  const prefs = etat.profil.planification ?? SANS_PREFERENCES;

  const cp = useMemo<ContextePlan>(() => ({ ...ctx, offres: offres ?? {}, prefs }), [ctx, offres, prefs]);
  const centres = useMemo(() => [...new Set(Object.values(offres ?? {}).flatMap(l => l.map(o => o.centre)))].sort(), [offres]);
  const courant = semestreDe(new Date());
  const plafond = prefs.ectsMax ?? ECTS_MAX_DEFAUT;

  const affectations = useMemo(() => ({ ...affectationsActuelles(cp), ...(proposition?.affectations ?? {}) }), [cp, proposition]);
  const alertes = useMemo(() => alertesPlan(cp, affectations), [cp, affectations]);
  const charge = useMemo(() => chargeParSemestre(cp, affectations), [cp, affectations]);
  const alertesParUE = useMemo(() => {
    const m = new Map<string, string[]>();
    const ajouter = (code: string, texte: string) => m.set(code, [...(m.get(code) ?? []), texte]);
    for (const a of alertes) {
      if (a.type === 'fermee') ajouter(a.code!, 'Non ouverte ce semestre');
      if (a.type === 'passe') ajouter(a.code!, 'Semestre déjà passé');
    }
    // Un seul message par UE pour tous ses prérequis.
    for (const code of new Set(alertes.filter(a => a.type === 'prerequis').map(a => a.code!))) {
      ajouter(code, `À valider avant : ${alertes.filter(a => a.type === 'prerequis' && a.code === code).map(a => a.prerequis).join(', ')}`);
    }
    return m;
  }, [alertes]);

  const nonPlanifiees = Object.values(etat.progression)
    .filter(e => e.statut === 'to_do' && !semestrePlanifie(cp, e) && !proposition?.affectations[e.code])
    .map(e => e.code);

  const chronologie = [courant, ...Object.values(affectations)].sort((a, b) => ordreSemestre(a) - ordreSemestre(b));
  const [premier, dernier] = [chronologie[0], chronologie[chronologie.length - 1]];
  // Du plus ancien semestre planifié jusqu'au dernier, plus un semestre libre (4 colonnes au minimum).
  const colonnes = sequenceSemestres(premier, Math.max(4, Math.min(40, ordreSemestre(dernier) - ordreSemestre(premier)) + 2));

  const restantes = useMemo(() => [...new Set(evaluations.flatMap(ev => uesRestantes(cp, ev)))], [cp, evaluations]);

  /** Rattache une UE à un semestre ; une UE pas encore suivie passe « à faire ». */
  const placer = (code: string, semestre: string) => {
    const suivie = (etat.progression[code]?.statut ?? 'not_selected') !== 'not_selected';
    donnees.majUE(ue(code), suivie || semestre === A_PLANIFIER ? { semestre } : { semestre, statut: 'to_do' });
  };

  const deplacer = (code: string, semestre: string) => {
    setProposition(null);
    placer(code, semestre);
  };

  const appliquer = () => {
    if (!proposition) return;
    for (const [code, semestre] of Object.entries(proposition.affectations)) {
      const entree = etat.progression[code];
      if (entree?.semestre !== semestre || entree.statut === 'not_selected') placer(code, semestre);
    }
    setProposition(null);
  };

  const carte = (code: string) => {
    const u = ue(code);
    const entree = etat.progression[code];
    const enCours = entree?.statut === 'in_progress';
    const messages = alertesParUE.get(code) ?? [];
    const propose = !!proposition?.affectations[code];
    return (
      <div
        key={code}
        className="carte-ue"
        data-statut={entree?.statut}
        data-alerte={messages.length > 0}
        data-propose={propose || undefined}
        draggable={!enCours}
        onDragStart={e => e.dataTransfer.setData('text/plain', code)}
      >
        <div className="ligne-ue__meta">
          <span className="code-ue">{code}</span>
          <PuceEcts ects={u.ects} />
        </div>
        <button type="button" className="carte-ue__nom" onClick={() => ouvrirFiche(code)} title={u.nom}>{u.nom}</button>
        {messages.map(m => <span key={m} className="carte-ue__alerte">{m}</span>)}
        <div className="carte-ue__pied">
          <span>{offres && resumeOuverture(offres[code], prefs)}</span>
          {!enCours && !proposition && (
            <select value={affectations[code] ?? A_PLANIFIER} onChange={e => deplacer(code, e.target.value)} aria-label={`Déplacer ${code} vers un semestre`} title="Déplacer vers…">
              <option value={A_PLANIFIER}>À planifier</option>
              {sequenceSemestres(courant, 12).map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          )}
        </div>
      </div>
    );
  };

  const zone = (id: string) => ({
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
      setSurvol(id);
    },
    onDragLeave: () => setSurvol(s => (s === id ? null : s)),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      setSurvol(null);
      const code = e.dataTransfer.getData('text/plain');
      if (code && etat.progression[code]?.statut !== 'in_progress') deplacer(code, id);
    },
    'data-survol': survol === id,
  });

  return (
    <>
      <EnTete
        titre="Planning"
        sousTitre={evaluations.length > 0 && (restantes.length === 0
          ? 'Toutes les UE nécessaires sont validées ou en cours.'
          : `Il reste ${restantes.length} UE, ${somme(restantes.map(c => ue(c).ects ?? 0))} ECTS.`)}
      >
        {!proposition && restantes.length > 0 && (
          <button className="bouton bouton--principal" onClick={() => setProposition(planifier(cp, restantes))} disabled={!offres}>Proposer un planning</button>
        )}
      </EnTete>

      {proposition && (
        <section className="message message--info">
          <p>
            <strong>{Object.keys(proposition.affectations).length} UE</strong> réparties
            {proposition.fin && <>, fin estimée au <strong>{proposition.fin}</strong></>}. Rien n'est enregistré avant de l'appliquer.
          </p>
          {proposition.nonPlacees.length > 0 && (
            <p>Impossible de placer {proposition.nonPlacees.join(', ')} : jamais ouvertes avec vos contraintes, ou prérequis en boucle.</p>
          )}
          {proposition.horsSemestres.length > 0 && (
            <p>Hors semestres de cours : {proposition.horsSemestres.map(c => `${ue(c).nom} (${c})`).join(', ')}.</p>
          )}
          <div className="actions">
            <button className="bouton bouton--principal" onClick={appliquer}>Appliquer</button>
            <button className="bouton" onClick={() => setProposition(null)}>Annuler</button>
          </div>
        </section>
      )}

      <details className="contraintes">
        <summary>{prefs.centre ?? 'Tous les centres'} · {plafond} ECTS max par semestre{prefs.distanceSeulement && ' · à distance'}</summary>
        <Preferences prefs={prefs} centres={centres} />
        {offres && centres.length === 0 && (
          <p className="discret">Les ouvertures des UE ne sont pas installées : lancez <code>npm run update-data</code>.</p>
        )}
      </details>

      <div className="plan">
        {nonPlanifiees.length > 0 && <div className="colonne" {...zone(A_PLANIFIER)}>
          <div className="colonne__entete">
            <span className="colonne__titre">À planifier</span>
            <span className="discret">{nonPlanifiees.length} UE</span>
          </div>
          {nonPlanifiees.map(carte)}
        </div>}
        {colonnes.map(s => {
          const codes = Object.entries(affectations).filter(([, x]) => x === s).map(([c]) => c);
          const ects = charge.get(s) ?? 0;
          const passe = ordreSemestre(s) < ordreSemestre(courant);
          return (
            <div key={s} className="colonne" data-courant={s === courant} data-passe={passe} {...zone(s)}>
              <div className="colonne__entete">
                <span className="colonne__titre">{s}</span>
                <span className="charge" data-surcharge={ects > plafond}>{ects > 0 && `${ects} ECTS`}{ects > plafond && ', trop chargé'}</span>
              </div>
              {codes.map(carte)}
              {codes.length === 0 && <div className="colonne__vide">Glissez une UE ici</div>}
            </div>
          );
        })}
      </div>
    </>
  );
};

export default Planification;
