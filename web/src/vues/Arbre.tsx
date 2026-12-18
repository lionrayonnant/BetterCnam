import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { lienVue, useApp } from '../contexte';
import {
  competences, etatNoeud, prerequisCites, LIBELLES_RANG, type EtatNoeud, type EvaluationDiplome, type EvaluationGroupe, type EvaluationSegment,
} from '../domain/arbre';
import { BarreProgression } from '../components/communs';

const SYMBOLE: Record<EtatNoeud, string> = {
  validee: '✓',
  en_cours: '◐',
  planifiee: '•',
  ajournee: '↻',
  disponible: '',
  verrouillee: '🔒',
};

const Noeud: React.FC<{ code: string; survol: string | null; setSurvol: (c: string | null) => void }> = ({ code, survol, setSurvol }) => {
  const { ue, ctx, etat, ouvrirFiche } = useApp();
  const u = ue(code);
  const e = etatNoeud(ctx, code);
  const note = etat.progression[code]?.note;
  const lie = survol && (survol === code || prerequisCites(ctx, survol).includes(code) || prerequisCites(ctx, code).includes(survol));
  return (
    <button
      type="button"
      className="noeud"
      data-etat={e}
      data-noeud={code}
      data-attenue={survol !== null && !lie}
      onClick={() => ouvrirFiche(code)}
      onMouseEnter={() => setSurvol(code)}
      onMouseLeave={() => setSurvol(null)}
      onFocus={() => setSurvol(code)}
      onBlur={() => setSurvol(null)}
      title={`${code} — ${u.nom}`}
    >
      <span className="noeud__haut">
        <span className="code-ue">{code}</span>
        <span className="noeud__symbole" aria-hidden="true">{SYMBOLE[e]}</span>
      </span>
      <span className="noeud__nom">{u.nom}</span>
      <span className="noeud__bas">
        {u.ects ? `${u.ects} ECTS` : ''}
        {typeof note === 'number' && <strong>{note}/20</strong>}
      </span>
    </button>
  );
};

const Groupe: React.FC<{ g: EvaluationGroupe; survol: string | null; setSurvol: (c: string | null) => void; imbrique?: boolean }> = ({ g, survol, setSurvol, imbrique }) => {
  const titre = g.groupe.libelle || (g.groupe.type === 'obligatoire' ? 'UE obligatoires' : 'Au choix');
  return (
    <div className="bloc" data-complet={g.complet} data-imbrique={imbrique}>
      <div className="bloc__entete">
        <span className="bloc__titre">{g.complet && '✓ '}{titre}</span>
        <span className="discret">{g.valides}/{g.requis} ECTS</span>
      </div>
      <BarreProgression valides={g.valides} enCours={g.enCours} total={g.requis} taille="fine" libelle={titre} />
      {g.sousGroupes ? (
        <div className="bloc__sous">
          {g.sousGroupes.map((s, i) => <Groupe key={i} g={s} survol={survol} setSurvol={setSurvol} imbrique />)}
        </div>
      ) : (
        <div className="bloc__noeuds">
          {(g.groupe.ues ?? []).map(c => <Noeud key={c} code={c} survol={survol} setSurvol={setSurvol} />)}
        </div>
      )}
    </div>
  );
};

const Segment: React.FC<{ ev: EvaluationDiplome; s: EvaluationSegment; survol: string | null; setSurvol: (c: string | null) => void }> = ({ ev, s, survol, setSurvol }) => {
  const { etat, donnees } = useApp();
  const choisir = (index: number) => {
    const parcours = { ...(etat.profil.parcours ?? {}) };
    parcours[ev.diplome.code] = { ...(parcours[ev.diplome.code] ?? {}), [s.cle]: index };
    donnees.majProfil({ parcours });
  };
  return (
    <div className="segment-arbre">
      {s.alternatives.length > 1 && (
        <div className="puces-filtre" role="group" aria-label="Parcours suivi">
          <span className="discret" style={{ width: '100%' }}>Parcours suivi :</span>
          {s.alternatives.map((a, i) => (
            <button key={i} type="button" aria-pressed={i === s.choisie} onClick={() => choisir(i)}>
              {a.libelle || `Option ${i + 1}`}
            </button>
          ))}
        </div>
      )}
      {s.groupes.map((g, i) => <Groupe key={i} g={g} survol={survol} setSurvol={setSurvol} />)}
    </div>
  );
};

/** Liens de prérequis entre nœuds visibles, tracés en SVG au-dessus de l'arbre. */
function useLiens(conteneur: React.RefObject<HTMLDivElement | null>, dependances: unknown[]) {
  const [liens, setLiens] = useState<{ de: string; vers: string; d: string }[]>([]);
  const { ctx } = useApp();
  useLayoutEffect(() => {
    const el = conteneur.current;
    if (!el) return;
    const calculer = () => {
      const base = el.getBoundingClientRect();
      const noeuds = new Map<string, DOMRect>();
      el.querySelectorAll<HTMLElement>('[data-noeud]').forEach(n => noeuds.set(n.dataset.noeud!, n.getBoundingClientRect()));
      const r: { de: string; vers: string; d: string }[] = [];
      for (const [code, rect] of noeuds) {
        for (const p of prerequisCites(ctx, code)) {
          const rp = noeuds.get(p);
          if (!rp) continue;
          let d: string;
          if (rect.left >= rp.right - 4) {
            // Colonnes différentes : courbe horizontale du bord droit au bord gauche.
            const x1 = rp.right - base.left;
            const y1 = rp.top + rp.height / 2 - base.top;
            const x2 = rect.left - base.left;
            const y2 = rect.top + rect.height / 2 - base.top;
            const dx = Math.max(30, Math.abs(x2 - x1) / 2);
            d = `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`;
          } else {
            // Même colonne : courbe verticale du bas de la source au haut de la cible.
            const bas = rect.top >= rp.bottom;
            const x1 = rp.left + rp.width / 2 - base.left;
            const y1 = (bas ? rp.bottom : rp.top) - base.top;
            const x2 = rect.left + rect.width / 2 - base.left;
            const y2 = (bas ? rect.top : rect.bottom) - base.top;
            const dy = Math.max(20, Math.abs(y2 - y1) / 2) * (bas ? 1 : -1);
            d = `M${x1},${y1} C${x1},${y1 + dy} ${x2},${y2 - dy} ${x2},${y2}`;
          }
          r.push({ de: p, vers: code, d });
        }
      }
      setLiens(r);
    };
    calculer();
    const obs = new ResizeObserver(calculer);
    obs.observe(el);
    return () => obs.disconnect();
  }, dependances); // eslint-disable-line react-hooks/exhaustive-deps
  return liens;
}

