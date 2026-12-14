import { useApp } from '../contexte';

/** Notifications de badges et de niveaux, empilées en bas à droite. */
const Notifications: React.FC = () => {
  const { notifications, fermerNotification } = useApp();
  return (
    <div className="notifications" aria-live="polite">
      {notifications.map(n => (
        <div key={n.id} className="notification" role="status">
          <span className="notification__icone" aria-hidden="true">{n.icone}</span>
          <div style={{ flex: 1 }}>
            <strong>{n.titre}</strong>
            <div className="discret">{n.texte}</div>
          </div>
          <button className="bouton bouton--icone" onClick={() => fermerNotification(n.id)} aria-label="Fermer">×</button>
        </div>
      ))}
    </div>
  );
};

export default Notifications;
