import { preProcessFile } from 'typescript';
import { expect, test } from 'vitest';

const entityFiles = import.meta.glob<string>('./**/*.ts', {
  eager: true,
  query: '?raw',
  import: 'default'
});

test('the tower entity only imports its own modules', () => {
  const sources = Object.entries(entityFiles).filter(([file]) => !file.endsWith('.test.ts'));
  expect(sources.length).toBeGreaterThan(0);

  const root = new URL('file:///entities/tower/');
  for (const [file, source] of sources) {
    for (const { fileName } of preProcessFile(source, true, true).importedFiles) {
      expect(fileName, file).toMatch(/^\.{1,2}\//);
      expect(new URL(fileName, new URL(file, root)).href, file).toMatch(/^file:\/\/\/entities\/tower\//);
    }
  }
});
