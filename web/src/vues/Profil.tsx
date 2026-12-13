import { useMemo } from 'react';
import { lienVue, useApp } from '../contexte';
import {
  BADGES, seuilNiveau, titreNiveau, XP_ANNEE_COMPLETE, XP_DIPLOME_COMPLET, XP_GROUPE_COMPLET, XP_PAR_ECTS, XP_UE_COMMENCEE,
} from '../domain/gamification';
import { BarreProgression } from '../components/communs';

const Profil: React.FC = () => {
  const { etat, catalogue, evaluations, xp, niveau, serie, jeu } = useApp();
  const ctxBadges = useMemo(() => ({
    progression: etat.progression,
    ues: catalogue.ues,
    evenements: etat.evenements,
    evaluations,
    diplomesVises: etat.profil.diplomes ?? [],
  }), [etat, catalogue.ues, evaluations]);

  if (!jeu) {
    return (
      <div className="carte vide">
        <span className="icone">🎯</span>
        La gamification est en mode discret.
        <div><a className="bouton" href={lienVue('reglages')}>Changer dans les réglages</a></div>
      </div>
    );
  }

  const obtenus = BADGES.filter(b => etat.badges[b.id]);
  const prochainTitre = [5, 8, 11, 15, 20, 25, 30].find(n => n > niveau.niveau);

  return (
    <>
      <div className="entete-vue">
        <div>
          <h1>Profil</h1>
          <p>Votre progression, version jeu.</p>
        </div>
      </div>

      <div className="grille grille--2" style={{ marginBottom: '1rem' }}>
        <section className="carte carte--accent niveau-carte">
          <div className="carte__titre"><span>Niveau</span><span>{xp.total} XP</span></div>
          <div className="niveau-carte__ligne">
            <div className="medaille" aria-hidden="true">{niveau.niveau}</div>
            <div style={{ flex: 1 }}>
              <h2 style={{ fontSize: '1.5rem' }}>{niveau.titre}</h2>
              <p className="discret">
                {niveau.suivant - niveau.xp} XP avant le niveau {niveau.niveau + 1}
                {prochainTitre && ` · « ${titreNiveau(prochainTitre)} » au niveau ${prochainTitre} (${seuilNiveau(prochainTitre)} XP)`}
              </p>
            </div>
          </div>
          <BarreProgression valides={niveau.xp - niveau.debut} total={niveau.suivant - niveau.debut} taille="epaisse" libelle="Progression du niveau" />
        </section>

        <section className="carte">
          <div className="carte__titre">Régularité</div>
          <div style={{ display: 'flex', gap: '2rem', flexWrap: 'wrap' }}>
            <div>
              <div className="kpi__valeur">🔥 {serie.actuelle}</div>
              <div className="kpi__libelle">semaine{serie.actuelle > 1 ? 's' : ''} d'activité d'affilée</div>
            </div>
            <div>
              <div className="kpi__valeur">{serie.record}</div>
              <div className="kpi__libelle">record</div>
            </div>
          </div>
          <p className="discret" style={{ marginTop: '0.75rem' }}>
            Chaque semaine où vous commencez, validez ou notez une UE prolonge la série.
          </p>
        </section>
      </div>

      <section className="carte" style={{ marginBottom: '1rem' }}>
        <div className="carte__titre"><span>Badges</span><span>{obtenus.length} / {BADGES.length}</span></div>
        <div className="badges">
          {BADGES.map(b => {
            const le = etat.badges[b.id];
            const [v, objectif] = b.avancement(ctxBadges);
            return (
              <div key={b.id} className="badge" data-obtenu={!!le} title={b.description}>
                <span className="badge__icone" aria-hidden="true">{b.icone}</span>
                <strong>{b.nom}</strong>
                <span className="discret">{b.description}</span>
                {le ? (
                  <span className="puce puce--validee">obtenu le {new Date(le).toLocaleDateString('fr-FR')}</span>
                ) : objectif > 1 ? (
                  <>
                    <BarreProgression valides={v} total={objectif} taille="fine" libelle={b.nom} />
                    <span className="discret">{v} / {objectif}</span>
                  </>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      <section className="carte">
        <div className="carte__titre">D'où vient votre XP</div>
        <table className="tableau-xp">
          <tbody>
            <tr><td>UE validées <span className="discret">({XP_PAR_ECTS} XP par ECTS, ×1,25 dès 14/20, ×1,5 dès 16/20)</span></td><td>{xp.ues}</td></tr>
            <tr><td>UE commencées <span className="discret">({XP_UE_COMMENCEE} XP chacune)</span></td><td>{xp.commencees}</td></tr>
            <tr><td>Blocs complétés <span className="discret">({XP_GROUPE_COMPLET} XP)</span></td><td>{xp.groupes}</td></tr>
            <tr><td>Années complétées <span className="discret">({XP_ANNEE_COMPLETE} XP)</span></td><td>{xp.annees}</td></tr>
            <tr><td>Diplômes complétés <span className="discret">({XP_DIPLOME_COMPLET} XP)</span></td><td>{xp.diplomes}</td></tr>
            <tr><th>Total</th><th>{xp.total} XP</th></tr>
          </tbody>
        </table>
      </section>
    </>
  );
};

export default Profil;
