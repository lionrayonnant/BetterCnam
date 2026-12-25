import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { lienVue, useApp } from '../contexte';
import {
  competences, estValidee, etatNoeud, libellePrerequis, prerequisCites, prerequisManquants, utilePour, LIBELLES_RANG,
  type EtatNoeud, type EvaluationAnnee, type EvaluationDiplome, type EvaluationGroupe, type EvaluationSegment,
} from '../domain/arbre';
import { titreAnnee, titreGroupe } from '../domain/programme';
import { BarreProgression, LIBELLES_ETAT } from '../components/communs';

const SYMBOLE: Record<EtatNoeud, string> = {
  validee: '✓',
  en_cours: '◐',
  planifiee: '•',
  ajournee: '↻',
  disponible: '',
  verrouillee: '',
};

/** Au-delà, une liste au choix est repliée sur les UE suivies et les premières proposées. */
const LISTE_LONGUE = 9;
const LISTE_REPLIEE = 6;

interface Survol {
  /** UE liées à celle survolée (elle comprise) ; null : rien à mettre en avant. */
  lies: Set<string> | null;
  survoler: (code: string | null) => void;
  /** UE obligatoires que chaque UE prépare. */
  utiles: Map<string, string[]>;
}

const Noeud: React.FC<{ code: string; clos: boolean; survol: Survol }> = ({ code, clos, survol: { lies, survoler, utiles } }) => {
  const { ue, ctx, etat, ouvrirFiche } = useApp();
  const u = ue(code);
  const e = etatNoeud(ctx, code);
  const note = etat.progression[code]?.note;
  const superflue = clos && (e === 'disponible' || e === 'verrouillee');
  const libelleEtat = superflue ? 'Non nécessaire' : LIBELLES_ETAT[e];
  const manquants = e === 'verrouillee' && !superflue ? prerequisManquants(ctx, code) : [];
  const prepare = e === 'validee' || superflue ? [] : utiles.get(code) ?? [];
  return (
    <button
      type="button"
      className="noeud"
      data-etat={superflue ? 'superflue' : e}
      data-noeud={code}
      data-lie={lies?.has(code) || undefined}
      onClick={() => ouvrirFiche(code)}
      onMouseEnter={() => survoler(code)}
      onMouseLeave={() => survoler(null)}
      onFocus={() => survoler(code)}
      onBlur={() => survoler(null)}
      title={`${code} — ${u.nom} (${libelleEtat})`}
      aria-label={`${code}, ${u.nom}, ${libelleEtat}`}
    >
      <span className="noeud__haut">
        <span className="code-ue">{code}</span>
        <span className="noeud__ects">
          {typeof note === 'number' ? <strong>{note}/20</strong> : u.ects ? `${u.ects} ECTS` : ''}
          {!superflue && SYMBOLE[e] && <span className="noeud__symbole" aria-hidden="true">{SYMBOLE[e]}</span>}
        </span>
      </span>
      <span className="noeud__nom">{u.nom}</span>
      {manquants.length > 0 && <span className="noeud__prerequis">Après {manquants.map(libellePrerequis).join(', ')}</span>}
      {prepare.length > 0 && <span className="noeud__prepare">Prépare {prepare.join(', ')}</span>}
    </button>
  );
};

const ListeUE: React.FC<{ codes: string[]; clos: boolean; survol: Survol }> = ({ codes, clos, survol }) => {
  const { ctx } = useApp();
  const [tout, setTout] = useState(false);
  const longue = codes.length > LISTE_LONGUE;
  let visibles = codes;
  if (longue && !tout) {
    const suivies = codes.filter(c => !['disponible', 'verrouillee'].includes(etatNoeud(ctx, c)));
    const autres = codes.filter(c => !suivies.includes(c)).slice(0, Math.max(0, LISTE_REPLIEE - suivies.length));
    visibles = codes.filter(c => suivies.includes(c) || autres.includes(c));
  }
  return (
    <>
      <div className="bloc__noeuds">
        {visibles.map(c => <Noeud key={c} code={c} clos={clos} survol={survol} />)}
      </div>
      {longue && (tout || visibles.length < codes.length) && (
        <button type="button" className="bloc__plus" aria-expanded={tout} onClick={() => setTout(!tout)}>
          {tout ? 'Réduire la liste' : `Voir les ${codes.length} UE`}
        </button>
      )}
    </>
  );
};

/** Avancement d'un groupe en clair : « ✓ Terminé », « 6/18 ECTS »… */
const Avancement: React.FC<{ g: EvaluationGroupe; nonRetenu: boolean; domaine: boolean }> = ({ g, nonRetenu, domaine }) => {
  const { ctx } = useApp();
  if (nonRetenu) return <span className="bloc__etat">Non nécessaire</span>;
  const codes = g.groupe.ues ?? [];
  const validees = codes.filter(c => estValidee(ctx, c)).length;
  // Domaine d'un choix « N UE dans M domaines » : il n'a pas de quota propre.
  if (domaine) return validees > 0 ? <span className="bloc__etat bloc__etat--complet">✓ {validees} UE</span> : null;
  const regle = g.groupe.regle;
  const couverts = (g.sousGroupes ?? []).filter(s => s.valides > 0).length;
  return (
    <span className={`bloc__etat${g.complet ? ' bloc__etat--complet' : ''}`}>
      {g.complet && '✓ '}
      {regle && `${Math.min(couverts, regle.domaines)}/${regle.domaines} domaines · `}
      {g.requis > 0 ? `${g.valides}/${g.requis} ECTS` : `${validees}/${codes.length} UE`}
    </span>
  );
};

