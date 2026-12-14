import { useState } from 'react';
import { enregistrerJeton } from '../api';

/** Affiché quand le serveur exige un jeton (variable BETTERCNAM_TOKEN). */
const EcranConnexion: React.FC<{ onConnecte: () => void }> = ({ onConnecte }) => {
  const [jeton, setJeton] = useState('');
  return (
    <div className="app">
      <main className="app-main">
        <form
          className="connexion"
          onSubmit={e => {
            e.preventDefault();
            enregistrerJeton(jeton.trim());
            onConnecte();
          }}
        >
          <h2>Accès protégé</h2>
          <p>Ce serveur BetterCnam demande un jeton d'accès (défini par <code>BETTERCNAM_TOKEN</code>).</p>
          <input type="password" autoFocus value={jeton} onChange={e => setJeton(e.target.value)} placeholder="Jeton" aria-label="Jeton d'accès" />
          <button type="submit" className="btn-import" disabled={!jeton.trim()}>Se connecter</button>
        </form>
      </main>
    </div>
  );
};

export default EcranConnexion;
