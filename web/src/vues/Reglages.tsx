import { useMemo, useRef, useState } from 'react';
import { lienVue, useApp } from '../contexte';
import { api } from '../api';
import { anneeEntree, titreAnnee } from '../domain/programme';
import Icone from '../components/Icone';
import type { Profil } from '../types';

const normaliser = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

const ChoixDiplomes: React.FC = () => {
  const { catalogue, etat, evaluations, donnees } = useApp();
  const [recherche, setRecherche] = useState('');
  const vises = etat.profil.diplomes ?? [];

  const resultats = useMemo(() => {
    const mots = normaliser(recherche.trim()).split(/\s+/).filter(Boolean);
    if (mots.length === 0) return [];
    return Object.values(catalogue.diplomes)
      .filter(d => !vises.includes(d.code))
      .filter(d => {
        const t = normaliser(`${d.code} ${d.intitule} ${d.nature}`);
        return mots.every(m => t.includes(m));
      })
      .slice(0, 25);
  }, [catalogue.diplomes, recherche, vises]);

  const definir = (diplomes: string[]) => donnees.majProfil({ diplomes });
  const choisirParcours = (diplome: string, cle: string, index: number | null) => {
    const parcours = { ...(etat.profil.parcours ?? {}) };
    const choix = { ...(parcours[diplome] ?? {}) };
    if (index === null) delete choix[cle];
    else choix[cle] = index;
    parcours[diplome] = choix;
    donnees.majProfil({ parcours });
  };

  if (Object.keys(catalogue.diplomes).length === 0) {
    return <p className="discret">Le catalogue des diplômes n'est pas installé : lancez <code>npm run update-data</code> sur le serveur.</p>;
  }

  return (
    <>
      {evaluations.map(ev => (
        <div key={ev.diplome.code} style={{ marginBottom: '1.25rem' }}>
          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start' }}>
            <div style={{ flex: 1 }}>
              <strong>{ev.diplome.intitule}</strong>
              <div className="discret">{ev.diplome.code} · {ev.diplome.nature}{ev.diplome.ects ? ` · ${ev.diplome.ects} ECTS` : ''}</div>
            </div>
            <a className="bouton bouton--petit" href={ev.diplome.url} target="_blank" rel="noreferrer" aria-label="Fiche sur cnam.fr">
              <Icone nom="externe" taille={14} />
            </a>
            <button className="bouton bouton--petit bouton--danger" onClick={() => definir(vises.filter(v => v !== ev.diplome.code))}>
              Retirer
            </button>
          </div>
          {ev.diplome.annees.length > 1 && (
            <div style={{ marginTop: '0.75rem' }}>
              <label className="etiquette" htmlFor={`entree-${ev.diplome.code}`}>Je suis entré(e) en</label>
              <select
                id={`entree-${ev.diplome.code}`}
                className="champ"
                value={anneeEntree(ev.diplome.code, etat.profil.entrees)}
                onChange={e => donnees.majProfil({ entrees: { ...etat.profil.entrees, [ev.diplome.code]: Number(e.target.value) } })}
              >
                {ev.diplome.annees.map((a, i) => <option key={i} value={i}>{titreAnnee(a.nom)}</option>)}
              </select>
            </div>
          )}
          {ev.annees.flatMap(a => a.segments.filter(s => s.alternatives.length > 1).map(s => (
            <div key={s.cle} style={{ marginTop: '0.75rem' }}>
              <label className="etiquette" htmlFor={`parcours-${ev.diplome.code}-${s.cle}`}>{a.nom} — parcours suivi</label>
              <select
                id={`parcours-${ev.diplome.code}-${s.cle}`}
                className="champ"
                value={s.choixExplicite ? s.choisie : ''}
                onChange={e => choisirParcours(ev.diplome.code, s.cle, e.target.value === '' ? null : Number(e.target.value))}
              >
                <option value="">Automatique (le plus avancé : {s.alternatives[s.choisie].libelle || `option ${s.choisie + 1}`})</option>
                {s.alternatives.map((alt, i) => <option key={i} value={i}>{alt.libelle || `Option ${i + 1}`}</option>)}
              </select>
            </div>
          )))}
        </div>
      ))}

      <label className="etiquette" htmlFor="recherche-diplome">{vises.length ? 'Ajouter un autre diplôme' : 'Rechercher votre diplôme'}</label>
      <input
        id="recherche-diplome"
        className="champ"
        type="search"
        value={recherche}
        placeholder="ex. licence informatique, master, titre RNCP, LG025…"
        onChange={e => setRecherche(e.target.value)}
      />
      {resultats.length > 0 && (
        <div className="choix-diplome" style={{ marginTop: '0.5rem' }}>
          {resultats.map(d => (
            <button key={d.code} type="button" onClick={() => { definir([...vises, d.code]); setRecherche(''); }}>
              <strong>{d.intitule}</strong>
              <div className="discret">{d.code} · {d.nature}{d.niveauSortie ? ` · ${d.niveauSortie}` : ''}</div>
            </button>
          ))}
        </div>
      )}
      {recherche.trim() && resultats.length === 0 && <p className="discret" style={{ marginTop: '0.5rem' }}>Aucun diplôme trouvé.</p>}
    </>
  );
};

