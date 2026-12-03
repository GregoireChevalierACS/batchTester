import { existsSync, mkdirSync } from 'node:fs';
import { delimiter, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  decouvrirDansLesRepertoires,
  expliquerUnProblemeDeDecouverte,
  ouvrirLHistorique,
} from '@batchtester/adapters';
import { creerLeServeur } from './serveur.ts';

const RACINE = fileURLToPath(new URL('../../..', import.meta.url));
const DOSSIER_WEB = join(RACINE, 'apps', 'web', 'dist');
const PORT = Number(process.env['PORT'] ?? 5174);
// Données locales, hors du dépôt (donnees/ est ignoré par git).
const HISTORIQUE =
  process.env['BATCHTESTER_HISTORIQUE'] ?? join(RACINE, 'donnees', 'historique.sqlite');

// Systèmes gardés hors du dépôt, par le projet qu'ils testent : d'autres dossiers de systèmes,
// séparés comme dans PATH (« ; » sous Windows, « : » ailleurs).
const AUTRES_SYSTEMES = (process.env['BATCHTESTER_SYSTEMES'] ?? '')
  .split(delimiter)
  .filter((chemin) => chemin.trim() !== '')
  .map((chemin) => resolve(chemin));

const { systemes, problemes } = await decouvrirDansLesRepertoires([
  join(RACINE, 'systemes'),
  ...AUTRES_SYSTEMES,
]);
for (const probleme of problemes) console.error(expliquerUnProblemeDeDecouverte(probleme));

mkdirSync(dirname(HISTORIQUE), { recursive: true });
const historique = ouvrirLHistorique(HISTORIQUE);

const app = creerLeServeur({
  systemes,
  historique,
  ...(existsSync(DOSSIER_WEB) ? { dossierWeb: DOSSIER_WEB } : {}),
});
app.addHook('onClose', async () => {
  historique.fermer();
  await Promise.all(systemes.map((s) => s.fermer()));
});
// Ctrl+C : arrêter proprement les programmes des systèmes externes.
process.once('SIGINT', () => {
  void app.close().then(() => process.exit(0));
});
// Uniquement sur la boucle locale : l'outil exécute du code du dépôt, il n'est pas fait pour le réseau.
const adresse = await app.listen({ host: '127.0.0.1', port: PORT });
console.log(`batchTester : ${adresse} (${String(systemes.length)} système(s))`);
console.log(`Historique : ${HISTORIQUE}`);
