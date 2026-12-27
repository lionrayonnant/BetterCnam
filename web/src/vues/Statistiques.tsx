import { useApp } from '../contexte';
import { calculerStatistiquesNotes, moyennePonderee, somme, uesNotees } from '../domain/stats';
import { ordreSemestre } from '../domain/semestres';
import { EnTete } from '../components/communs';
import { estStatutValide } from '../types';

/** Libellé, note minimale (incluse) et maximale (exclue). */
const TRANCHES: [string, number, number][] = [
  ['< 10', 0, 10], ['10–11', 10, 12], ['12–13', 12, 14], ['14–15', 14, 16], ['16–17', 16, 18], ['18–20', 18, 21],
];

const Histogramme: React.FC<{ donnees: { libelle: string; valeur: number; couleur?: string; detail?: string }[]; unite?: string }> = ({ donnees, unite = '' }) => {
  const max = Math.max(1, ...donnees.map(d => d.valeur));
  return (
    <div className="histogramme" role="img" aria-label={donnees.map(d => `${d.libelle} : ${d.valeur}${unite}`).join(', ')}>
      {donnees.map(d => (
        <div key={d.libelle} className="histogramme__colonne" title={d.detail}>
          <span className="histogramme__valeur">{d.valeur > 0 ? `${d.valeur}${unite}` : ''}</span>
          <div className="histogramme__barre" style={{ height: `${(d.valeur / max) * 100}%`, background: d.couleur }} />
          <span className="histogramme__libelle">{d.libelle}</span>
        </div>
      ))}
    </div>
  );
};

const Statistiques: React.FC = () => {
  const { etat, ue } = useApp();
  const entrees = Object.values(etat.progression);
  const stats = calculerStatistiquesNotes(entrees);
  const ponderee = moyennePonderee(entrees, c => ue(c).ects);
  const notees = uesNotees(entrees);

  const parSemestre = new Map<string, { ects: number; notes: number[] }>();
  for (const e of entrees) {
    if (!estStatutValide(e.statut)) continue;
    const s = e.semestre || 'Non daté';
    const acc = parSemestre.get(s) ?? { ects: 0, notes: [] };
    acc.ects += ue(e.code).ects ?? 0;
    if (typeof e.note === 'number') acc.notes.push(e.note);
    parSemestre.set(s, acc);
  }
  const semestres = [...parSemestre.entries()].sort(([a], [b]) =>
    a === 'Non daté' ? -1 : b === 'Non daté' ? 1 : ordreSemestre(a) - ordreSemestre(b));

  const meilleures = [...notees].sort((a, b) => b.note - a.note).slice(0, 5);
  const s = stats.nombreNotes > 1 ? 's' : '';

  return (
    <>
      <EnTete titre="Statistiques" sousTitre={`${stats.nombreNotes} note${s} enregistrée${s}`} />

      {stats.nombreNotes === 0 ? (
        <div className="carte vide">
          <span className="icone">📊</span>
          Validez des UE et saisissez vos notes pour voir vos statistiques.
        </div>
      ) : (
        <>
          <div className="grille grille--kpi" style={{ marginBottom: '1rem' }}>
            {([
              ['Moyenne pondérée', ponderee],
              ['Moyenne simple', stats.moyenne],
              ['Médiane', stats.mediane],
              ['Meilleure note', stats.meilleureNote],
              ['Moins bonne note', stats.pireNote],
            ] as const).map(([libelle, valeur]) => (
              <div key={libelle} className="carte">
                <div className="kpi__valeur">{valeur ?? '—'}<small>/20</small></div>
                <div className="kpi__libelle">{libelle}</div>
              </div>
            ))}
          </div>

          <div className="grille grille--2">
            <div className="carte">
              <div className="carte__titre">Répartition des notes</div>
              <Histogramme
                donnees={TRANCHES.map(([libelle, min, max]) => ({
                  libelle,
                  couleur: max <= 10 ? 'var(--rouge)' : undefined,
                  valeur: notees.filter(e => e.note >= min && e.note < max).length,
                }))}
              />
            </div>

            <div className="carte">
              <div className="carte__titre">ECTS validés par semestre</div>
              {semestres.length === 0 ? <p className="vide">Aucune UE validée.</p> : (
                <Histogramme
                  donnees={semestres.map(([s, v]) => ({
                    libelle: s.replace(/^\d{2}(\d{2})-(\d{2})/, '$1-$2'),
                    valeur: v.ects,
                    detail: v.notes.length ? `${s} : moyenne ${(somme(v.notes) / v.notes.length).toFixed(2)}/20` : s,
                  }))}
                />
              )}
            </div>

            <div className="carte">
              <div className="carte__titre">Meilleures notes</div>
              <ol style={{ margin: 0, paddingLeft: '1.2rem', display: 'grid', gap: '0.4rem' }}>
                {meilleures.map(e => (
                  <li key={e.code}>
                    <strong>{e.note}/20</strong> · <span className="code-ue">{e.code}</span> <span className="discret">{ue(e.code).nom}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </>
      )}
    </>
  );
};

export default Statistiques;
