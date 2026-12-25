import { useMemo, useState } from 'react';
import { lienVue, useApp } from '../contexte';
import {
  estValidee, etatNoeud, libellePrerequis, prerequisManquants, utilePour, type EvaluationDiplome, type EvaluationGroupe, type EvaluationSegment,
} from '../domain/arbre';
import { titreAnnee, titreGroupe } from '../domain/programme';
import { BarreProgression, LigneUE, Repli } from '../components/communs';
import AlertesCatalogue from '../components/AlertesCatalogue';

/** En dessous, les options d'un choix sont montrées d'emblée. */
const CHOIX_COURT = 3;

type Utiles = Map<string, string[]>;

const Ligne: React.FC<{ code: string; utiles: Utiles; domaine?: string; superflue?: boolean }> = ({ code, utiles, domaine, superflue }) => {
  const { ctx } = useApp();
  const e = etatNoeud(ctx, code);
  const infos: string[] = [];
  if (domaine) infos.push(domaine);
  if (e === 'verrouillee' && !superflue) infos.push(`après ${prerequisManquants(ctx, code).map(libellePrerequis).join(', ')}`);
  if (e !== 'validee' && !superflue && utiles.has(code)) infos.push(`prépare ${utiles.get(code)!.join(', ')}`);
  return <LigneUE code={code} superflue={superflue} detail={infos.join(' · ')} />;
};

/** Choix : seules les UE retenues sont visibles ; les autres options restent à un clic. */
const Choix: React.FC<{ g: EvaluationGroupe; utiles: Utiles }> = ({ g, utiles }) => {
  const { ctx } = useApp();
  const [tout, setTout] = useState(false);
  const listes = g.sousGroupes?.map(s => ({ titre: titreGroupe(s.groupe), clos: s.clos, ues: s.groupe.ues ?? [] }))
    ?? [{ titre: '', clos: g.clos, ues: g.groupe.ues ?? [] }];
  const suivie = (c: string) => !['disponible', 'verrouillee'].includes(etatNoeud(ctx, c));
  const retenues = listes.flatMap(l => l.ues.filter(suivie).map(code => ({ code, domaine: l.titre })));
  const options = listes.map(l => ({ ...l, ues: l.ues.filter(c => !suivie(c)) })).filter(l => l.ues.length > 0);
  const nombre = options.reduce((n, l) => n + l.ues.length, 0);
  const dEmblee = !g.clos && retenues.length === 0 && nombre <= CHOIX_COURT;
  return (
    <>
      {retenues.map(({ code, domaine }) => <Ligne key={code} code={code} domaine={domaine} utiles={utiles} />)}
      {nombre > 0 && !dEmblee && (
        <button type="button" className="lien lien--options" aria-expanded={tout} onClick={() => setTout(!tout)}>
          {tout ? 'Masquer les autres UE' : g.clos ? `Voir les ${nombre} UE non nécessaires` : `Choisir parmi ${nombre} UE`}
        </button>
      )}
      {(tout || dEmblee) && options.map((l, i) => (
        <div key={i} className="options">
          {l.titre && <h4>{l.titre}</h4>}
          {l.ues.map(c => <Ligne key={c} code={c} utiles={utiles} superflue={l.clos} />)}
        </div>
      ))}
    </>
  );
};

const Groupe: React.FC<{ g: EvaluationGroupe; utiles: Utiles }> = ({ g, utiles }) => {
  const { ctx } = useApp();
  const codes = g.groupe.ues ?? [];
  const { regle } = g.groupe;
  const couverts = (g.sousGroupes ?? []).filter(s => s.valides > 0).length;
  const avancement = g.requis > 0 ? `${g.valides}/${g.requis} ECTS` : `${codes.filter(c => estValidee(ctx, c)).length}/${codes.length} UE`;
  return (
    <Repli
      niveau={3}
      titre={titreGroupe(g.groupe)}
      ouvert={!g.complet}
      etat={g.complet ? <span className="fini">Terminé</span> : <>{regle && `${Math.min(couverts, regle.domaines)}/${regle.domaines} domaines · `}{avancement}</>}
    >
      {g.groupe.type === 'choix' ? <Choix g={g} utiles={utiles} /> : codes.map(c => <Ligne key={c} code={c} utiles={utiles} />)}
    </Repli>
  );
};

