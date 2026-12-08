#!/usr/bin/env node
// Validates every manifest and writes site/catalog.json and dns/records.generated.json.
//   node scripts/build-catalog.mjs          validate, then build
//   node scripts/build-catalog.mjs --check  validate only
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ROOT, SCHEMA_PATH, buildCatalog, buildDnsParameters, loadCatalog, printFindings } from './lib/catalog.mjs';

const checkOnly = process.argv.includes('--check');
const { hub, entries, errors, warnings } = await loadCatalog();
printFindings({ errors, warnings });

if (errors.length) {
  console.error(`\n${errors.length} error(s) in ${new Set(errors.map((e) => e.file)).size} manifest(s).`);
  process.exit(1);
}
if (checkOnly) {
  console.log(`Catalog OK: ${entries.length} assets, ${warnings.length} warning(s).`);
  process.exit(0);
}

const catalog = buildCatalog(hub, entries);
await mkdir(path.join(ROOT, 'site', 'schema'), { recursive: true });
await Promise.all([
  writeFile(path.join(ROOT, 'site', 'catalog.json'), `${JSON.stringify(catalog, null, 2)}\n`),
  copyFile(SCHEMA_PATH, path.join(ROOT, 'site', 'schema', 'asset.schema.json')),
  writeFile(path.join(ROOT, 'dns', 'records.generated.json'), `${JSON.stringify(buildDnsParameters(hub, entries), null, 2)}\n`),
]);
console.log(`Built site/catalog.json (${catalog.assets.length} assets) and dns/records.generated.json.`);
