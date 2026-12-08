#!/usr/bin/env node
// Turns a "Submit an asset" issue into a catalog manifest and checks it.
//
// In Actions the issue arrives through environment variables (never interpolated into shell):
//   ISSUE_BODY, ISSUE_NUMBER, ISSUE_AUTHOR, GH_TOKEN (optional, enables repository checks)
//   node scripts/intake.mjs --comment-out c.md --manifest-out m.yaml --result-out r.json
// Locally:
//   node scripts/intake.mjs --dry-run tests/fixtures/submission-issue.md
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import YAML from 'yaml';
import { ROOT, checkEntries, isoDate, loadCatalog, schemaErrors } from './lib/catalog.mjs';

const FORM = path.join(ROOT, '.github', 'ISSUE_TEMPLATE', 'submit-asset.yml');
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function option(name) {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : undefined;
}

// Splits a rendered issue-form body into { fieldId: value } using the form's own labels,
// so renaming a label in submit-asset.yml cannot silently break intake.
export function parseIssueForm(body, form) {
  const byLabel = new Map();
  const kind = new Map();
  for (const item of form.body ?? []) {
    if (!item.id || !item.attributes?.label) continue;
    byLabel.set(item.attributes.label.trim(), item.id);
    kind.set(item.id, item.type);
  }
  const raw = {};
  let current;
  for (const line of body.replace(/\r\n/g, '\n').split('\n')) {
    const heading = /^### (.+?)\s*$/.exec(line);
    if (heading && byLabel.has(heading[1])) {
      current = byLabel.get(heading[1]);
      raw[current] = [];
    } else if (current) {
      raw[current].push(line);
    }
  }
  const fields = {};
  for (const [id, lines] of Object.entries(raw)) {
    const value = lines.join('\n').trim();
    if (kind.get(id) === 'checkboxes') {
      fields[id] = [...value.matchAll(/^- \[([ xX])\] (.+)$/gm)].map((m) => ({ checked: m[1] !== ' ', label: m[2].trim() }));
    } else {
      fields[id] = value === '_No response_' ? '' : value;
    }
  }
  return fields;
}

const list = (value = '') => value.split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
const tag = (value) => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

function normalizeRepo(value = '') {
  const match = /^(?:https?:\/\/github\.com\/)?([A-Za-z0-9-]+\/[A-Za-z0-9._-]+?)(?:\.git)?\/?$/.exec(value.trim());
  return match ? match[1] : value.trim();
}

export function toManifest(fields, { author, issue, today }) {
  const problems = [];
  const backup = (fields.backup || '').replace(/^@/, '').trim();
  const repo = normalizeRepo(fields.repo);
  const repoPath = (fields.path || '').trim().replace(/^\/+|\/+$/g, '');
  const level = fields.level || '';
  const hosting = fields.hosting || 'none';
  const subdomain = (fields.subdomain || '').trim().toLowerCase();
  const slug = (fields.slug || '').trim().toLowerCase();

  let durationMinutes;
  if (fields.duration) {
    durationMinutes = Number.parseInt(fields.duration, 10);
    if (!Number.isInteger(durationMinutes)) problems.push(`Duration "${fields.duration}" is not a number of minutes.`);
  }
  const unchecked = (fields.gates ?? []).filter((g) => !g.checked);
  if (!fields.gates?.length) problems.push('The admission checklist is missing from the issue.');
  unchecked.forEach((g) => problems.push(`Not confirmed: ${g.label}`));

  const manifest = {
    slug,
    title: fields.title?.trim(),
    summary: fields.summary?.trim(),
    ...(fields.description && { description: fields.description.trim() }),
    type: fields.type,
    lifecycle: 'incubating',
    visibility: fields.visibility || 'public',
    owners: { primary: author, ...(backup && { backup }), confirmed: !backup },
    source: { repo, ...(repoPath && { paths: [repoPath] }), license: (fields.license || 'none').trim() },
    audience: { personas: list(fields.personas), ...(level && { level }) },
    ...(Number.isInteger(durationMinutes) && { durationMinutes }),
    products: list(fields.products),
    ...(list(fields.tags).length && { tags: [...new Set(list(fields.tags).map(tag).filter(Boolean))] }),
    delivery: { modes: list(fields.modes), microhack: { status: fields.microhack } },
    ...(hosting !== 'none' && { hosting: { subdomain: subdomain || slug, target: hosting, status: 'planned' } }),
    admission: { status: 'nominated', ...(issue && { issue }), date: today },
  };
  return { manifest, problems };
}