const Segment: React.FC<{ ev: EvaluationDiplome; s: EvaluationSegment; utiles: Utiles }> = ({ ev, s, utiles }) => {
  const { etat, donnees } = useApp();
  const choisir = (index: number) => {
    const parcours = { ...(etat.profil.parcours ?? {}) };
    parcours[ev.diplome.code] = { ...(parcours[ev.diplome.code] ?? {}), [s.cle]: index };
    donnees.majProfil({ parcours });
  };
  return (
    <>
      {s.alternatives.length > 1 && (
        <select className="champ" aria-label="Parcours suivi" value={s.choisie} onChange={e => choisir(Number(e.target.value))}>
          {s.alternatives.map((a, i) => <option key={i} value={i}>{a.libelle || `Option ${i + 1}`}</option>)}
        </select>
      )}
      {s.groupes.map((g, i) => <Groupe key={`${s.choisie}-${i}`} g={g} utiles={utiles} />)}
    </>
  );
};

const Programme: React.FC<{ ev: EvaluationDiplome }> = ({ ev }) => {
  const { ctx, evaluations } = useApp();
  const utiles = useMemo(() => utilePour(ctx, ev), [ctx, ev]);
  const [enTete, parcours] = ev.diplome.intitule.split(/\s+parcours\s+/i);
  const actuelle = ev.annees.findIndex(a => !a.complet);
  // Une UE d'un autre diplôme visé s'affiche là-bas ; hors de tout diplôme, elle reste visible ici.
  const enCours = Object.values(ctx.progression).filter(e => e.statut === 'in_progress').map(e => e.code)
    .filter(c => ev.ues.includes(c) || !evaluations.some(x => x.ues.includes(c)));
  return (
    <>
      <div className="entete-vue">
        <div>
          <h1>{parcours ?? enTete}</h1>
          {parcours && <p>{enTete}</p>}
        </div>
        <p className="total"><strong>{ev.valides}</strong> / {ev.requis} ECTS</p>
      </div>
      <BarreProgression valides={ev.valides} enCours={ev.enCours} total={ev.requis} libelle="Avancement du diplôme" />

      {enCours.length > 0 && (
        <section className="en-cours">
          <h2>En cours</h2>
          {enCours.map(c => <LigneUE key={c} code={c} />)}
        </section>
      )}

      {ev.annees.map((a, i) => (
        <Repli
          key={i}
          niveau={2}
          titre={titreAnnee(a.nom)}
          ouvert={i === actuelle}
          etat={a.complet ? <span className="fini">Terminée</span> : `${a.valides}/${a.requis} ECTS`}
        >
          {a.segments.map(s => <Segment key={s.cle} ev={ev} s={s} utiles={utiles} />)}
        </Repli>
      ))}
    </>
  );
};

/** Accueil : où en est le diplôme, ce qui est en cours et ce qu'il reste à valider. */
const Parcours: React.FC = () => {
  const { evaluations, ctx } = useApp();
  // À l'ouverture : le diplôme qui a des UE en cours, sinon le premier inachevé.
  const [index, setIndex] = useState(() => {
    const actif = evaluations.findIndex(ev => ev.ues.some(c => ctx.progression[c]?.statut === 'in_progress'));
    return Math.max(0, actif >= 0 ? actif : evaluations.findIndex(ev => !ev.complet));
  });
  const ev = evaluations[Math.min(index, evaluations.length - 1)];
  return (
    <>
      <AlertesCatalogue />
      {evaluations.length > 1 && (
        <select className="champ choix-parcours" aria-label="Diplôme affiché" value={index} onChange={e => setIndex(Number(e.target.value))}>
          {evaluations.map((e, i) => <option key={e.diplome.code} value={i}>{e.diplome.intitule}</option>)}
        </select>
      )}
      {ev ? <Programme key={ev.diplome.code} ev={ev} /> : (
        <div className="vide">
          <h1>Quel diplôme préparez-vous ?</h1>
          <a className="bouton bouton--principal" href={lienVue('reglages')}>Choisir mon diplôme</a>
        </div>
      )}
    </>
  );
};

export default Parcours;
