// Read the frozen TypeScript data without maintaining a second size chart.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(resolve(root, 'frontend/package.json'));
const ts = require('typescript');
const cache = new Map();
function moduleUrl(file) {
  if (cache.has(file)) return cache.get(file);
  let { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  outputText = outputText.replace(/from ["'](\.\/[^"']+)["']/g, (_, path) =>
    `from ${JSON.stringify(moduleUrl(resolve(dirname(file), `${path}.ts`)))}`);
  const url = `data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`;
  cache.set(file, url);
  return url;
}
const data = (name) => import(moduleUrl(resolve(root, `frontend/src/data/${name}.ts`)));
const { MODEL_MANIFEST } = await data('models');
const { PRODUCTS } = await data('products');
const { FABRICS } = await data('fabrics');
process.stdout.write(JSON.stringify({ models: MODEL_MANIFEST, products: PRODUCTS, fabrics: FABRICS }));
