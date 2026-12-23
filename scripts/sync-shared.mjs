// Copies the dependency-free modules in src/lib that the published packages also need.
// The packages build with plain tsc, so each one carries its own generated copy.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MCP = 'mcp/src';
const VITE_PLUGIN = 'packages/vite-plugin/src';
const MODULES = {
  'androidXml.ts': [MCP],
  'myanmarFont.ts': [MCP, VITE_PLUGIN],
  'placeholders.ts': [MCP, VITE_PLUGIN],
};

export function sharedFiles() {
  return Object.entries(MODULES).flatMap(([name, targets]) => {
    const source = fs.readFileSync(path.join(root, 'src/lib', name), 'utf8');
    const content = `// Generated from src/lib/${name} by \`npm run sync:shared\`. Do not edit.\n${source}`;
    return targets.map(target => ({ file: path.join(root, target, name), content }));
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const { file, content } of sharedFiles()) {
    fs.writeFileSync(file, content);
    console.log(`Synced ${path.relative(root, file)}`);
  }
}
