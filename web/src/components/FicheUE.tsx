import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../contexte';
import { chargerDetails } from '../store';
import { listeSemestres } from '../domain/semestres';
import { libellePrerequis, prerequisCites, prerequisManquants } from '../domain/arbre';
import { estStatutValide, type DetailsUE } from '../types';
import Icone from './Icone';
import { LigneUE, PuceEcts, PuceOrigine, SelecteurStatut } from './communs';
import FormulaireUEPerso from './FormulaireUEPerso';

const FicheUE: React.FC<{ code: string }> = ({ code }) => {
  const { ue, etat, ctx, catalogue, donnees, fermerFiche } = useApp();
  const u = ue(code);
  const entree = etat.progression[code];
  const statut = entree?.statut ?? 'not_selected';
  const [details, setDetails] = useState<DetailsUE | null>(null);
  const semestres = useMemo(() => listeSemestres(), []);
  const panneau = useRef<HTMLElement>(null);
  const [edition, setEdition] = useState(false);

  // Le focus va au panneau (et non au bouton Fermer, qui s'afficherait comme sélectionné).
  useEffect(() => panneau.current?.focus(), []);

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
  const ajournements = etat.evenements
    .filter(e => e.type === 'statut' && e.code === code && e.donnees.vers === 'failed')
    .map(e => e.creeLe);
  const maj = (champs: Parameters<typeof donnees.majUE>[1]) => donnees.majUE(u, champs);
  const enCatalogue = !!catalogue.ues[code] && !u.perso;
  const surCnam = !u.retiree && (enCatalogue || !!u.incomplet);

  const supprimerPerso = () => {
    const suivie = statut !== 'not_selected';
    if (!window.confirm(suivie
      ? `Supprimer la définition de ${code} ? Votre suivi (statut, note, avis) est conservé.`
      : `Supprimer l'UE personnelle ${code} ?`)) return;
    const { [code]: _, ...reste } = etat.profil.uesPerso ?? {};
    donnees.majProfil({ uesPerso: reste });
    if (!suivie && !u.retiree && !u.incomplet) fermerFiche();
  };

  return (
    <>
      <div className="voile" onClick={fermerFiche} />
      <aside className="panneau" role="dialog" aria-modal="true" aria-labelledby="fiche-titre" tabIndex={-1} ref={panneau}>
        <div className="panneau__entete">
          <div className="panneau__titre">
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="ligne-ue__meta" style={{ marginBottom: '0.35rem' }}>
                <span className="code-ue">{code}</span>
                <PuceEcts ects={u.ects} />
                <PuceOrigine code={code} />
              </div>
              <h2 id="fiche-titre">{u.nom}</h2>
            </div>
            <button className="bouton bouton--icone" onClick={fermerFiche} aria-label="Fermer (Échap)" title="Fermer (Échap)">
              <Icone nom="fermer" />
            </button>
          </div>
          <SelecteurStatut code={code} etendu />
          {manquants.length > 0 && !estStatutValide(statut) && (
            <p className="alerte-prerequis">
              <Icone nom="cadenas" taille={14} /> Prérequis non validés : {manquants.map(libellePrerequis).join(', ')}
            </p>
          )}
        </div>

        <div className="panneau__corps">
          {(u.perso || u.retiree || u.incomplet || !catalogue.ues[code]) && (
            <section className="message message--info">
              {u.retiree
                ? <>Cette UE ne figure plus au catalogue du Cnam{u.vueLe ? ` (présente au moins jusqu'au ${new Date(u.vueLe).toLocaleDateString('fr-FR')})` : ''}. Vous pouvez toujours la suivre.</>
                : u.perso
                  ? <>UE personnelle : ajoutée par vous{u.incomplet ? ', en complément de la fiche Cnam' : ''}.</>
                  : u.incomplet
                    ? <>Le Cnam ne publie pas de fiche détaillée pour cette UE.</>
                    : <>Cette UE n'est plus connue du catalogue.</>}
              {!edition && (
                <div className="actions">
                  <button type="button" className="bouton bouton--petit" onClick={() => setEdition(true)}>
                    {u.perso ? 'Modifier' : 'Compléter (intitulé, ECTS)'}
                  </button>
                  {u.perso && (
                    <button type="button" className="bouton bouton--petit bouton--danger" onClick={supprimerPerso}>
                      <Icone nom="corbeille" taille={14} /> Supprimer
                    </button>
                  )}
                </div>
              )}
            </section>
          )}
          {edition && (
            <section>
              <FormulaireUEPerso code={code} onFermer={() => setEdition(false)} />
            </section>
          )}

          {statut !== 'not_selected' && (
            <section className="ligne-champs">
              {(statut === 'completed' || statut === 'failed') && (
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

          {ajournements.length > 0 && (
            <p className="discret">
              ↻ Ajournée {ajournements.length === 1 ? 'une fois' : `${ajournements.length} fois`}
              {' '}({ajournements.map(d => new Date(d).toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' })).join(', ')})
              {statut === 'failed' && ' · passez-la en « À faire » pour la replanifier'}
            </p>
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
                {prerequis.map(p => <LigneUE key={p} code={p} action="aucune" />)}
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

          {surCnam && (
            <a className="bouton" href={u.url ?? `https://www.cnam.fr/cnam/formation/${code}/0`} target="_blank" rel="noreferrer">
              Voir la fiche sur cnam.fr <Icone nom="externe" taille={15} />
            </a>
          )}
        </div>
      </aside>
    </>
  );
};

export default FicheUE;
