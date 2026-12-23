import fs from 'node:fs';
import { expect, it } from 'vitest';
import { sharedFiles } from './sync-shared.mjs';

it('published packages carry the current shared modules (run `npm run sync:shared`)', () => {
  for (const { file, content } of sharedFiles()) {
    expect(fs.readFileSync(file, 'utf8') === content, file).toBe(true);
  }
});
