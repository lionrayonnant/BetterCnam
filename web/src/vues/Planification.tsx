import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../contexte';
import { chargerOffres } from '../store';
import {
  alertesPlan, affectationsActuelles, chargeParSemestre, ECTS_MAX_DEFAUT, planifier, resumeOuverture, semestrePlanifie,
  semestreSuivant, sequenceSemestres, uesRestantes, type ContextePlan, type ResultatPlanification,
} from '../domain/planification';
import { ordreSemestre, semestreDe } from '../domain/semestres';
import { BarreProgression, PuceEcts } from '../components/communs';
import Icone from '../components/Icone';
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
    for (const a of alertes) if (a.code) m.set(a.code, [...(m.get(a.code) ?? []), a.message]);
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
          {enCours && <span className="puce puce--en_cours">en cours</span>}
          {propose && <span className="puce puce--planifiee">proposée</span>}
        </div>
        <button type="button" className="carte-ue__nom" onClick={() => ouvrirFiche(code)} title={u.nom}>{u.nom}</button>
        {messages.map(m => <span key={m} className="carte-ue__alerte">⚠ {m}</span>)}
        <div className="carte-ue__pied">
          <span>{offres ? `Ouverture : ${resumeOuverture(offres[code], prefs) ?? 'non renseignée'}` : ''}</span>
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
          <h1>Planification</h1>
          <p>Glissez vos UE d'un semestre à l'autre, ou laissez BetterCnam proposer un planning.</p>
        </div>
      </div>

      <div className="grille grille--2" style={{ marginBottom: '1rem', alignItems: 'start' }}>
        <section className="carte">
          <div className="carte__titre">Mes contraintes</div>
          <Preferences prefs={prefs} centres={centres} />
          {offres && centres.length === 0 && (
            <p className="discret">Les ouvertures des UE ne sont pas installées : lancez <code>npm run update-data</code>.</p>
          )}
        </section>

        <section className="carte">
          <div className="carte__titre">Planification automatique</div>
          {evaluations.length === 0 ? (
            <p className="discret">Choisissez un diplôme dans les réglages pour planifier automatiquement les UE qui restent.</p>
          ) : proposition ? (
            <>
              <p>
                <strong>{Object.keys(proposition.affectations).length} UE</strong> réparties
                {proposition.fin && <> : fin estimée au <strong>{proposition.fin}</strong></>}.
              </p>
              {proposition.nonPlacees.length > 0 && (
                <p className="discret" style={{ color: 'var(--ambre)' }}>
                  ⚠ Impossible de placer : {proposition.nonPlacees.join(', ')} (jamais ouvertes avec vos contraintes ou prérequis en boucle).
                </p>
              )}
              {proposition.horsSemestres.length > 0 && (
                <p className="discret">
                  À valider en parallèle, hors semestres de cours : {proposition.horsSemestres.map(c => `${c} (${ue(c).nom}${ue(c).ects ? `, ${ue(c).ects} ECTS` : ''})`).join(', ')}.
                </p>
              )}
              <p className="discret">Les UE proposées apparaissent en pointillés ci-dessous : vérifiez-les avant d'appliquer.</p>
              <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.75rem', flexWrap: 'wrap' }}>
                <button className="bouton bouton--principal" onClick={appliquer}><Icone nom="check" taille={16} /> Appliquer ce planning</button>
                <button className="bouton" onClick={() => setProposition(null)}>Annuler</button>
              </div>
            </>
          ) : (
            <>
              <p>
                {restantes.length === 0 ? 'Toutes les UE nécessaires sont validées ou en cours 🎉' : (
                  <>Il reste <strong>{restantes.length} UE</strong> ({restantes.reduce((s, c) => s + (ue(c).ects ?? 0), 0)} ECTS) pour {evaluations.length > 1 ? 'vos diplômes' : 'votre diplôme'}.</>
                )}
              </p>
              <p className="discret">Le planning part du semestre {semestreSuivant(courant)} et respecte votre plafond de {plafond} ECTS.</p>
              <button className="bouton bouton--principal" style={{ marginTop: '0.75rem' }} onClick={proposer} disabled={!offres || restantes.length === 0}>
                <Icone nom="eclair" taille={16} /> Proposer un planning
              </button>
            </>
          )}
        </section>
      </div>

      {alertes.length > 0 && (
        <section className="carte" style={{ marginBottom: '1rem' }}>
          <div className="carte__titre">À vérifier ({alertes.length})</div>
          {alertes.slice(0, 12).map((a, i) => (
            <div key={i} className="alerte-ligne">
              <span aria-hidden="true">{a.type === 'surcharge' ? '🏋️' : a.type === 'prerequis' ? '🔗' : a.type === 'passe' ? '⏰' : '🚫'}</span>
              <span>{a.message}</span>
            </div>
          ))}
          {alertes.length > 12 && <p className="discret">… et {alertes.length - 12} autres.</p>}
        </section>
      )}

      <div className="plan">
        <div className="colonne" {...zone(A_PLANIFIER)}>
          <div className="colonne__entete">
            <span className="colonne__titre">À planifier</span>
            <span className="discret">{nonPlanifiees.length} UE</span>
          </div>
          {nonPlanifiees.length === 0 && <div className="colonne__vide">Rien à planifier. Ajoutez des UE « À faire » depuis le catalogue.</div>}
          {nonPlanifiees.map(carte)}
        </div>
        {colonnes.map(s => {
          const codes = Object.entries(affectations).filter(([, x]) => x === s).map(([c]) => c);
          const ects = charge.get(s) ?? 0;
          const passe = ordreSemestre(s) < ordreSemestre(courant);
          return (
            <div key={s} className="colonne" data-courant={s === courant} data-passe={passe} {...zone(s)}>
              <div className="colonne__entete">
                <span className="colonne__titre">{s}</span>
                <span className="discret">{s === courant ? 'en cours' : passe ? 'passé' : ''}</span>
              </div>
              <BarreProgression valides={ects} total={plafond} taille="fine" libelle={`Charge ${s}`} surcharge={ects > plafond} />
              <div className="charge" data-surcharge={ects > plafond}>
                <span>Charge</span>
                <span>{ects} / {plafond} ECTS</span>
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