const VueProgramme: React.FC<{ ev: EvaluationDiplome }> = ({ ev }) => {
  const conteneur = useRef<HTMLDivElement>(null);
  const [survol, setSurvol] = useState<string | null>(null);
  const { ctx } = useApp();
  const liens = useLiens(conteneur, [ev]);

  return (
    <div className="arbre-defilement">
    <div className="arbre" ref={conteneur}>
      <svg className="arbre__liens" aria-hidden="true">
        <defs>
          <marker id="fleche" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="currentColor" />
          </marker>
        </defs>
        {liens.map(l => (
          <path
            key={`${l.de}-${l.vers}`}
            d={l.d}
            markerEnd="url(#fleche)"
            data-valide={etatNoeud(ctx, l.de) === 'validee'}
            data-actif={survol === l.de || survol === l.vers}
          />
        ))}
      </svg>
      {ev.annees.map(a => (
        <section key={a.nom} className="arbre__annee" aria-label={a.nom}>
          <header className="arbre__annee-entete">
            <h2>{a.complet && '✓ '}{a.nom}</h2>
            <span className="discret">{a.valides}/{a.requis} ECTS</span>
          </header>
          {a.segments.map(s => <Segment key={s.cle} ev={ev} s={s} survol={survol} setSurvol={setSurvol} />)}
        </section>
      ))}
    </div>
    </div>
  );
};

const VueCompetences: React.FC = () => {
  const { ctx, ouvrirFiche } = useApp();
  const liste = useMemo(() => competences(ctx), [ctx]);
  if (liste.length === 0) {
    return <div className="carte vide"><span className="icone">🌱</span>Commencez ou validez des UE pour faire pousser vos compétences.</div>;
  }
  return (
    <div className="grille grille--3">
      {liste.map(c => (
        <div key={c.nom} className="carte competence" data-rang={c.rang ?? 'aucun'}>
          <div className="competence__entete">
            <strong>{c.nom}</strong>
            <span className="puce">{c.rang ? LIBELLES_RANG[c.rang] : 'En cours'}</span>
          </div>
          <BarreProgression valides={Math.min(c.ects, 24)} total={24} taille="fine" libelle={c.nom} />
          <div className="ligne-ue__meta" style={{ marginTop: '0.5rem' }}>
            {c.validees.map(x => <button key={x} type="button" className="puce puce--validee" onClick={() => ouvrirFiche(x)}>{x}</button>)}
            {c.enCours.map(x => <button key={x} type="button" className="puce puce--en_cours" onClick={() => ouvrirFiche(x)}>{x}</button>)}
          </div>
        </div>
      ))}
    </div>
  );
};

const Arbre: React.FC = () => {
  const { evaluations } = useApp();
  const [mode, setMode] = useState<'programme' | 'competences'>('programme');
  const [index, setIndex] = useState(0);
  const ev = evaluations[Math.min(index, evaluations.length - 1)];

  return (
    <>
      <div className="entete-vue">
        <div>
          <h1>Arbre de compétences</h1>
          <p>{mode === 'programme' ? 'Le programme de votre diplôme, bloc par bloc.' : 'Les thématiques que vous avez travaillées, de la découverte à l\'expertise.'}</p>
        </div>
        <div className="segmente" role="group" aria-label="Affichage">
          <button type="button" aria-pressed={mode === 'programme'} onClick={() => setMode('programme')}>Programme</button>
          <button type="button" aria-pressed={mode === 'competences'} onClick={() => setMode('competences')}>Compétences</button>
        </div>
      </div>

      {mode === 'competences' ? <VueCompetences /> : !ev ? (
        <div className="carte vide">
          <span className="icone">🌳</span>
          Choisissez un diplôme pour afficher son arbre.<br />
          <a className="bouton" style={{ marginTop: '1rem' }} href={lienVue('reglages')}>Choisir mon diplôme</a>
        </div>
      ) : (
        <>
          {evaluations.length > 1 && (
            <div className="puces-filtre" style={{ marginBottom: '1rem' }}>
              {evaluations.map((e, i) => (
                <button key={e.diplome.code} type="button" aria-pressed={e === ev} onClick={() => setIndex(i)}>{e.diplome.intitule}</button>
              ))}
            </div>
          )}
          <div className="aide-arbre">
            <div className="legende">
              <span><i data-etat="validee" />Validée</span>
              <span><i data-etat="en_cours" />En cours</span>
              <span><i data-etat="planifiee" />À faire</span>
              <span><i data-etat="ajournee" />Ajournée</span>
              <span><i />Disponible</span>
              <span><i data-etat="verrouillee" />Prérequis manquants</span>
            </div>
            <span className="discret">Survolez une UE pour afficher ses prérequis.</span>
          </div>
          <VueProgramme ev={ev} />
        </>
      )}
    </>
  );
};

export default Arbre;
