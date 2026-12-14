import React from 'react';
import { UESelectionnee } from '../types';

interface UECardProps {
  ue: UESelectionnee;
  onStatusChange: (code: string, statut: UESelectionnee['statut']) => void;
  onNoteChange: (code: string, note: number | undefined) => void;
  onCommentChange: (code: string, commentaire: string) => void;
}

const statusIcons: Record<UESelectionnee['statut'], string> = {
  to_do: '📝',
  in_progress: '⏳',
  completed: '✅',
  not_selected: '➖',
};

const libellesStatut: Record<UESelectionnee['statut'], string> = {
  not_selected: 'Non suivie',
  to_do: 'À faire',
  in_progress: 'En cours',
  completed: 'Terminée',
};

const UECard: React.FC<UECardProps> = ({ 
  ue, 
  onStatusChange, 
  onNoteChange, 
  onCommentChange 
}) => {
  const getStatusColor = (statut: string) => {
    switch (statut) {
      case 'completed': return 'status-completed';
      case 'in_progress': return 'status-in-progress';
      case 'to_do': return 'status-not-started';
      case 'not_selected': return 'status-not-selected';
      default: return '';
    }
  };

  return (
    <div className={`ue-card ${getStatusColor(ue.statut)}`}>
      <div className="ue-header">
        <h3 className="ue-code">
          <span className="ue-status-icon" title={libellesStatut[ue.statut]}>{statusIcons[ue.statut]}</span>
          {ue.code}
        </h3>
        <select 
          value={ue.statut}
          onChange={(e) => onStatusChange(ue.code, e.target.value as UESelectionnee['statut'])}
          className="status-select"
        >
          <option value="not_selected">Non suivie</option>
          <option value="to_do">À faire</option>
          <option value="in_progress">En cours</option>
          <option value="completed">Terminée</option>
        </select>
      </div>
      
      <p className="ue-title">{ue.nom}</p>
      
      {ue.statut === 'in_progress' && (
        <div className="ue-progress">
          <label>Notes de progression :</label>
          <textarea
            value={ue.commentaire || ''}
            onChange={(e) => onCommentChange(ue.code, e.target.value)}
            placeholder="Où en êtes-vous ?"
            className="comment-input"
          />
        </div>
      )}
      
      {ue.statut === 'completed' && (
        <div className="ue-completion">
          <label>Note (0-20) :</label>
          <input
            type="number"
            min="0"
            max="20"
            step="0.25"
            value={ue.note ?? ''}
            onChange={(e) => onNoteChange(ue.code, e.target.value === '' ? undefined : Math.min(20, Math.max(0, Number(e.target.value))))}
            className="grade-input"
          />
          <label>Commentaire :</label>
          <textarea
            value={ue.commentaire || ''}
            onChange={(e) => onCommentChange(ue.code, e.target.value)}
            placeholder="Votre avis sur l'UE…"
            className="comment-input"
          />
        </div>
      )}
    </div>
  );
};

export default UECard; 