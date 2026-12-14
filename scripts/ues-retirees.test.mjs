import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ajouterRetirees, majRetirees } from './ues-retirees.mjs';

describe('UE retirées', () => {
  it('ajoute les UE disparues avec leurs dernières informations', () => {
    const ancien = { generatedAt: '2026-11-01T03:00:00Z', ues: { SEC105: { code: 'SEC105', nom: 'Contrôle d’accès', ects: 6, diplomes: ['X'] }, NFA031: { nom: 'Java' } } };
    const r = majRetirees({}, ancien, { NFA031: { nom: 'Java' } });
    assert.deepEqual(r, { SEC105: { nom: 'Contrôle d’accès', ects: 6, vueLe: '2026-11-01' } });
  });

  it('retire de la liste une UE revenue au catalogue et ignore les UE déjà retirées', () => {
    const ancien = { generatedAt: '2026-11-01', ues: { SEC105: { nom: 'x', retiree: true }, ABC123: { nom: 'y', retiree: true } } };
    const r = majRetirees({ SEC105: { nom: 'x', vueLe: '2025-06-29' }, ABC123: { nom: 'y', vueLe: '2025-06-29' } }, ancien, { ABC123: { nom: 'y' } });
    assert.deepEqual(r, { SEC105: { nom: 'x', vueLe: '2025-06-29' } });
  });

  it('marque les UE retirées dans l’index sans écraser une UE active', () => {
    const index = ajouterRetirees({ NFA031: { code: 'NFA031', nom: 'Java' } }, { NFA031: { nom: 'vieux' }, SEC105: { nom: 'x', vueLe: '2025-06-29' } });
    assert.equal(index.NFA031.nom, 'Java');
    assert.deepEqual(index.SEC105, { code: 'SEC105', nom: 'x', vueLe: '2025-06-29', retiree: true });
  });
});
