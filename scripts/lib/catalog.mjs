// Shared loading, validation and build logic for the IT4SE catalog.
// Used by build-catalog.mjs, intake.mjs and freshness.mjs.
import { existsSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const ASSETS_DIR = path.join(ROOT, 'catalog', 'assets');
export const SCHEMA_PATH = path.join(ROOT, 'catalog', 'schema', 'asset.schema.json');
export const HUB_PATH = path.join(ROOT, 'config', 'hub.yaml');
export const LIFECYCLE_ORDER = ['incubating', 'preview', 'verified', 'deprecated', 'retired'];

export const isoDate = (date = new Date()) => date.toISOString().slice(0, 10);

export async function loadHub() {
  return YAML.parse(await readFile(HUB_PATH, 'utf8'));
}

export async function loadValidator() {
  const schema = JSON.parse(await readFile(SCHEMA_PATH, 'utf8'));
  const ajv = new Ajv2020({ allErrors: true, strictTypes: false });
  addFormats(ajv);
  return { schema, validate: ajv.compile(schema) };
}

export function schemaErrors(validate, data) {
  if (validate(data)) return [];
  const messages = validate.errors
    .filter((e) => e.keyword !== 'if')
    .map((e) => {
      const where = e.instancePath || '(root)';
      switch (e.keyword) {
        case 'additionalProperties':
          return `${where}: unknown field "${e.params.additionalProperty}"`;
        case 'required':
          return `${where}: missing "${e.params.missingProperty}"`;
        case 'enum':
          return `${where}: must be one of ${e.params.allowedValues.join(', ')}`;
        case 'const':
          return `${where}: must be "${e.params.allowedValue}"`;
        default:
          return `${where}: ${e.message}`;
      }
    });
  return [...new Set(messages)];
}

export async function loadEntries() {
  const files = (await readdir(ASSETS_DIR)).filter((f) => /\.ya?ml$/.test(f)).sort();
  return Promise.all(
    files.map(async (name) => {
      const file = `catalog/assets/${name}`;
      const doc = YAML.parseDocument(await readFile(path.join(ASSETS_DIR, name), 'utf8'));
      if (doc.errors.length) return { file, data: null, parseErrors: doc.errors.map((e) => e.message) };
      return { file, data: doc.toJS(), parseErrors: [] };
    }),
  );
}

// Rules that need the whole catalog, on top of the per-file JSON Schema.
export function checkEntries(entries, hub, validate, { today = isoDate() } = {}) {
  const errors = [];
  const warnings = [];
  const err = (file, message) => errors.push({ file, message });
  const warn = (file, message) => warnings.push({ file, message });
  const reserved = new Set(hub.domain?.reserved ?? []);
  const slugs = new Map();
  const subdomains = new Map();

  for (const { file, data, parseErrors } of entries) {
    if (parseErrors?.length) {
      parseErrors.forEach((m) => err(file, `YAML: ${m}`));
      continue;
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      err(file, 'must be a YAML mapping');
      continue;
    }
    schemaErrors(validate, data).forEach((m) => err(file, m));

    const base = path.posix.basename(file).replace(/\.ya?ml$/, '');
    if (typeof data.slug === 'string') {
      if (base !== data.slug) err(file, `file name must match the slug: rename to ${data.slug}.yaml`);
      if (slugs.has(data.slug)) err(file, `slug "${data.slug}" is already used by ${slugs.get(data.slug)}`);
      else slugs.set(data.slug, file);
    }

    const sub = data.hosting?.subdomain;
    if (sub) {
      if (reserved.has(sub)) err(file, `subdomain "${sub}" is reserved`);
      else if (subdomains.has(sub)) err(file, `subdomain "${sub}" is already used by ${subdomains.get(sub)}`);
      else subdomains.set(sub, file);
    }

    if (typeof data.lastVerified === 'string' && data.lastVerified > today) err(file, 'lastVerified is in the future');
    if (data.source?.license === 'none') warn(file, 'source repository has no licence (gate: Licensed for reuse)');
    if (typeof data.media?.cover === 'string' && !existsSync(path.join(ROOT, 'site', data.media.cover))) err(file, `media.cover "${data.media.cover}" is not in site/`);
  }

  for (const { file, data } of entries) {
    if (!data || typeof data !== 'object') continue;
    for (const key of ['derivedFrom', 'supersededBy']) {
      const ref = data[key];
      if (!ref) continue;
      if (ref === data.slug) err(file, `${key} cannot point to the asset itself`);
      else if (!slugs.has(ref)) err(file, `${key} "${ref}" is not in the catalog`);
    }
  }
  return { errors, warnings };
}

export async function loadCatalog() {
  const [hub, { validate }, entries] = await Promise.all([loadHub(), loadValidator(), loadEntries()]);
  return { hub, validate, entries, ...checkEntries(entries, hub, validate) };
}

export function printFindings({ errors, warnings }) {
  const gha = process.env.GITHUB_ACTIONS === 'true';
  for (const [level, list] of [['warning', warnings], ['error', errors]]) {
    for (const { file, message } of list) {
      console.log(gha ? `::${level} file=${file}::${message}` : `${level.padEnd(7)} ${file}: ${message}`);
    }
  }
}

export function buildCatalog(hub, entries, { now = new Date() } = {}) {
  const apex = hub.domain?.apex;
  const derived = new Map();
  for (const { data } of entries) {
    if (data.derivedFrom) derived.set(data.derivedFrom, [...(derived.get(data.derivedFrom) ?? []), data.slug]);
  }

  const assets = entries.map(({ data }) => {
    const asset = structuredClone(data);
    asset.manifestPath = `catalog/assets/${data.slug}.yaml`;
    asset.hostname = data.hosting?.subdomain && apex ? `${data.hosting.subdomain}.${apex}` : null;
    asset.hostnameLive = Boolean(asset.hostname && data.hosting.status === 'active' && hub.domain?.status === 'live');
    asset.derivedAssets = derived.get(data.slug) ?? [];
    if (asset.hosting) {
      delete asset.hosting.origin;
      delete asset.hosting.verificationId;
    }
    if (data.visibility === 'internal') {
      asset.sourceRestricted = true;
      asset.source = { license: data.source.license };
      delete asset.links;
    }
    return asset;
  });

  const listed = assets.filter((a) => a.lifecycle !== 'retired');
  const stats = {
    assets: listed.length,
    consoleReady: listed.filter((a) => a.delivery.microhack.status === 'ready').length,
    products: new Set(listed.flatMap((a) => a.products)).size,
    owners: new Set(listed.flatMap((a) => [a.owners.primary, a.owners.backup].filter(Boolean))).size,
    byLifecycle: Object.fromEntries(LIFECYCLE_ORDER.map((s) => [s, assets.filter((a) => a.lifecycle === s).length])),
  };

  const { pagesVerification, ...domain } = hub.domain ?? {};
  return { generatedAt: now.toISOString(), hub: { ...hub, domain }, stats, assets };
}

// ARM deployment parameters for dns/zone.bicep. Only active hosting gets records.
export function buildDnsParameters(hub, entries) {
  const active = entries
    .map((e) => e.data)
    .filter((a) => a.hosting?.status === 'active' && a.hosting.subdomain && a.hosting.origin);
  return {
    $schema: 'https://schema.management.azure.com/schemas/2019-04-01/deploymentParameters.json#',
    contentVersion: '1.0.0.0',
    parameters: {
      zoneName: { value: hub.domain.apex },
      cnameRecords: { value: active.map((a) => ({ name: a.hosting.subdomain, target: a.hosting.origin })) },
      appServiceVerifications: {
        value: active
          .filter((a) => a.hosting.verificationId)
          .map((a) => ({ name: `asuid.${a.hosting.subdomain}`, value: a.hosting.verificationId })),
      },
      pagesVerification: { value: hub.domain.pagesVerification ?? { name: '', value: '' } },
    },
  };
}
