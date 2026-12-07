import { preProcessFile } from 'typescript';
import { expect, test } from 'vitest';

const entityFiles = import.meta.glob<string>('/src/entities/tower/**/*.ts', {
  eager: true,
  query: '?raw',
  import: 'default'
});

test('the tower entity only imports its own modules', () => {
  const sources = Object.entries(entityFiles);
  expect(sources.length).toBeGreaterThan(0);

  const root = 'file:///src/entities/tower/';
  for (const [file, source] of sources) {
    for (const { fileName } of preProcessFile(source, true, true).importedFiles) {
      expect(fileName, file).toMatch(/^\.{1,2}\//);
      expect(new URL(fileName, new URL(file, root)).href.startsWith(root), file).toBe(true);
    }
  }
});
