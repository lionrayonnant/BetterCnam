import { useState } from 'react';
import { useApp } from '../contexte';
import { normaliserCode, validerUEPerso, type SaisieUEPerso } from '../domain/uesPerso';
import Icone from './Icone';

/**
 * Création ou modification d'une UE personnalisée (UE absente du catalogue, ou retirée, ou incomplète).
 * « code » fixe le code (modification ou complément d'une UE existante) ; « codeSuggere » le pré-remplit.
 */
const FormulaireUEPerso: React.FC<{ code?: string; codeSuggere?: string; onFermer: () => void }> = ({ code, codeSuggere, onFermer }) => {
  const { catalogueCnam, catalogue, etat, donnees, ouvrirFiche } = useApp();
  const existante = code ? catalogue.ues[code] : undefined;
  const [saisie, setSaisie] = useState<SaisieUEPerso>({
    code: code ?? normaliserCode(codeSuggere ?? ''),
    nom: existante?.nom ?? '',
    ects: existante?.ects != null ? String(existante.ects) : '',
    departement: existante?.departement ?? '',
  });
  const [erreur, setErreur] = useState<string | null>(null);
  const champ = (cle: keyof SaisieUEPerso) => (e: React.ChangeEvent<HTMLInputElement>) => setSaisie(s => ({ ...s, [cle]: e.target.value }));

  const enregistrer = (e: React.FormEvent) => {
    e.preventDefault();
    const r = validerUEPerso(saisie, catalogueCnam.ues, code);
    if ('erreur' in r) {
      setErreur(r.erreur);
      return;
    }
    const nouvelle = !etat.profil.uesPerso?.[r.ue.code];
    if (!code && !nouvelle && !window.confirm(`Vous avez déjà une UE personnelle ${r.ue.code}. La remplacer ?`)) return;
    donnees.majProfil({ uesPerso: { ...etat.profil.uesPerso, [r.ue.code]: r.ue } });
    onFermer();
    if (!code) ouvrirFiche(r.ue.code);
  };

  return (
    <form className="formulaire-ue" onSubmit={enregistrer} noValidate>
      {erreur && <div className="message message--erreur" role="alert">{erreur}</div>}
      <div className="ligne-champs">
        <div style={{ flex: '0 1 9rem' }}>
          <label className="etiquette" htmlFor="ue-perso-code">Code</label>
          <input
            id="ue-perso-code"
            className="champ"
            value={saisie.code}
            onChange={champ('code')}
            disabled={!!code}
            placeholder="ex. SEC105"
            autoCapitalize="characters"
            autoComplete="off"
            required
          />
        </div>
        <div style={{ flex: '2 1 16rem' }}>
          <label className="etiquette" htmlFor="ue-perso-nom">Intitulé</label>
          <input id="ue-perso-nom" className="champ" value={saisie.nom} onChange={champ('nom')} required maxLength={200} />
        </div>
      </div>
      <div className="ligne-champs">
        <div style={{ flex: '0 1 9rem' }}>
          <label className="etiquette" htmlFor="ue-perso-ects">ECTS</label>
          <input id="ue-perso-ects" className="champ" inputMode="decimal" value={saisie.ects} onChange={champ('ects')} placeholder="ex. 6" />
        </div>
        <div style={{ flex: '2 1 16rem' }}>
          <label className="etiquette" htmlFor="ue-perso-dep">Département (facultatif)</label>
          <input id="ue-perso-dep" className="champ" value={saisie.departement} onChange={champ('departement')} maxLength={120} />
        </div>
      </div>
      <div className="actions-formulaire">
        <button type="submit" className="bouton bouton--principal">
          <Icone nom="check" taille={16} /> {existante?.perso ? 'Enregistrer' : code ? 'Compléter' : "Ajouter l'UE"}
        </button>
        <button type="button" className="bouton" onClick={onFermer}>Annuler</button>
      </div>
    </form>
  );
};

export default FormulaireUEPerso;
