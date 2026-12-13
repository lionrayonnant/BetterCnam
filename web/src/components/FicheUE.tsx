import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../contexte';
import { chargerDetails } from '../store';
import { listeSemestres } from '../domain/semestres';
import { libellePrerequis, prerequisCites, prerequisManquants } from '../domain/arbre';
import type { DetailsUE } from '../types';
import Icone from './Icone';
import { LigneUE, PuceEcts, PuceEtat, SelecteurStatut } from './communs';

const FicheUE: React.FC<{ code: string }> = ({ code }) => {
  const { ue, etat, ctx, catalogue, donnees, fermerFiche } = useApp();
  const u = ue(code);
  const entree = etat.progression[code];
  const statut = entree?.statut ?? 'not_selected';
  const [details, setDetails] = useState<DetailsUE | null>(null);
  const semestres = useMemo(() => listeSemestres(), []);

  useEffect(() => {
    let actif = true;
    chargerDetails().then(d => actif && setDetails(d[code] ?? {}));
    return () => {
      actif = false;
    };
  }, [code]);

  useEffect(() => {
    const touche = (e: KeyboardEvent) => e.key === 'Escape' && fermerFiche();
    window.addEventListener('keydown', touche);
    return () => window.removeEventListener('keydown', touche);
  }, [fermerFiche]);

  const prerequis = prerequisCites(ctx, code);
  const manquants = prerequisManquants(ctx, code);
  const diplomes = (u.diplomes ?? []).map(d => catalogue.diplomes[d]).filter(Boolean);
  const vises = new Set(etat.profil.diplomes ?? []);
  const maj = (champs: Parameters<typeof donnees.majUE>[1]) => donnees.majUE(u, champs);

  return (
    <>
      <div className="voile" onClick={fermerFiche} />
      <aside className="panneau" role="dialog" aria-modal="true" aria-labelledby="fiche-titre">
        <div className="panneau__entete">
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="ligne-ue__meta" style={{ marginBottom: '0.35rem' }}>
              <span className="code-ue">{code}</span>
              <PuceEcts ects={u.ects} />
              <PuceEtat code={code} />
            </div>
            <h2 id="fiche-titre">{u.nom}</h2>
          </div>
          <button className="bouton bouton--icone" onClick={fermerFiche} aria-label="Fermer" autoFocus>
            <Icone nom="fermer" />
          </button>
        </div>

        <div className="panneau__corps">
          <section>
            <h3>Mon suivi</h3>
            <SelecteurStatut code={code} />
            {manquants.length > 0 && statut === 'not_selected' && (
              <p className="discret" style={{ marginTop: '0.5rem' }}>
                <Icone nom="cadenas" taille={14} /> Prérequis non validés : {manquants.map(libellePrerequis).join(', ')}
              </p>
            )}
          </section>

          {statut !== 'not_selected' && (
            <section className="ligne-champs">
              {statut === 'completed' && (
                <div>
                  <label className="etiquette" htmlFor="fiche-note">Note /20</label>
                  <input
                    id="fiche-note"
                    className="champ"
                    type="number"
                    min={0}
                    max={20}
                    step={0.25}
                    value={entree?.note ?? ''}
                    onChange={e => maj({ note: e.target.value === '' ? null : Math.min(20, Math.max(0, Number(e.target.value))) })}
                  />
                </div>
              )}
              <div>
                <label className="etiquette" htmlFor="fiche-semestre">Semestre</label>
                <select id="fiche-semestre" className="champ" value={entree?.semestre ?? ''} onChange={e => maj({ semestre: e.target.value })}>
                  <option value="">—</option>
                  {semestres.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            </section>
          )}

          {statut !== 'not_selected' && (
            <section>
              <label className="etiquette" htmlFor="fiche-commentaire">
                {statut === 'completed' ? 'Mon avis' : 'Mes notes'}
              </label>
              <textarea
                id="fiche-commentaire"
                className="champ"
                value={entree?.commentaire ?? ''}
                placeholder={statut === 'completed' ? "Ce que j'ai pensé de l'UE…" : 'Où en suis-je, à quoi penser…'}
                onChange={e => maj({ commentaire: e.target.value })}
              />
            </section>
          )}

          <section className="ligne-ue__meta">
            {u.nature && <span className="puce">{u.nature}</span>}
            {u.duree && <span className="puce">{u.duree}</span>}
            {u.departement && <span className="puce">{u.departement}</span>}
          </section>

          {prerequis.length > 0 && (
            <section>
              <h3>UE prérequises</h3>
              <div className="liste-ue">
                {prerequis.map(p => <LigneUE key={p} code={p} sansStatut />)}
              </div>
            </section>
          )}

          {details === null ? (
            <p className="discret">Chargement de la fiche…</p>
          ) : (
            <>
              {details.prerequis && (
                <section>
                  <h3>Prérequis</h3>
                  <p className="texte-long">{details.prerequis}</p>
                </section>
              )}
              {details.objectifs && (
                <section>
                  <h3>Objectifs</h3>
                  <p className="texte-long">{details.objectifs}</p>
                </section>
              )}
              {details.competences && details.competences.length > 0 && (
                <section>
                  <h3>Compétences visées</h3>
                  <ul className="texte-long" style={{ paddingLeft: '1.1rem', margin: 0 }}>
                    {details.competences.map((c, i) => <li key={i}>{c}</li>)}
                  </ul>
                </section>
              )}
            </>
          )}

          {u.thematiques && u.thematiques.length > 0 && (
            <section>
              <h3>Thématiques</h3>
              <div className="ligne-ue__meta">
                {u.thematiques.map(t => <span key={t} className="puce">{t}</span>)}
              </div>
            </section>
          )}

          {diplomes.length > 0 && (
            <section>
              <h3>Diplômes contenant cette UE</h3>
              <ul style={{ paddingLeft: '1.1rem', margin: 0 }}>
                {diplomes.map(d => (
                  <li key={d.code} style={{ marginBottom: '0.25rem' }}>
                    {d.intitule} {vises.has(d.code) && <span className="puce puce--validee">visé</span>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <a className="bouton" href={u.url ?? `https://www.cnam.fr/cnam/formation/${code}/0`} target="_blank" rel="noreferrer">
            Voir la fiche sur cnam.fr <Icone nom="externe" taille={15} />
          </a>
        </div>
      </aside>
    </>
  );
};

export default FicheUE;
