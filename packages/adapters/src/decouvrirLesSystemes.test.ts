import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  decouvrirDansLesRepertoires,
  decouvrirLesSystemes,
  expliquerUnProblemeDeDecouverte,
  POINT_D_ENTREE,
  type ProblemeDeDecouverte,
} from './decouvrirLesSystemes.ts';
import { MANIFESTE } from './ouvrirUnSysteme.ts';

const FIXTURES = fileURLToPath(new URL('../fixtures/systemes', import.meta.url));
const SYSTEMES_DU_DEPOT = fileURLToPath(new URL('../../../systemes', import.meta.url));

describe('découvrir les systèmes', () => {
  it('ouvre les systèmes TypeScript et externes, et rapporte ceux qui ne démarrent pas', async () => {
    const { systemes, problemes } = await decouvrirLesSystemes(FIXTURES);
    try {
      expect(systemes.map(({ id, definition }) => [id, definition.nom])).toEqual([
        ['bon', 'Bon'],
        ['externe', 'Pile ou face externe'],
      ]);
      expect(problemes).toEqual([
        { kind: 'export-invalide', chemin: join('casse', POINT_D_ENTREE) },
        {
          kind: 'manifeste-illisible',
          chemin: join('manifesteCasse', MANIFESTE),
          message: '« arguments » doit être une liste de textes',
        },
      ]);
    } finally {
      await Promise.all(systemes.map((s) => s.fermer()));
    }
  });

  it('trouve le système de combat du dépôt', async () => {
    const { systemes, problemes } = await decouvrirLesSystemes(SYSTEMES_DU_DEPOT);
    try {
      expect(systemes.map(({ id }) => id)).toContain('combat');
      expect(problemes).toEqual([]);
    } finally {
      await Promise.all(systemes.map((s) => s.fermer()));
    }
  });

  it('échoue si le répertoire lui-même est introuvable', async () => {
    await expect(decouvrirLesSystemes(join(FIXTURES, 'absent'))).rejects.toThrow();
  });
});

describe('découvrir dans plusieurs répertoires', () => {
  it('réunit les systèmes, garde le premier de chaque nom et rapporte le reste', async () => {
    const absent = join(FIXTURES, 'absent');
    const { systemes, problemes } = await decouvrirDansLesRepertoires([
      SYSTEMES_DU_DEPOT,
      absent,
      FIXTURES,
      FIXTURES,
    ]);
    try {
      const ids = systemes.map(({ id }) => id);
      expect(ids).toContain('combat');
      expect(ids.filter((id) => id === 'externe')).toHaveLength(1);
      expect(problemes).toContainEqual(
        expect.objectContaining({ kind: 'repertoire-illisible', repertoire: absent }),
      );
      expect(problemes).toContainEqual({
        kind: 'systeme-en-double',
        id: 'bon',
        repertoire: FIXTURES,
      });
      expect(problemes).toContainEqual({
        kind: 'systeme-en-double',
        id: 'externe',
        repertoire: FIXTURES,
      });
    } finally {
      await Promise.all(systemes.map((s) => s.fermer()));
    }
  });

  it.each<[ProblemeDeDecouverte, string]>([
    [
      { kind: 'repertoire-illisible', repertoire: 'ailleurs', message: 'ENOENT' },
      'Répertoire de systèmes « ailleurs » illisible : ENOENT',
    ],
    [
      { kind: 'systeme-en-double', id: 'des', repertoire: 'ailleurs' },
      'Système « des » de « ailleurs » ignoré : un système porte déjà ce nom.',
    ],
    [
      { kind: 'export-invalide', chemin: 'x.ts' },
      "« x.ts » n'exporte pas de système par défaut (definition et simuler).",
    ],
  ])('explique %j', (probleme, message) => {
    expect(expliquerUnProblemeDeDecouverte(probleme)).toBe(message);
  });
});
