import { useRef, useState } from 'react';
import { api } from '../api';
import type { Donnees } from '../store';

const GestionnaireDonnees: React.FC<{ donnees: Donnees }> = ({ donnees }) => {
  const progression = donnees.etat?.progression ?? {};
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);
  const [isImporting, setIsImporting] = useState(false);

  const afficher = (type: 'success' | 'error', text: string, duree = 4000) => {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), duree);
  };

  const handleExport = async () => {
    try {
      const contenu = await api.exporter();
      const blob = new Blob([JSON.stringify(contenu, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bettercnam-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      afficher('success', 'Données exportées avec succès !');
    } catch {
      afficher('error', "Erreur lors de l'export des données");
    }
  };

  const handleImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setIsImporting(true);
    setMessage(null);
    try {
      let contenu: unknown;
      try {
        contenu = JSON.parse(await file.text());
      } catch {
        throw new Error("Ce fichier n'est pas un JSON valide");
      }
      const nombreUEsExistantes = Object.keys(progression).length;
      if (nombreUEsExistantes > 0 && !window.confirm(
        `Vous avez actuellement ${nombreUEsExistantes} UEs configurées.\n` +
        `Voulez-vous les remplacer par celles du fichier ?`
      )) return;
      const { ues } = await donnees.importer(contenu);
      afficher('success', `${ues} UEs importées avec succès !`, 5000);
    } catch (error) {
      afficher('error', error instanceof Error ? error.message : "Erreur lors de l'import", 5000);
    } finally {
      setIsImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleReset = async () => {
    if (!window.confirm('Êtes-vous sûr de vouloir supprimer toutes vos données ?\nCette action est irréversible.')) return;
    try {
      await donnees.effacer();
      afficher('success', 'Toutes les données ont été supprimées', 3000);
    } catch {
      afficher('error', 'Erreur lors de la suppression');
    }
  };

  const nombreUEs = Object.keys(progression).length;
  const uesSelectionnees = Object.values(progression).filter(ue => ue.statut !== 'not_selected').length;

  return (
    <div className="gestionnaire-donnees">
      <h2>Gestion des données</h2>
      
      <div className="donnees-stats">
        <div className="stat-item">
          <span className="stat-label">UEs configurées</span>
          <span className="stat-value">{nombreUEs}</span>
        </div>
        <div className="stat-item">
          <span className="stat-label">UEs sélectionnées</span>
          <span className="stat-value">{uesSelectionnees}</span>
        </div>
      </div>

      {message && (
        <div className={`message ${message.type}`}>
          {message.text}
        </div>
      )}

      <div className="actions-container">
        <div className="action-group">
          <h3>Exporter mes données</h3>
          <p>Sauvegardez vos données sur votre ordinateur</p>
          <button 
            onClick={handleExport}
            className="btn-export"
            disabled={nombreUEs === 0}
          >
            📥 Exporter les données
          </button>
        </div>

        <div className="action-group">
          <h3>Importer des données</h3>
          <p>Restaurez des données depuis un fichier</p>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            onChange={handleImport}
            style={{ display: 'none' }}
          />
          <button 
            onClick={() => fileInputRef.current?.click()}
            className="btn-import"
            disabled={isImporting}
          >
            {isImporting ? '⏳ Import en cours...' : '📤 Importer des données'}
          </button>
        </div>

        <div className="action-group">
          <h3>Réinitialiser</h3>
          <p>Supprimez toutes vos données</p>
          <button 
            onClick={handleReset}
            className="btn-reset"
            disabled={nombreUEs === 0}
          >
            🗑️ Supprimer toutes les données
          </button>
        </div>
      </div>

      <div className="info-section">
        <h3>Informations</h3>
        <ul>
          <li>Les données sont enregistrées automatiquement sur le serveur BetterCnam et partagées entre vos appareils</li>
          <li>L'export crée un fichier JSON (progression, profil, badges et historique)</li>
          <li>L'import accepte aussi les exports de l'ancienne version et remplace toutes vos données actuelles</li>
          <li>Faites une sauvegarde avant d'importer de nouvelles données</li>
        </ul>
      </div>
    </div>
  );
};

export default GestionnaireDonnees; 