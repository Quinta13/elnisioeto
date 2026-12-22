import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, cpSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = mkdtempSync(path.join(tmpdir(), 'nisioeto-test-'));
try {
  mkdirSync(path.join(dir, 'scripts'));
  cpSync('scripts/csv-to-json.js', path.join(dir, 'scripts/csv-to-json.js'));
  cpSync('data', path.join(dir, 'data'), { recursive: true });
  writeFileSync(path.join(dir, 'data/episodes/en.csv'), 'id,episode_title,description\n1,Title,Translated story\n');
  writeFileSync(path.join(dir, 'data/kinds/en.csv'), 'id,description\ncalle,Translated type\n');
  await import(pathToFileURL(path.join(dir, 'scripts/csv-to-json.js')).href);
  const read = name => JSON.parse(readFileSync(path.join(dir, 'public/data', name)));
  const it = read('episodes.json');
  const en = read('episodes.en.json');
  assert.equal(en[0].description, 'Translated story');
  assert.equal(en[0].originalDescription, it[0].description);
  assert.equal(en[1].description, it[1].description);
  assert.equal(en[0].latitude, it[0].latitude);
  const kind = read('kinds.en.json').find(item => item.id === 'calle');
  assert.equal(kind.description, 'Translated type');
  assert(kind.originalDescription);
  const italian = JSON.parse(readFileSync('src/locales/it.json'));
  const english = JSON.parse(readFileSync('src/locales/en.json'));
  assert.deepEqual(Object.keys(english).sort(), Object.keys(italian).sort());
  console.log('Traduzioni e fallback verificati.');
} finally {
  rmSync(dir, { recursive: true, force: true });
}
