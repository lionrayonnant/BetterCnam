import { useApp } from '../contexte';
import Icone from './Icone';

/** Notifications de badges et de niveaux, empilées en bas à droite. */
const Notifications: React.FC = () => {
  const { notifications, fermerNotification } = useApp();
  return (
    <div className="notifications" aria-live="polite">
      {notifications.map(n => (
        <div key={n.id} className="notification" role="status">
          <span className="notification__icone" aria-hidden="true">{n.icone}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <strong>{n.titre}</strong>
            <div className="discret" style={{ fontSize: '0.82rem' }}>{n.texte}</div>
          </div>
          <button className="bouton bouton--icone" onClick={() => fermerNotification(n.id)} aria-label="Fermer">
            <Icone nom="fermer" taille={16} />
          </button>
        </div>
      ))}
    </div>
  );
};

export default Notifications;
