import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../contexte';
import { chargerOffres } from '../store';
import {
  alertesPlan, affectationsActuelles, chargeParSemestre, ECTS_MAX_DEFAUT, planifier, resumeOuverture, semestrePlanifie,
  semestreSuivant, sequenceSemestres, uesRestantes, type ContextePlan, type ResultatPlanification,
} from '../domain/planification';
import { ordreSemestre, semestreDe } from '../domain/semestres';
import { PuceEcts } from '../components/communs';
import type { Offre, PreferencesPlanification } from '../types';

const A_PLANIFIER = '';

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
  const [offres, setOffres] = useState<Record<string, Offre[]> | null>(null);
  const [proposition, setProposition] = useState<ResultatPlanification | null>(null);
  const [survol, setSurvol] = useState<string | null>(null);
  const prefs = etat.profil.planification ?? {};

  useEffect(() => {
    chargerOffres().then(setOffres);
  }, []);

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

  const plusTard = Object.values(affectations).reduce((max, s) => (ordreSemestre(s) > ordreSemestre(max) ? s : max), courant);
  const premier = Object.values(affectations).reduce((min, s) => (ordreSemestre(s) < ordreSemestre(min) ? s : min), courant);
  // Du plus ancien semestre planifié jusqu'au dernier, plus un semestre libre (4 colonnes au minimum).
  const colonnes = sequenceSemestres(premier, Math.max(4, compter(premier, plusTard) + 2));

  const restantes = useMemo(() => [...new Set(evaluations.flatMap(ev => uesRestantes(cp, ev)))], [cp, evaluations]);

  const deplacer = (code: string, semestre: string) => {
    setProposition(null);
    const entree = etat.progression[code];
    if (semestre === A_PLANIFIER) donnees.majUE(ue(code), { semestre: '' });
    else donnees.majUE(ue(code), { semestre, ...(entree && entree.statut !== 'not_selected' ? {} : { statut: 'to_do' as const }) });
  };

  const proposer = () => setProposition(planifier(cp, restantes));

  const appliquer = () => {
    if (!proposition) return;
    for (const [code, semestre] of Object.entries(proposition.affectations)) {
      const entree = etat.progression[code];
      if (entree?.semestre === semestre && entree.statut !== 'not_selected') continue;
      donnees.majUE(ue(code), { semestre, ...(entree && entree.statut !== 'not_selected' ? {} : { statut: 'to_do' as const }) });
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
      <div className="entete-vue">
        <div>
          <h1>Planning</h1>
          {evaluations.length > 0 && (
            <p>
              {restantes.length === 0
                ? 'Toutes les UE nécessaires sont validées ou en cours.'
                : `Il reste ${restantes.length} UE, ${restantes.reduce((t, c) => t + (ue(c).ects ?? 0), 0)} ECTS.`}
            </p>
          )}
        </div>
        {!proposition && restantes.length > 0 && (
          <button className="bouton bouton--principal" onClick={proposer} disabled={!offres}>Proposer un planning</button>
        )}
      </div>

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

/** Nombre de semestres entre deux semestres (bornes exclues de la fin). */
function compter(debut: string, fin: string): number {
  let n = 0;
  let s = debut;
  while (ordreSemestre(s) < ordreSemestre(fin) && n < 40) {
    s = semestreSuivant(s);
    n++;
  }
  return n;
}

export default Planification;
