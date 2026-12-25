import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../contexte';
import { chargerChangements } from '../store';
import { alertesCatalogue, type ChangementCatalogue } from '../domain/changements';

/** Encart de l'accueil : changements du catalogue qui touchent les UE suivies ou les diplômes visés. */
const AlertesCatalogue: React.FC = () => {
  const { etat, catalogue, donnees, ouvrirFiche } = useApp();
  const [historique, setHistorique] = useState<ChangementCatalogue[]>([]);

  useEffect(() => {
    let actif = true;
    chargerChangements().then(h => actif && setHistorique(h));
    return () => {
      actif = false;
    };
  }, []);

  const alertes = useMemo(
    () => alertesCatalogue(historique, etat.progression, etat.profil.diplomes ?? [], etat.profil.catalogueVuLe),
    [historique, etat.progression, etat.profil.diplomes, etat.profil.catalogueVuLe],
  );
  if (alertes.length === 0) return null;

  const dernier = historique.reduce((m, h) => (h.au > m ? h.au : m), '');
  return (
    <details className="message message--info">
      <summary>Le catalogue du Cnam a changé pour vous ({alertes.length})</summary>
      <ul className="alertes-catalogue">
        {alertes.map(a => (
          <li key={`${a.type}-${a.code}`}>
            {a.type === 'ue' ? (
              <button type="button" className="ligne-ue__titre" onClick={() => ouvrirFiche(a.code)}>
                <span className="code-ue">{a.code}</span>
              </button>
            ) : (
              <strong>{catalogue.diplomes[a.code]?.intitule ?? a.code}</strong>
            )}{' '}
            <span>{a.message}</span>
          </li>
        ))}
      </ul>
      <button type="button" className="bouton bouton--petit" onClick={() => donnees.majProfil({ catalogueVuLe: dernier })}>
        J'ai pris connaissance
      </button>
    </details>
  );
};

export default AlertesCatalogue;