const Groupe: React.FC<{ g: EvaluationGroupe; survol: Survol; imbrique?: boolean; domaine?: boolean }> = ({ g, survol, imbrique = false, domaine = false }) => {
  const nonRetenu = imbrique && g.clos && g.valides === 0 && g.enCours === 0;
  const Titre = imbrique ? 'h4' : 'h3';
  return (
    <div className="bloc" data-imbrique={imbrique} data-non-retenu={nonRetenu}>
      <div className="bloc__entete">
        <Titre className="bloc__titre" title={g.groupe.libelle || undefined}>{titreGroupe(g.groupe)}</Titre>
        <Avancement g={g} nonRetenu={nonRetenu} domaine={domaine} />
      </div>
      {g.sousGroupes ? (
        <div className="bloc__sous">
          {g.sousGroupes.map((s, i) => <Groupe key={i} g={s} survol={survol} imbrique domaine={!!g.groupe.regle} />)}
        </div>
      ) : (
        <ListeUE codes={g.groupe.ues ?? []} clos={g.clos} survol={survol} />
      )}
    </div>
  );
};

const Segment: React.FC<{ ev: EvaluationDiplome; s: EvaluationSegment; survol: Survol }> = ({ ev, s, survol }) => {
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
      {s.groupes.map((g, i) => <Groupe key={`${s.choisie}-${i}`} g={g} survol={survol} />)}
    </div>
  );
};

/** Une année, repliable ; celles déjà terminées à l'ouverture de la page sont repliées. */
const Annee: React.FC<{ ev: EvaluationDiplome; a: EvaluationAnnee; survol: Survol }> = ({ ev, a, survol }) => {
  const [ouverte, setOuverte] = useState(!a.complet);
  return (
    <section className="arbre__annee" aria-label={a.nom}>
      <h2>
        <button type="button" className="arbre__annee-entete" aria-expanded={ouverte} onClick={() => setOuverte(!ouverte)}>
          <span className="arbre__chevron" aria-hidden="true">{ouverte ? '▾' : '▸'}</span>
          <span>{titreAnnee(a.nom)}</span>
          <span className={`bloc__etat${a.complet ? ' bloc__etat--complet' : ''}`}>{a.complet && '✓ '}{a.valides}/{a.requis} ECTS</span>
        </button>
      </h2>
      <BarreProgression valides={a.valides} enCours={a.enCours} total={a.requis} taille="fine" libelle={a.nom} />
      {ouverte && a.segments.map(s => <Segment key={s.cle} ev={ev} s={s} survol={survol} />)}
    </section>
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
          if (rect.left >= rp.right - 4 && rect.top < rp.bottom) {
            // Même rangée : courbe horizontale du bord droit au bord gauche.
            const x1 = rp.right - base.left;
            const y1 = rp.top + rp.height / 2 - base.top;
            const x2 = rect.left - base.left;
            const y2 = rect.top + rect.height / 2 - base.top;
            const dx = Math.max(30, Math.abs(x2 - x1) / 2);
            d = `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`;
          } else {
            // Rangées différentes : courbe verticale entre les bords qui se font face.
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
  const [actif, survoler] = useState<string | null>(null);
  const { ctx } = useApp();
  const liens = useLiens(conteneur, [ev]);
  const utiles = useMemo(() => utilePour(ctx, ev), [ctx, ev]);
  const survol = useMemo<Survol>(() => {
    const proches = liens.filter(l => l.de === actif || l.vers === actif);
    return { survoler, utiles, lies: proches.length ? new Set(proches.flatMap(l => [l.de, l.vers])) : null };
  }, [liens, actif, utiles]);

  return (
    <div className="arbre" ref={conteneur}>
      <svg className="arbre__liens" aria-hidden="true">
        <defs>
          <marker id="fleche" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="context-stroke" stroke="none" />
          </marker>
        </defs>
        {liens.filter(l => l.de === actif || l.vers === actif).map(l => (
          <path key={`${l.de}-${l.vers}`} className="arbre__lien" d={l.d} markerEnd="url(#fleche)" data-valide={etatNoeud(ctx, l.de) === 'validee'} />
        ))}
      </svg>
      {ev.annees.map((a, i) => <Annee key={i} ev={ev} a={a} survol={survol} />)}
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
              <span><i data-etat="superflue" />Non nécessaire</span>
            </div>
            <span className="discret">Survolez une UE pour voir ses liens de prérequis.</span>
          </div>
          <VueProgramme key={ev.diplome.code} ev={ev} />
        </>
      )}
    </>
  );
};

export default Arbre;
