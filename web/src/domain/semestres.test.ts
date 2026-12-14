import { describe, expect, it } from 'vitest';
import { listeSemestres, ordreSemestre, semestreDe } from './semestres';

describe('semestres', () => {
  it('rattache chaque mois au bon semestre', () => {
    expect(semestreDe(new Date(2025, 8, 15))).toBe('2025-26 S1');
    expect(semestreDe(new Date(2026, 0, 20))).toBe('2025-26 S1');
    expect(semestreDe(new Date(2026, 1, 2))).toBe('2025-26 S2');
    expect(semestreDe(new Date(2026, 6, 1))).toBe('2025-26 S2');
    expect(semestreDe(new Date(1999, 11, 1))).toBe('1999-00 S1');
  });
  it('liste du plus récent au plus ancien', () => {
    const l = listeSemestres(new Date(2026, 2, 1), 1);
    expect(l[0]).toBe('2026-27 S2');
    expect(l).toContain('2025-26 S2');
    expect(l.at(-1)).toBe('2024-25 S1');
  });
  it('ordonne chronologiquement', () => {
    expect(ordreSemestre('2025-26 S2')).toBeGreaterThan(ordreSemestre('2025-26 S1'));
    expect(ordreSemestre('2026-27 S1')).toBeGreaterThan(ordreSemestre('2025-26 S2'));
  });
});
