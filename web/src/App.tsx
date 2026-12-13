import { useMemo, useState } from 'react';
import ProgressionCard from './components/ProgressionCard';
import UECard from './components/UECard';
import SearchAndFilter from './components/SearchAndFilter';
import StatistiquesNotes from './components/StatistiquesNotes';
import GestionnaireDonnees from './components/GestionnaireDonnees';
import EcranConnexion from './components/EcranConnexion';
import BanniereMigration from './components/BanniereMigration';
import { useCatalogue, useDonnees } from './store';
import type { EntreeProgression, Filtres, Onglet, Progression } from './types';
import { calculerStatistiquesNotes } from './domain/stats';
import './App.css';

const calculerProgression = (entrees: EntreeProgression[]): Progression => {
  const suivies = entrees.filter(ue => ue.statut !== 'not_selected');
  const terminees = suivies.filter(ue => ue.statut === 'completed').length;
  return {
    totalUEs: suivies.length,
    uesTerminees: terminees,
    uesEnCours: suivies.filter(ue => ue.statut === 'in_progress').length,
    uesNonCommencees: suivies.filter(ue => ue.statut === 'to_do').length,
    pourcentageTermine: suivies.length > 0 ? (terminees / suivies.length) * 100 : 0,
  };
};

const tabIcons: Record<Onglet, string> = { avancement: '📋', statistiques: '📊', donnees: '💾' };

const App: React.FC = () => {
  const { catalogue, erreur: erreurCatalogue } = useCatalogue();
  const donnees = useDonnees();
  const { etat, erreur, majUE } = donnees;
  const [filtres, setFiltres] = useState<Filtres>({ statut: 'tous', recherche: '', afficherSelectionnees: true });
  const [ongletActif, setOngletActif] = useState<Onglet>('avancement');

  const progressionUtilisateur = etat?.progression ?? {};
  const entrees = Object.values(progressionUtilisateur);

  const uesFiltrees = useMemo(() => {
    if (!catalogue) return [];
    const recherche = filtres.recherche.trim().toLowerCase();
    // Pendant une recherche, on parcourt tout le catalogue ; sinon seulement les UE suivies.
    const seulementSuivies = filtres.afficherSelectionnees && !recherche;
    return Object.values(catalogue.ues)
      .map((ue): EntreeProgression => progressionUtilisateur[ue.code] ?? { code: ue.code, nom: ue.nom, statut: 'not_selected' })
      .filter(ue => !seulementSuivies || ue.statut !== 'not_selected')
      .filter(ue => filtres.statut === 'tous' || ue.statut === filtres.statut)
      .filter(ue => !recherche || ue.code.toLowerCase().includes(recherche) || ue.nom.toLowerCase().includes(recherche));
  }, [catalogue, progressionUtilisateur, filtres]);

  if (erreur?.status === 401) return <EcranConnexion onConnecte={donnees.charger} />;

  const enTete = (
    <header className="app-header">
      <div className="header-content">
        <span className="header-logo" aria-label="logo">📚</span>
        <div>
          <div className="header-title">BetterCnam</div>
          <div className="header-subtitle">Suivi des UEs du CNAM</div>
        </div>
      </div>
    </header>
  );

  if (!etat || !catalogue) {
    const message = erreurCatalogue ?? (erreur ? `${erreur.message}. Le serveur BetterCnam est-il démarré ?` : null);
    return (
      <div className="app">
        {enTete}
        <main className="app-main">
          <div className={message ? 'message error' : 'chargement'}>{message ?? 'Chargement…'}</div>
          {erreur && <button className="btn-import" onClick={donnees.charger}>Réessayer</button>}
        </main>
      </div>
    );
  }

  const handleStatusChange = (code: string, statut: EntreeProgression['statut']) =>
    majUE(catalogue.ues[code] ?? { code, nom: '' }, { statut });
  const handleNoteChange = (code: string, note: number | undefined) =>
    majUE(catalogue.ues[code] ?? { code, nom: '' }, { note: note ?? null });
  const handleCommentChange = (code: string, commentaire: string) =>
    majUE(catalogue.ues[code] ?? { code, nom: '' }, { commentaire });

  return (
    <div className="app">
      {enTete}
      <main className="app-main">
        {erreur && <div className="message error">{erreur.message}</div>}
        <BanniereMigration importer={donnees.importer} />
        <ProgressionCard progression={calculerProgression(entrees)} showCircle />

        <div className="onglets-container">
          <div className="onglets-header">
            {([
              ['avancement', "Tableau d'avancement"],
              ['statistiques', 'Statistiques des notes'],
              ['donnees', 'Gestion des données'],
            ] as const).map(([id, libelle]) => (
              <button key={id} className={`onglet-btn ${ongletActif === id ? 'actif' : ''}`} onClick={() => setOngletActif(id)}>
                <span className="tab-icon">{tabIcons[id]}</span>
                {libelle}
              </button>
            ))}
          </div>

          <div className="onglet-content">
            {ongletActif === 'avancement' && (
              <>
                <SearchAndFilter filtres={filtres} onFiltresChange={setFiltres} />
                <div className="ues-grid">
                  {uesFiltrees.map(ue => (
                    <UECard
                      key={ue.code}
                      ue={ue}
                      onStatusChange={handleStatusChange}
                      onNoteChange={handleNoteChange}
                      onCommentChange={handleCommentChange}
                    />
                  ))}
                </div>
                {uesFiltrees.length === 0 && (
                  <div className="no-results">
                    <p>Aucune UE ne correspond à vos critères.</p>
                  </div>
                )}
              </>
            )}

            {ongletActif === 'statistiques' && <StatistiquesNotes statistiques={calculerStatistiquesNotes(entrees)} />}

            {ongletActif === 'donnees' && <GestionnaireDonnees donnees={donnees} />}
          </div>
        </div>
      </main>
    </div>
  );
};

export default App;