async function checkRepository(manifest, token) {
  const notes = { errors: [], warnings: [] };
  if (!token || !/^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(manifest.source.repo)) return notes;
  const res = await fetch(`https://api.github.com/repos/${manifest.source.repo}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'it4se-intake' },
  });
  if (res.status === 404) {
    notes.warnings.push(`Repository ${manifest.source.repo} was not found, or it is private. Moderators need read access to review it.`);
    return notes;
  }
  if (!res.ok) return notes;
  const repo = await res.json();
  const spdx = repo.license?.spdx_id;
  if (spdx && spdx !== 'NOASSERTION' && manifest.source.license === 'none') {
    manifest.source.license = spdx;
    notes.warnings.push(`Licence set to ${spdx} from the repository.`);
  }
  if (repo.archived) notes.errors.push('The repository is archived. Unarchive it or submit the maintained copy.');
  if (repo.private && manifest.visibility === 'public') {
    notes.warnings.push('The repository is private but the asset is listed as public. Visitors will not be able to open the source.');
  }
  return notes;
}

function renderComment({ valid, manifest, errors, warnings }) {
  const lines = [];
  lines.push(valid ? '**Intake check passed.** A moderator will triage this within five working days.' : '**Intake check found problems.** Edit the issue to fix them and the check runs again.');
  lines.push('');
  if (errors.length) lines.push('**Fix before triage**', '', ...errors.map((e) => `- ${e}`), '');
  if (warnings.length) lines.push('**Worth a look**', '', ...warnings.map((w) => `- ${w}`), '');
  if (manifest.slug && SLUG.test(manifest.slug)) {
    lines.push(
      `<details><summary>Generated manifest: <code>catalog/assets/${manifest.slug}.yaml</code></summary>`,
      '',
      '```yaml',
      YAML.stringify(manifest, { lineWidth: 0 }).trimEnd(),
      '```',
      '',
      '</details>',
      '',
    );
  }
  if (valid) {
    lines.push(
      '**Next steps**',
      '',
      '- Moderators: add the `intake` label to open the catalog pull request.',
      '- Owner: to deliver this on the MicroHack console, run the packager: `copilot --agent microhack-packager`.',
      '',
    );
  }
  lines.push('<sub>Checks follow the admission gates in docs/governance.md. Editing the issue re-runs them.</sub>');
  return `${lines.join('\n')}\n`;
}

const dryRun = option('--dry-run');
const body = dryRun ? await readFile(dryRun, 'utf8') : process.env.ISSUE_BODY ?? '';
const author = (process.env.ISSUE_AUTHOR || 'it4se-dry-run').replace(/\[bot\]$/, '');
const issue = Number.parseInt(process.env.ISSUE_NUMBER ?? '', 10) || undefined;

const form = YAML.parse(await readFile(FORM, 'utf8'));
const { manifest, problems } = toManifest(parseIssueForm(body, form), { author, issue, today: isoDate() });

const { hub, validate, entries } = await loadCatalog();
const errors = [...problems, ...schemaErrors(validate, manifest).map((m) => `Manifest ${m}`)];
const warnings = [];

const file = `catalog/assets/${manifest.slug}.yaml`;
const others = entries.filter((e) => e.file !== file);
const cross = checkEntries([...others, { file, data: manifest, parseErrors: [] }], hub, validate);
cross.errors.filter((e) => e.file === file && !e.message.startsWith('/') && !e.message.startsWith('(root)')).forEach((e) => errors.push(e.message));
cross.warnings.filter((w) => w.file === file).forEach((w) => warnings.push(w.message));
if (entries.some((e) => e.file === file)) errors.push(`The slug "${manifest.slug}" is already in the catalog. Pick another, or propose changes to the existing asset.`);

const repoNotes = await checkRepository(manifest, process.env.GH_TOKEN);
errors.push(...repoNotes.errors);
warnings.push(...repoNotes.warnings);

const result = { valid: errors.length === 0 && SLUG.test(manifest.slug), slug: SLUG.test(manifest.slug) ? manifest.slug : '', errors, warnings };
const comment = renderComment({ ...result, manifest });

const commentOut = option('--comment-out');
const manifestOut = option('--manifest-out');
const resultOut = option('--result-out');
if (commentOut) await writeFile(commentOut, comment);
if (manifestOut && result.valid) await writeFile(manifestOut, YAML.stringify(manifest, { lineWidth: 0 }));
if (resultOut) await writeFile(resultOut, `${JSON.stringify(result, null, 2)}\n`);

if (dryRun || !commentOut) {
  process.stdout.write(comment);
  if (!result.valid) process.exit(1);
}
