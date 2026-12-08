#!/usr/bin/env node
// Weekly drift scan. Writes a Markdown report that the Freshness workflow posts to a single
// open "Freshness report" issue.
//   node scripts/freshness.mjs [--out report.md] [--json]
// Set GH_TOKEN to check source repositories through the GitHub API.
import { writeFile } from 'node:fs/promises';
import { resolveCname } from 'node:dns/promises';
import { isoDate, loadCatalog, printFindings } from './lib/catalog.mjs';

const DAY = 86_400_000;
const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
const today = new Date(`${isoDate()}T00:00:00Z`);
const daysSince = (date) => Math.floor((today - new Date(`${date}T00:00:00Z`)) / DAY);

const { hub, entries, errors, warnings } = await loadCatalog();
if (errors.length) {
  printFindings({ errors, warnings });
  console.error('Fix the catalog errors above before running the freshness scan.');
  process.exit(1);
}

const state = Object.fromEntries((hub.lifecycle?.states ?? []).map((s) => [s.id, s]));

async function repository(repo) {
  if (!token || !repo) return undefined;
  const res = await fetch(`https://api.github.com/repos/${repo}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'it4se-freshness' },
  });
  if (res.status === 404) return null;
  return res.ok ? res.json() : undefined;
}

const findings = [];
for (const { data: a } of entries) {
  const add = (severity, message) => findings.push({ slug: a.slug, title: a.title, owner: a.owners.primary, severity, message });

  const repo = await repository(a.source.repo);
  if (repo === null) {
    if (a.visibility === 'internal') add('info', 'Source not checked: the repository is private to the workflow token.');
    else add('action', `Source repository ${a.source.repo} is not reachable: renamed, deleted or made private.`);
  } else if (repo) {
    if (repo.archived) add('action', 'Source repository is archived.');
    const idle = daysSince(repo.pushed_at.slice(0, 10));
    if (idle > 180) add('watch', `No commits for ${idle} days.`);
    const spdx = repo.license?.spdx_id;
    if (spdx && spdx !== 'NOASSERTION' && a.source.license !== spdx) add('info', `Manifest licence is "${a.source.license}" but the repository says ${spdx}.`);
  }
  if (a.source.license === 'none' && !repo?.license) add('watch', 'No licence, so others cannot reuse it (admission gate).');

  if (a.lifecycle === 'incubating' && a.admission.date) {
    const age = daysSince(a.admission.date);
    const max = state.incubating?.maxDays ?? 90;
    if (age > max) add('action', `Incubating for ${age} days (limit ${max}). Promote to Preview or deprecate.`);
  }
  if (['preview', 'verified'].includes(a.lifecycle) && a.lastVerified) {
    const age = daysSince(a.lastVerified);
    const window = state[a.lifecycle]?.freshnessDays;
    if (window && age > window) add('action', `Last verified ${age} days ago (window ${window}). Re-run the smoke test.`);
  }
  if (a.lifecycle === 'deprecated' && a.deprecation?.removeAfter && a.deprecation.removeAfter < isoDate(today)) {
    add('action', `Removal date ${a.deprecation.removeAfter} has passed. Retire it.`);
  }
  for (const dep of a.dependencies ?? []) {
    if (!dep.retires) continue;
    const left = -daysSince(dep.retires);
    if (left < 0) add('action', `${dep.name} retired on ${dep.retires}.`);
    else if (left <= 90) add('action', `${dep.name} retires on ${dep.retires} (${left} days). Plan a refresh.`);
  }
  if (!a.owners.confirmed) add('watch', 'Owners are proposed and not yet confirmed.');

  if (a.hosting?.status === 'active' && a.hosting.subdomain && hub.domain?.status === 'live') {
    const host = `${a.hosting.subdomain}.${hub.domain.apex}`;
    try {
      const targets = await resolveCname(host);
      if (a.hosting.origin && !targets.includes(a.hosting.origin)) add('action', `${host} points to ${targets.join(', ')}, not ${a.hosting.origin}.`);
    } catch {
      add('action', `${host} does not resolve.`);
    }
  }
}

const bySeverity = (s) => findings.filter((f) => f.severity === s);
const flagged = new Set(findings.filter((f) => f.severity !== 'info').map((f) => f.slug));
const healthy = entries.map((e) => e.data).filter((a) => !flagged.has(a.slug));

function table(rows) {
  if (!rows.length) return ['None.', ''];
  return ['| Asset | Finding | Owner |', '|---|---|---|', ...rows.map((f) => `| ${f.title} (\`${f.slug}\`) | ${f.message} | ${f.owner} |`), ''];
}

const report = [
  '# Freshness report',
  '',
  `Updated ${isoDate()} by the weekly scan${token ? '' : ' (repository checks skipped: no token)'}. ` +
    'Owners: fix the finding or reply here. Moderators: apply the retirement triggers in docs/governance.md.',
  '',
  `**${bySeverity('action').length} need action, ${bySeverity('watch').length} to watch** across ${entries.length} assets.`,
  '',
  '## Needs action',
  '',
  ...table(bySeverity('action')),
  '## Watch',
  '',
  ...table(bySeverity('watch')),
  '## Notes',
  '',
  ...table(bySeverity('info')),
  '## Healthy',
  '',
  healthy.length ? healthy.map((a) => `\`${a.slug}\``).join(', ') : 'None yet.',
  '',
].join('\n');

const out = process.argv.indexOf('--out');
if (process.argv.includes('--json')) console.log(JSON.stringify({ findings, healthy: healthy.map((a) => a.slug) }, null, 2));
else if (out > -1) await writeFile(process.argv[out + 1], report);
else process.stdout.write(report);