const Donnees: React.FC = () => {
  const { etat, donnees } = useApp();
  const fichier = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ type: 'succes' | 'erreur'; texte: string } | null>(null);
  const nombre = Object.keys(etat.progression).length;

  const afficher = (type: 'succes' | 'erreur', texte: string) => {
    setMessage({ type, texte });
    setTimeout(() => setMessage(null), 5000);
  };

  const exporter = async () => {
    try {
      const contenu = await api.exporter();
      const url = URL.createObjectURL(new Blob([JSON.stringify(contenu, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `bettercnam-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      afficher('succes', 'Export téléchargé.');
    } catch {
      afficher('erreur', "Échec de l'export.");
    }
  };

  const importer = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      let contenu: unknown;
      try {
        contenu = JSON.parse(await f.text());
      } catch {
        throw new Error("Ce fichier n'est pas un JSON valide.");
      }
      if (nombre > 0 && !window.confirm(`Remplacer vos ${nombre} UE suivies par le contenu du fichier ?`)) return;
      const { ues } = await donnees.importer(contenu);
      afficher('succes', `${ues} UE importées.`);
    } catch (err) {
      afficher('erreur', err instanceof Error ? err.message : String(err));
    }
  };

  const effacer = async () => {
    if (!window.confirm('Supprimer définitivement toute votre progression, vos badges et votre historique ?')) return;
    await donnees.effacer();
    afficher('succes', 'Données supprimées.');
  };

  return (
    <>
      {message && <div className={`message message--${message.type}`}>{message.texte}</div>}
      <p className="discret" style={{ marginBottom: '0.75rem' }}>
        Vos données sont enregistrées sur votre serveur BetterCnam et partagées entre vos appareils.
        L'import accepte aussi les fichiers exportés par l'ancienne version.
      </p>
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        <button className="bouton" onClick={exporter} disabled={nombre === 0}><Icone nom="telecharger" taille={16} /> Exporter</button>
        <button className="bouton" onClick={() => fichier.current?.click()}><Icone nom="envoyer" taille={16} /> Importer</button>
        <button className="bouton bouton--danger" onClick={effacer} disabled={nombre === 0}><Icone nom="corbeille" taille={16} /> Tout effacer</button>
        <input ref={fichier} type="file" accept=".json,application/json" hidden onChange={importer} />
      </div>
    </>
  );
};

const THEMES: [NonNullable<Profil['theme']>, string][] = [['auto', 'Automatique'], ['clair', 'Clair'], ['sombre', 'Sombre']];

const JEU: [NonNullable<Profil['gamification']>, string][] = [['discrete', 'Discrète'], ['complete', 'Complète']];

const Reglages: React.FC = () => {
  const { etat, donnees, catalogueCnam: catalogue } = useApp();
  const retirees = Object.values(catalogue.ues).filter(u => u.retiree).length;
  const theme = etat.profil.theme ?? 'auto';
  const jeu = etat.profil.gamification ?? 'discrete';
  return (
    <>
      <div className="entete-vue">
        <div>
          <h1>Réglages</h1>
          <p>Objectifs, apparence et données.</p>
        </div>
      </div>
      <div className="grille grille--2" style={{ alignItems: 'start' }}>
        <section className="carte">
          <div className="carte__titre"><span>Diplômes visés</span><a href={lienVue('diplomes')}>Comparer →</a></div>
          <ChoixDiplomes />
        </section>
        <div className="grille">
          <section className="carte">
            <div className="carte__titre">Apparence</div>
            <div className="segmente" role="group" aria-label="Thème">
              {THEMES.map(([id, libelle]) => (
                <button key={id} type="button" aria-pressed={theme === id} onClick={() => donnees.majProfil({ theme: id })}>
                  {libelle}
                </button>
              ))}
            </div>
            <div className="etiquette" style={{ marginTop: '1rem' }} id="reglage-jeu">XP, niveaux et badges</div>
            <div className="segmente" role="group" aria-labelledby="reglage-jeu">
              {JEU.map(([id, libelle]) => (
                <button key={id} type="button" aria-pressed={jeu === id} onClick={() => donnees.majProfil({ gamification: id })}>
                  {libelle}
                </button>
              ))}
            </div>
            <p className="discret" style={{ marginTop: '0.5rem' }}>
              {jeu === 'discrete'
                ? 'Ni niveau, ni badge, ni notification : seule la progression vers le diplôme est affichée.'
                : 'Niveau dans l’en-tête, badges et notifications de progression.'}
            </p>
          </section>
          <section className="carte">
            <div className="carte__titre">Mes données</div>
            <Donnees />
          </section>
          <section className="carte">
            <div className="carte__titre">Catalogue</div>
            <p className="discret">
              {Object.keys(catalogue.ues).length - retirees} UE{retirees > 0 && ` (+ ${retirees} retirées)`} · {Object.keys(catalogue.diplomes).length} diplômes
              {catalogue.genereLe && ` · mis à jour le ${new Date(catalogue.genereLe).toLocaleDateString('fr-FR')}`}
            </p>
            <p className="discret">Source : catalogue public du Cnam, via CnamUEScrapper.</p>
          </section>
        </div>
      </div>
    </>
  );
};

export default Reglages;
