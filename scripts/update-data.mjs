#!/usr/bin/env node
// Met à jour le catalogue (web/public/data/) à partir des données de CnamUEScrapper.
//
//   npm run update-data                       # depuis GitHub (branche main du scraper)
//   npm run update-data -- --from ../CnamUEScrapper/data
//   npm run update-data -- --from https://…/data
//
// Le catalogue est découpé pour alléger le chargement initial :
//   ues.json          index des UE (champs courts)
//   ues-details.json  textes longs (prérequis, objectifs, compétences), chargés à la demande
//   offres.json       ouvertures des UE (centre, semestre, modalités), pour le planificateur
//   diplomes.json     programmes des diplômes
//   changements.json  historique des différences entre mises à jour (alertes dans l'application)
//
// Les UE qui disparaissent du catalogue sont conservées (marquées « retiree ») via
// scripts/ues-retirees.json, mis à jour à chaque exécution.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ajouterHistorique, diffCatalogue } from './diff-catalogue.mjs';
import { ajouterRetirees, majRetirees } from './ues-retirees.mjs';

const SOURCE_DEFAUT = 'https://raw.githubusercontent.com/lionrayonnant/CnamUEScrapper/main/data';
const DESTINATION = resolve(dirname(fileURLToPath(import.meta.url)), '../web/public/data');
const FICHIER_RETIREES = resolve(dirname(fileURLToPath(import.meta.url)), 'ues-retirees.json');
const CHAMPS_DETAILS = ['prerequis', 'objectifs', 'competences'];

const args = process.argv.slice(2);
const iFrom = args.indexOf('--from');
const source = iFrom >= 0 ? args[iFrom + 1] : SOURCE_DEFAUT;

async function lire(nom) {
  if (/^https?:\/\//.test(source)) {
    const r = await fetch(`${source}/${nom}`);
    if (!r.ok) throw new Error(`${source}/${nom} : HTTP ${r.status}`);
    return r.json();
  }
  return JSON.parse(await readFile(resolve(source, nom), 'utf-8'));
}

const { generatedAt, ues } = await lire('ues.json');
const { diplomes } = await lire('diplomes.json');
if (!ues || Object.keys(ues).length < 100) throw new Error('Catalogue des UE vide ou incomplet');

const index = {};
const details = {};
const offres = {};
for (const [code, ue] of Object.entries(ues)) {
  const court = {};
  const long = {};
  for (const [cle, valeur] of Object.entries(ue)) {
    const vide = valeur === null || valeur === '' || (Array.isArray(valeur) && valeur.length === 0);
    if (vide) continue;
    if (cle === 'url') continue; // l'application utilise le permalien https://www.cnam.fr/cnam/formation/CODE/0
    if (cle === 'offres') offres[code] = valeur;
    else (CHAMPS_DETAILS.includes(cle) ? long : court)[cle] = valeur;
  }
  index[code] = court;
  if (Object.keys(long).length) details[code] = long;
}

await mkdir(DESTINATION, { recursive: true });

const lireLocal = async nom => {
  try {
    return JSON.parse(await readFile(resolve(DESTINATION, nom), 'utf-8'));
  } catch {
    return null;
  }
};
const [ancienIndex, anciennesOffres, anciensDiplomes, ancienHistorique] = await Promise.all(
  ['ues.json', 'offres.json', 'diplomes.json', 'changements.json'].map(lireLocal),
);
const retirees = majRetirees(JSON.parse(await readFile(FICHIER_RETIREES, 'utf-8').catch(() => '{}')), ancienIndex, index);
await writeFile(FICHIER_RETIREES, `${JSON.stringify(retirees, null, 1)}\n`);
const indexComplet = ajouterRetirees(index, retirees);

let historique = ancienHistorique?.historique ?? [];
if (ancienIndex?.ues && ancienIndex.generatedAt !== generatedAt) {
  const entree = diffCatalogue(
    { generatedAt: ancienIndex.generatedAt, ues: ancienIndex.ues, offres: anciennesOffres?.offres ?? {}, diplomes: anciensDiplomes?.diplomes ?? {} },
    { generatedAt, ues: indexComplet, offres, diplomes },
  );
  historique = ajouterHistorique(historique, entree);
  if (entree) console.log(`Changements : ${Object.keys(entree.ues).length} UE, ${Object.keys(entree.diplomes).length} diplômes`);
}
const ecrire = async (nom, contenu) => {
  const texte = JSON.stringify(contenu);
  await writeFile(resolve(DESTINATION, nom), texte);
  console.log(`${nom.padEnd(18)} ${(texte.length / 1024).toFixed(0).padStart(6)} Ko`);
};
await ecrire('ues.json', { generatedAt, ues: indexComplet });
await ecrire('ues-details.json', { generatedAt, ues: details });
await ecrire('offres.json', { generatedAt, offres });
await ecrire('diplomes.json', { generatedAt, diplomes });
await ecrire('changements.json', { generatedAt, historique });
console.log(`${Object.keys(index).length} UE (+ ${Object.keys(retirees).length} retirées), ${Object.keys(diplomes).length} diplômes (catalogue du ${generatedAt})`);
