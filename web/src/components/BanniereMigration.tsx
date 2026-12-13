import { useState } from 'react';
import { archiverAnciennesDonnees, lireAnciennesDonnees } from '../store';

/** Propose d'envoyer au serveur la progression enregistrée par l'ancienne version (localStorage). */
const BanniereMigration: React.FC<{ importer: (donnees: unknown) => Promise<{ ues: number }> }> = ({ importer }) => {
  const [anciennes, setAnciennes] = useState(lireAnciennesDonnees);
  const [erreur, setErreur] = useState<string | null>(null);
  if (!anciennes) return null;

  const nombre = Object.values(anciennes).filter(e => e.statut !== 'not_selected').length;
  const migrer = async () => {
    if (!window.confirm('Les données du serveur seront remplacées par celles de ce navigateur. Continuer ?')) return;
    try {
      await importer({ version: '1.0.0', dateExport: new Date().toISOString(), progression: anciennes });
      archiverAnciennesDonnees();
      setAnciennes(null);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="message message--info">
      <p>
        Ce navigateur contient une progression de l'ancienne version de BetterCnam ({nombre} UE suivies).
        Voulez-vous l'envoyer sur le serveur pour la retrouver sur tous vos appareils ?
      </p>
      {erreur && <p className="message message--erreur">{erreur}</p>}
      <div className="actions">
        <button className="bouton bouton--principal" onClick={migrer}>Importer sur le serveur</button>
        <button className="bouton" onClick={() => { archiverAnciennesDonnees(); setAnciennes(null); }}>Ignorer</button>
      </div>
    </div>
  );
};

export default BanniereMigration;
