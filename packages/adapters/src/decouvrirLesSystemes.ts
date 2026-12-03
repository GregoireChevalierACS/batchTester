import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { messageDErreur } from './messageDErreur.ts';
import {
  expliquerUnProblemeDOuverture,
  MANIFESTE,
  ouvrirUnSysteme,
  type ProblemeDOuverture,
  type SystemeOuvert,
} from './ouvrirUnSysteme.ts';

/** Point d'entrée d'un système TypeScript, dans son dossier. */
export const POINT_D_ENTREE = join('src', 'index.ts');

export interface SystemeDecouvert extends SystemeOuvert {
  /** Nom du dossier : identifiant stable, utilisé dans les adresses de l'API. */
  readonly id: string;
}

export interface Decouverte {
  readonly systemes: readonly SystemeDecouvert[];
  /** Dossiers qui ont un point d'entrée ou un manifeste, mais pas de système qui démarre. */
  readonly problemes: readonly ProblemeDOuverture[];
}

const existe = (chemin: string): Promise<boolean> =>
  stat(chemin).then(
    () => true,
    () => false,
  );

/**
 * Ouvre chaque sous-dossier de `repertoire`, par ordre alphabétique : un système TypeScript s'il
 * a src/index.ts, sinon un système externe s'il a systeme.json. Un dossier sans l'un ni l'autre
 * est ignoré ; un système défaillant est rapporté sans empêcher les autres d'être servis.
 */
export async function decouvrirLesSystemes(repertoire: string): Promise<Decouverte> {
  const entrees = await readdir(repertoire, { withFileTypes: true });
  const dossiers = entrees
    .filter((entree) => entree.isDirectory())
    .map((entree) => entree.name)
    .sort();
  const systemes: SystemeDecouvert[] = [];
  const problemes: ProblemeDOuverture[] = [];
  for (const id of dossiers) {
    const candidats = [join(id, POINT_D_ENTREE), join(id, MANIFESTE)];
    let chemin: string | null = null;
    for (const candidat of candidats) {
      if (chemin === null && (await existe(join(repertoire, candidat)))) chemin = candidat;
    }
    if (chemin === null) continue;
    const ouvert = await ouvrirUnSysteme(chemin, repertoire);
    if (ouvert.ok) systemes.push({ id, ...ouvert.value });
    else problemes.push(ouvert.error);
  }
  return { systemes, problemes };
}

export type ProblemeDeDecouverte =
  | ProblemeDOuverture
  | { readonly kind: 'repertoire-illisible'; readonly repertoire: string; readonly message: string }
  | { readonly kind: 'systeme-en-double'; readonly id: string; readonly repertoire: string };

export interface DecouverteEtendue {
  readonly systemes: readonly SystemeDecouvert[];
  readonly problemes: readonly ProblemeDeDecouverte[];
}

/**
 * Découvre les systèmes de plusieurs répertoires, dans l'ordre donné : ceux du dépôt, puis ceux
 * qu'un autre projet garde chez lui. Un répertoire illisible est rapporté sans empêcher les
 * autres ; un identifiant déjà pris reste au premier système, et l'homonyme est fermé.
 */
export async function decouvrirDansLesRepertoires(
  repertoires: readonly string[],
): Promise<DecouverteEtendue> {
  const systemes: SystemeDecouvert[] = [];
  const problemes: ProblemeDeDecouverte[] = [];
  for (const repertoire of repertoires) {
    let decouverte: Decouverte;
    try {
      decouverte = await decouvrirLesSystemes(repertoire);
    } catch (erreur) {
      problemes.push({ kind: 'repertoire-illisible', repertoire, message: messageDErreur(erreur) });
      continue;
    }
    problemes.push(...decouverte.problemes);
    for (const systeme of decouverte.systemes) {
      if (systemes.some(({ id }) => id === systeme.id)) {
        await systeme.fermer();
        problemes.push({ kind: 'systeme-en-double', id: systeme.id, repertoire });
      } else systemes.push(systeme);
    }
  }
  return { systemes, problemes };
}

export function expliquerUnProblemeDeDecouverte(probleme: ProblemeDeDecouverte): string {
  if (probleme.kind === 'repertoire-illisible') {
    return `Répertoire de systèmes « ${probleme.repertoire} » illisible : ${probleme.message}`;
  }
  if (probleme.kind === 'systeme-en-double') {
    return `Système « ${probleme.id} » de « ${probleme.repertoire} » ignoré : un système porte déjà ce nom.`;
  }
  return expliquerUnProblemeDOuverture(probleme);
}
