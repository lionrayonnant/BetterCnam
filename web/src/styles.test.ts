import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** Chaque bloc CSS qui définit --fond est un thème : ses couleurs de texte doivent rester lisibles. */
const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

const luminance = (hexa: string) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hexa.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contraste = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const themes = [...css.matchAll(/([^{}]+)\{([^{}]*--fond:[^{}]*)\}/g)].map(([, selecteur, corps]) => ({
  nom: selecteur.trim(),
  v: Object.fromEntries([...corps.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map(([, k, c]) => [k, c])),
}));

describe('contrastes des thèmes', () => {
  it('trouve les thèmes clair, sombre (auto) et sombre (forcé)', () => {
    expect(themes.length).toBe(3);
  });

  it.each(themes)('$nom : textes et couleurs d\'état ≥ 4,5:1 sur le fond', ({ v }) => {
    for (const cle of ['texte', 'texte-2', 'texte-3', 'accent', 'encre', 'vert', 'bleu', 'ambre', 'rouge', 'violet']) {
      expect(contraste(v[cle], v.fond), cle).toBeGreaterThanOrEqual(4.5);
    }
    // Couleurs d'état sur leur aplat (puces).
    for (const c of ['vert', 'bleu', 'ambre', 'rouge', 'violet']) {
      expect(contraste(v[c], v[`${c}-doux`]), c).toBeGreaterThanOrEqual(4.5);
    }
    expect(contraste(v['sur-accent'], v.accent)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(themes)('$nom : ni noir pur sur blanc pur, ni éblouissant', ({ v }) => {
    const c = contraste(v.texte, v.fond);
    expect(c).toBeGreaterThanOrEqual(12);
    expect(c).toBeLessThanOrEqual(16);
  });
});
