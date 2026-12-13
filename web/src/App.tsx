import { useEffect } from 'react';
import { useCatalogue, useDonnees } from './store';
import { FournisseurApp, lienVue, useRoute, type Vue } from './contexte';
import EcranConnexion from './components/EcranConnexion';
import BanniereMigration from './components/BanniereMigration';
import FicheUE from './components/FicheUE';
import Icone, { type NomIcone } from './components/Icone';
import TableauDeBord from './vues/TableauDeBord';
import MesUE from './vues/MesUE';
import Arbre from './vues/Arbre';
import Planification from './vues/Planification';
import Statistiques from './vues/Statistiques';
import Reglages from './vues/Reglages';
import type { Profil } from './types';
import './styles.css';

const NAVIGATION: [Vue, NomIcone, string, string][] = [
  ['tableau', 'tableau', 'Tableau de bord', 'Accueil'],
  ['ues', 'liste', 'Mes UE', 'UE'],
  ['arbre', 'arbre', 'Arbre', 'Arbre'],
  ['planification', 'calendrier', 'Planification', 'Planning'],
  ['statistiques', 'stats', 'Statistiques', 'Stats'],
  ['reglages', 'reglages', 'Réglages', 'Réglages'],
];

const VUES: Record<Vue, React.FC> = {
  tableau: TableauDeBord,
  ues: MesUE,
  arbre: Arbre,
  planification: Planification,
  statistiques: Statistiques,
  reglages: Reglages,
};

const CLE_THEME = 'bettercnam_theme';

/** Applique le thème ; une copie locale évite un flash au chargement suivant. */
function appliquerTheme(theme: Profil['theme']) {
  const t = theme && theme !== 'auto' ? theme : null;
  if (t) document.documentElement.dataset.theme = t;
  else delete document.documentElement.dataset.theme;
  try {
    if (t) localStorage.setItem(CLE_THEME, t);
    else localStorage.removeItem(CLE_THEME);
  } catch {
    /* stockage indisponible */
  }
}

const BarreHaut: React.FC<{ vue: Vue; enregistrement?: boolean }> = ({ vue, enregistrement }) => (
  <header className="barre-haut">
    <div className="barre-haut__contenu">
      <a className="logo" href={lienVue('tableau')}>
        <span className="logo__marque">Bc</span>
        <span>BetterCnam</span>
      </a>
      <span className="barre-haut__espace" />
      {enregistrement && <span className="discret" aria-live="polite">Enregistrement…</span>}
      <nav className="navigation" aria-label="Navigation principale">
        {NAVIGATION.map(([id, icone, long, court]) => (
          <a key={id} href={lienVue(id)} aria-current={vue === id ? 'page' : undefined}>
            <Icone nom={icone} />
            <span className="libelle-long">{long}</span>
            <span className="libelle-court">{court}</span>
          </a>
        ))}
      </nav>
    </div>
  </header>
);

const App: React.FC = () => {
  const { catalogue, erreur: erreurCatalogue } = useCatalogue();
  const donnees = useDonnees();
  const { etat, erreur } = donnees;
  const { vue, fiche } = useRoute();

  useEffect(() => {
    if (etat) appliquerTheme(etat.profil.theme);
  }, [etat?.profil.theme]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [vue]);

  if (erreur?.status === 401) return <EcranConnexion onConnecte={donnees.charger} />;

  if (!etat || !catalogue) {
    const message = erreurCatalogue ?? (erreur ? `${erreur.message}. Le serveur BetterCnam est-il démarré ?` : null);
    return (
      <div className="coquille">
        <BarreHaut vue={vue} />
        <main className="principal">
          {message ? (
            <div className="message message--erreur">
              {message}
              <div className="actions"><button className="bouton" onClick={donnees.charger}>Réessayer</button></div>
            </div>
          ) : (
            <div className="chargement">Chargement…</div>
          )}
        </main>
      </div>
    );
  }

  const VueActive = VUES[vue];
  return (
    <FournisseurApp catalogue={catalogue} donnees={donnees} etat={etat}>
      <div className="coquille">
        <BarreHaut vue={vue} enregistrement={donnees.enregistrement} />
        <main className="principal">
          {erreur && (
            <div className="message message--erreur">
              {erreur.message}
              <div className="actions"><button className="bouton bouton--petit" onClick={donnees.charger}>Recharger</button></div>
            </div>
          )}
          <BanniereMigration importer={donnees.importer} />
          <VueActive />
        </main>
        {fiche && <FicheUE key={fiche} code={fiche} />}
      </div>
    </FournisseurApp>
  );
};

export default App;
