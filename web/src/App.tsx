import { memo, useEffect } from 'react';
import { useCatalogue, useDonnees } from './store';
import { FournisseurApp, lienVue, useApp, useRoute, type Vue } from './contexte';
import EcranConnexion from './components/EcranConnexion';
import BanniereMigration from './components/BanniereMigration';
import FicheUE from './components/FicheUE';
import Icone, { type NomIcone } from './components/Icone';
import Parcours from './vues/Parcours';
import MesUE from './vues/MesUE';
import Planification from './vues/Planification';
import Statistiques from './vues/Statistiques';
import Reglages from './vues/Reglages';
import VueProfil from './vues/Profil';
import Diplomes from './vues/Diplomes';
import Notifications from './components/Notifications';
import type { Profil } from './types';
import './styles.css';

const NAVIGATION: [Vue, NomIcone, string][] = [
  ['parcours', 'arbre', 'Parcours'],
  ['ues', 'liste', 'Mes UE'],
  ['planification', 'calendrier', 'Planning'],
];

/** Mémorisées : une vue ne se redessine que si les données changent, pas à l'ouverture d'une fiche ou pendant un envoi. */
const VUES: Record<Vue, React.ComponentType> = {
  parcours: memo(Parcours),
  ues: memo(MesUE),
  planification: memo(Planification),
  statistiques: memo(Statistiques),
  profil: memo(VueProfil),
  reglages: memo(Reglages),
  diplomes: memo(Diplomes),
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

/** Marque : des jalons reliés, le dernier (l'objectif) en couleur. */
const Logo: React.FC<{ taille?: number }> = ({ taille = 30 }) => (
  <svg className="logo__marque" width={taille} height={taille} viewBox="0 0 32 32" aria-hidden="true">
    <rect width="32" height="32" rx="8" fill="currentColor" />
    <path d="M7 22 L14 14 L21 18 L25 9" fill="none" stroke="var(--fond)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="7" cy="22" r="2.6" fill="var(--fond)" />
    <circle cx="14" cy="14" r="2.6" fill="var(--fond)" />
    <circle cx="21" cy="18" r="2.6" fill="var(--fond)" />
    <circle cx="25" cy="9" r="3" fill="var(--accent)" stroke="currentColor" strokeWidth="1.2" />
  </svg>
);

/** Pastille de niveau : lien vers le profil. */
const PastilleNiveau: React.FC<{ actif: boolean }> = ({ actif }) => {
  const { niveau } = useApp();
  return (
    <a
      className="pastille-niveau"
      href={lienVue('profil')}
      aria-current={actif ? 'page' : undefined}
      aria-label={`Niveau ${niveau.niveau}, ${niveau.titre} — voir mon profil`}
      title={`${niveau.titre} — ${niveau.xp} XP`}
    >
      <span className="pastille-niveau__num">{niveau.niveau}</span>
      <span className="pastille-niveau__texte">
        Niveau {niveau.niveau}
        <span className="pastille-niveau__barre"><span style={{ width: `${Math.round(niveau.avancement * 100)}%` }} /></span>
      </span>
    </a>
  );
};

const BarreHaut: React.FC<{ vue: Vue; enregistrement?: boolean; avecNiveau?: boolean }> = ({ vue, enregistrement, avecNiveau }) => (
  <header className="barre-haut">
    <div className="barre-haut__contenu">
      <a className="logo" href={lienVue('parcours')}>
        <Logo />
        <span className="logo__nom">Better<b>Cnam</b></span>
      </a>
      <span className="barre-haut__espace" />
      <span aria-live="polite">{enregistrement && <span className="barre-haut__etat">Enregistrement…</span>}</span>
      <nav className="navigation" aria-label="Navigation principale">
        {NAVIGATION.map(([id, icone, libelle]) => (
          <a key={id} href={lienVue(id)} aria-current={vue === id ? 'page' : undefined}>
            <Icone nom={icone} />
            <span>{libelle}</span>
          </a>
        ))}
      </nav>
      {avecNiveau && <PastilleNiveau actif={vue === 'profil'} />}
      <a className="bouton bouton--icone" href={lienVue('reglages')} aria-label="Réglages" aria-current={vue === 'reglages' ? 'page' : undefined}>
        <Icone nom="reglages" />
      </a>
    </div>
  </header>
);

const App: React.FC = () => {
  const { catalogue, erreur: erreurCatalogue } = useCatalogue();
  const { etat, erreur, enregistrement, donnees } = useDonnees();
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
        <BarreHaut vue={vue} enregistrement={enregistrement} avecNiveau={etat.profil.gamification === 'complete'} />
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
        <Notifications />
      </div>
    </FournisseurApp>
  );
};

export default App;
