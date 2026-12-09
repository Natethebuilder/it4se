/* IT4SE catalog. Plain ES module: no build step, no dependencies. */

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c]);

const HANDLE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const REPO = /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/;
const ROUTE = /^#\/asset\/([a-z0-9-]+)\/?$/;
const DAY = 86_400_000;

function safeUrl(value) {
  if (typeof value !== 'string' || !value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

const icon = (name) => `<svg class="icon" aria-hidden="true" focusable="false"><use href="#i-${name}"></use></svg>`;

const norm = (value) => String(value ?? '')
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

function parseDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(value)) return null;
  const date = new Date(value.length === 10 ? `${value}T00:00:00Z` : value);
  return Number.isNaN(date.getTime()) ? null : date;
}

const DATE_FMT = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const TIME_FMT = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' });
const fmtDate = (date) => (date ? DATE_FMT.format(date) : '');

function today() {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

const addDays = (date, days) => new Date(date.getTime() + days * DAY);

function fmtDuration(minutes) {
  if (!Number.isFinite(minutes) || minutes <= 0) return '';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

const USD2 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const USD0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 0 });
const fmtRate = (n) => USD2.format(n);
const fmtTotal = (n) => (Number.isInteger(n) || n >= 100 ? USD0.format(Math.round(n)) : USD2.format(n));

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const pad = (n) => String(n).padStart(2, '0');
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
const encodePath = (path) => String(path).replace(/^\/+|\/+$/g, '').split('/').map(encodeURIComponent).join('/');
const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true });

let hubRepo = 'Natethebuilder/it4se';
const repoUrl = (path = '') => `https://github.com/${hubRepo}${path ? `/${path}` : ''}`;

const TYPES = {
  lab: { label: 'Lab', icon: 'flask' },
  workshop: { label: 'Workshop', icon: 'board' },
  bootcamp: { label: 'Bootcamp', icon: 'cap' },
  demo: { label: 'Demo', icon: 'play' },
  tool: { label: 'Tool', icon: 'app' },
  'building-block': { label: 'Building block', icon: 'cube' },
  skill: { label: 'Skill', icon: 'terminal' },
};

const MODES = {
  'instructor-led': 'Instructor-led',
  'self-paced': 'Self-paced',
  demo: 'Demo',
  'hosted-tool': 'Hosted tool',
  reference: 'Reference',
};

const CONSOLE = {
  ready: { label: 'Console-ready', tone: 'ok', icon: 'check' },
  packaging: { label: 'Packaging', tone: 'warn', icon: 'clock' },
  'not-started': { label: 'Not packaged yet', tone: '', icon: 'server' },
  'not-applicable': { label: 'Not a console asset', tone: '', icon: 'server' },
};

const LEVELS = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced', mixed: 'Mixed levels' };
const VISIBILITY = { public: 'Public', internal: 'Internal' };

const DEPLOYMENT = {
  resourcegroup: 'Resource group',
  'resourcegroup-with-subscriptionowner': 'Resource group with subscription owner',
  subscription: 'Subscription',
};

const ACCESS = {
  none: 'None',
  reader: 'Reader',
  'data-plane': 'Data-plane roles only',
  contributor: 'Contributor',
  owner: 'Owner',
};

const TARGETS = {
  'github-pages': 'GitHub Pages',
  'app-service': 'Azure App Service',
  'static-web-app': 'Azure Static Web Apps',
  'container-apps': 'Azure Container Apps',
  none: 'Not hosted',
};

const DEP_KINDS = { 'azure-service': 'Azure service', model: 'Model', sku: 'SKU', runtime: 'Runtime', tool: 'Tool', api: 'API' };
const DEP_ICON = { 'azure-service': 'server', model: 'cube', sku: 'layers', runtime: 'code', tool: 'terminal', api: 'globe' };

const ADMISSION = {
  nominated: { label: 'Nominated', tone: '' },
  admitted: { label: 'Admitted', tone: 'ok' },
  rejected: { label: 'Rejected', tone: 'danger' },
};

const LC_FALLBACK = { incubating: 'Incubating', preview: 'Preview', verified: 'Verified', deprecated: 'Deprecated', retired: 'Retired' };
const LC_RANK = { verified: 0, preview: 1, incubating: 2, deprecated: 3, retired: 4 };
const CONSOLE_RANK = { ready: 0, packaging: 1 };

const state = {
  data: null,
  assets: [],
  bySlug: new Map(),
  q: '',
  sort: 'match',
  filters: new Map(),
  showAll: new Set(),
  view: 'grid',
};

let lifecycle = new Map();
let dialogPushed = false;
let lastFocus = null;

const el = {
  form: $('#search-form'),
  search: $('#search'),
  searchClear: $('#search-clear'),
  sort: $('#sort'),
  chips: $('#chips'),
  facets: $('#facets'),
  filters: $('#filters'),
  filtersToggle: $('#filters-toggle'),
  filtersCount: $('#filters-toggle-count'),
  clearAll: $('#clear-all'),
  results: $('#results'),
  empty: $('#empty'),
  emptyClear: $('#empty-clear'),
  count: $('#result-count'),
  catalogTitle: $('#catalog-title'),
  dialog: $('#asset-dialog'),
  body: $('#asset-body'),
  crumb: $('#asset-crumb'),
  close: $('#asset-close'),
  typeTabs: $('#type-tabs'),
  viewGrid: $('#view-grid'),
  viewIndex: $('#view-index'),
};

const lcName = (id) => lifecycle.get(id)?.name ?? LC_FALLBACK[id] ?? cap(id);
const consoleStatus = (asset) => asset.delivery?.microhack?.status ?? 'not-applicable';
const typeInfo = (type) => TYPES[type] ?? { label: cap(type), icon: 'layers' };
const ownersOf = (asset) => [asset.owners?.primary, asset.owners?.backup].filter((h) => typeof h === 'string' && HANDLE.test(h));

const COVER = /^media\/[a-z0-9-]+\.(?:webp|png|jpg)$/;
const coverOf = (asset) => (typeof asset?.media?.cover === 'string' && COVER.test(asset.media.cover)
  ? { src: asset.media.cover, alt: String(asset.media.alt ?? '') }
  : null);

const badge = (html, tone = '', iconName = '') =>
  `<span class="badge${tone ? ` badge-${tone}` : ''}">${iconName ? icon(iconName) : ''}${html}</span>`;

const lcBadge = (id) =>
  `<span class="badge lc lc-${esc(id)}"><span class="dot" aria-hidden="true"></span>${esc(lcName(id))}</span>`;

function avatar(handle, large = false) {
  const size = large ? 36 : 24;
  return `<img class="avatar${large ? ' avatar-lg' : ''}" src="https://github.com/${handle}.png?size=${size * 2}" alt="" width="${size}" height="${size}" loading="lazy" decoding="async" data-initials="${esc(handle.slice(0, 2).toUpperCase())}">`;
}

let liveRegion;
function announce(message) {
  if (!liveRegion) {
    liveRegion = document.createElement('div');
    liveRegion.className = 'visually-hidden';
    liveRegion.setAttribute('role', 'status');
    document.body.append(liveRegion);
  }
  liveRegion.textContent = '';
  setTimeout(() => { liveRegion.textContent = message; }, 60);
}

/* Facets, search and sorting */

const FACETS = [
  { id: 'type', label: 'Type', values: (a) => [a.type], name: (v) => typeInfo(v).label, order: Object.keys(TYPES) },
  { id: 'lifecycle', label: 'Lifecycle', values: (a) => [a.lifecycle], name: lcName, order: Object.keys(LC_FALLBACK) },
  { id: 'mode', label: 'Delivery', values: (a) => a.delivery?.modes ?? [], name: (v) => MODES[v] ?? cap(v), order: Object.keys(MODES) },
  { id: 'console', label: 'MicroHack console', values: (a) => [consoleStatus(a)], name: (v) => CONSOLE[v]?.label ?? cap(v), order: Object.keys(CONSOLE) },
  { id: 'product', label: 'Product', values: (a) => a.products ?? [], name: (v) => v, byCount: true, limit: 8 },
  { id: 'level', label: 'Level', values: (a) => (a.audience?.level ? [a.audience.level] : []), name: (v) => LEVELS[v] ?? cap(v), order: Object.keys(LEVELS) },
  { id: 'visibility', label: 'Visibility', values: (a) => [a.visibility], name: (v) => VISIBILITY[v] ?? cap(v), order: Object.keys(VISIBILITY) },
];

let activeFacets = [];

const rankIn = (order, value) => {
  const i = order.indexOf(value);
  return i < 0 ? order.length : i;
};

function prepare(asset) {
  asset._f = {};
  for (const facet of FACETS) {
    asset._f[facet.id] = [...new Set(facet.values(asset).filter((v) => typeof v === 'string' && v))];
  }
  const owners = ownersOf(asset).join(' ');
  const fields = [
    [asset.title, 5],
    [[...(asset.tags ?? []), ...(asset.products ?? [])].join(' '), 3],
    [[asset.summary, asset.slug, owners].join(' '), 2],
    [[
      asset.description,
      typeInfo(asset.type).label,
      lcName(asset.lifecycle),
      CONSOLE[consoleStatus(asset)]?.label,
      (asset.delivery?.modes ?? []).map((m) => MODES[m] ?? m).join(' '),
      (asset.modules ?? []).map((m) => m.title).join(' '),
      (asset.audience?.personas ?? []).join(' '),
      (asset.dependencies ?? []).map((d) => d.name).join(' '),
      (asset.knownGaps ?? []).join(' '),
      asset.hostname,
    ].join(' '), 1],
  ];
  asset._ix = fields.map(([text, weight]) => ({ text: ` ${norm(text)}`, weight }));
  asset._title = norm(asset.title);
}

function buildFacetModel() {
  activeFacets = [];
  for (const facet of FACETS) {
    const counts = new Map();
    for (const asset of state.assets) {
      for (const value of asset._f[facet.id]) counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    if (counts.size < 2) continue;
    const options = [...counts.keys()].sort(facet.byCount
      ? (x, y) => counts.get(y) - counts.get(x) || collator.compare(x, y)
      : (x, y) => rankIn(facet.order, x) - rankIn(facet.order, y) || collator.compare(x, y));
    activeFacets.push({ ...facet, options });
  }
}

function score(asset, tokens, phrase) {
  let total = 0;
  for (const token of tokens) {
    let best = 0;
    for (const field of asset._ix) {
      if (field.text.includes(` ${token}`)) best = Math.max(best, field.weight);
      else if (token.length >= 3 && field.text.includes(token)) best = Math.max(best, field.weight / 2);
    }
    if (!best) return 0;
    total += best;
  }
  if (asset._title.startsWith(phrase)) total += 4;
  else if (` ${asset._title}`.includes(` ${phrase}`)) total += 2;
  return total;
}

function searchPool() {
  const tokens = norm(state.q).split(' ').filter(Boolean);
  const scores = new Map();
  if (!tokens.length) return { pool: state.assets, scores };
  const phrase = tokens.join(' ');
  const pool = state.assets.filter((asset) => {
    const s = score(asset, tokens, phrase);
    if (s) scores.set(asset, s);
    return s > 0;
  });
  return { pool, scores };
}

function matches(asset, except) {
  for (const [id, values] of state.filters) {
    if (id === except || !values.size) continue;
    if (!asset._f[id]?.some((v) => values.has(v))) return false;
  }
  return true;
}

const filterCount = () => [...state.filters.values()].reduce((n, set) => n + set.size, 0);
const time = (value) => parseDate(value)?.getTime() ?? -Infinity;

const featured = (a, b) =>
  (LC_RANK[a.lifecycle] ?? 9) - (LC_RANK[b.lifecycle] ?? 9)
  || (CONSOLE_RANK[consoleStatus(a)] ?? 2) - (CONSOLE_RANK[consoleStatus(b)] ?? 2)
  || collator.compare(a.title, b.title);

const SORTS = {
  match: (scores) => (a, b) => (scores.get(b) ?? 0) - (scores.get(a) ?? 0) || featured(a, b),
  verified: () => (a, b) => time(b.lastVerified) - time(a.lastVerified) || featured(a, b),
  title: () => (a, b) => collator.compare(a.title, b.title),
  duration: () => (a, b) => (a.durationMinutes ?? Infinity) - (b.durationMinutes ?? Infinity) || featured(a, b),
};

function writeUrl() {
  const params = new URLSearchParams();
  const q = state.q.trim();
  if (q) params.set('q', q);
  for (const facet of activeFacets) {
    for (const value of state.filters.get(facet.id) ?? []) params.append(facet.id, value);
  }
  if (state.sort !== 'match') params.set('sort', state.sort);
  if (state.view === 'index') params.set('view', 'index');
  const search = params.toString();
  const next = `${location.pathname}${search ? `?${search}` : ''}${location.hash}`;
  if (next !== `${location.pathname}${location.search}${location.hash}`) history.replaceState(history.state, '', next);
}

function readUrl() {
  const params = new URLSearchParams(location.search);
  state.q = (params.get('q') ?? '').slice(0, 200);
  state.filters = new Map();
  for (const facet of activeFacets) {
    const values = params.getAll(facet.id).filter((v) => facet.options.includes(v));
    if (values.length) state.filters.set(facet.id, new Set(values));
  }
  const sort = params.get('sort');
  state.sort = sort && Object.hasOwn(SORTS, sort) ? sort : 'match';
  state.view = params.get('view') === 'index' ? 'index' : 'grid';
}

/* Catalog rendering */

// The type facet is driven by the tabs above the toolbar, so it stays out of the filters panel and chips.
const inPanel = (facet) => facet.id !== 'type';
const panelCount = () => [...state.filters].reduce((n, [id, set]) => (id === 'type' ? n : n + set.size), 0);
const keepType = () => {
  const type = state.filters.get('type');
  return new Map(type ? [['type', type]] : []);
};

function renderFacets() {
  el.facets.innerHTML = activeFacets.filter(inPanel).map((facet) => {
    const extra = facet.limit && facet.options.length > facet.limit;
    const options = facet.options.map((value, i) => `
      <label class="option"${extra && i >= facet.limit ? ' data-extra' : ''}>
        <input type="checkbox" name="${facet.id}" value="${esc(value)}">
        <span class="option-name">${esc(facet.name(value))}</span>
        <span class="option-count"></span>
      </label>`).join('');
    const more = extra
      ? `<button type="button" class="link-button facet-more" data-more="${facet.id}" aria-expanded="false">Show all ${facet.options.length}</button>`
      : '';
    return `<fieldset class="facet" data-facet="${facet.id}"><legend>${esc(facet.label)}</legend>${options}${more}</fieldset>`;
  }).join('');
}

function updateFacets(pool) {
  for (const facet of activeFacets) {
    const fieldset = el.facets.querySelector(`[data-facet="${facet.id}"]`);
    if (!fieldset) continue;
    const selected = state.filters.get(facet.id) ?? new Set();
    const counts = new Map();
    for (const asset of pool) {
      if (!matches(asset, facet.id)) continue;
      for (const value of asset._f[facet.id]) counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    const expanded = state.showAll.has(facet.id);
    for (const option of $$('.option', fieldset)) {
      const input = option.querySelector('input');
      const n = counts.get(input.value) ?? 0;
      input.checked = selected.has(input.value);
      input.disabled = !n && !input.checked;
      option.classList.toggle('is-disabled', input.disabled);
      option.hidden = option.hasAttribute('data-extra') && !expanded && !input.checked;
      option.querySelector('.option-count').innerHTML = `${n}<span class="visually-hidden"> ${n === 1 ? 'asset' : 'assets'}</span>`;
    }
    const more = fieldset.querySelector('[data-more]');
    if (more) {
      more.textContent = expanded ? 'Show fewer' : `Show all ${facet.options.length}`;
      more.setAttribute('aria-expanded', String(expanded));
    }
  }
}

const chip = (attrs, label, group, value) =>
  `<button type="button" class="chip" ${attrs} aria-label="${esc(label)}"><span><span class="chip-group">${esc(group)}:</span> ${esc(value)}</span>${icon('x')}</button>`;

function renderChips() {
  const chips = [];
  const q = state.q.trim();
  if (q) chips.push(chip('data-chip="q"', `Clear search “${q}”`, 'Search', q));
  for (const facet of activeFacets.filter(inPanel)) {
    for (const value of state.filters.get(facet.id) ?? []) {
      const name = facet.name(value);
      chips.push(chip(`data-chip="${facet.id}" data-value="${esc(value)}"`, `Remove filter ${facet.label}: ${name}`, facet.label, name));
    }
  }
  if (chips.length >= 2) chips.push('<button type="button" class="link-button" data-clear-all>Clear all</button>');
  el.chips.innerHTML = chips.join('');
  el.chips.hidden = !chips.length;
}

const metaLine = (asset) => [
  typeInfo(asset.type).label,
  asset.modules?.length ? plural(asset.modules.length, 'module') : '',
  fmtDuration(asset.durationMinutes),
  asset.visibility === 'internal' ? 'Internal' : '',
].filter(Boolean).map(esc).join(' · ');

function card(asset, i = 0) {
  const status = consoleStatus(asset);
  const cover = coverOf(asset);
  const owners = ownersOf(asset);
  const foot = [lcBadge(asset.lifecycle)];
  if (status === 'ready') {
    // In the grid the cover sticker already says this, so the badge only shows in the index view.
    const ready = badge('Console ready', 'ok', 'check');
    foot.push(cover ? `<span class="card-ready">${ready}</span>` : ready);
  } else if (status === 'packaging') {
    foot.push(badge('Packaging', 'warn', 'clock'));
  }
  const ownerText = owners.length ? `Owners: ${owners.join(', ')}` : 'Owner needed';

  return `<li>
    <article class="card">
      ${cover ? `<figure class="card-cover">
        <img src="${esc(cover.src)}" alt="" width="1600" height="1000" loading="lazy" decoding="async">
        ${status === 'ready' ? '<span class="sticker">Runs on MicroHack</span>' : ''}
      </figure>` : `<div class="card-cover card-cover-empty" aria-hidden="true"><span class="type-tile">${icon(typeInfo(asset.type).icon)}</span>${esc(typeInfo(asset.type).label)}</div>`}
      <div class="card-body">
        <p class="card-meta">${pad(i + 1)} · ${metaLine(asset)}</p>
        <h3 class="card-title"><a href="#/asset/${esc(asset.slug)}" data-asset="${esc(asset.slug)}">${esc(asset.title)}</a></h3>
        <p class="card-summary">${esc(asset.summary)}</p>
        <div class="card-foot">
          ${foot.join('')}
          <span class="avatars" title="${esc(ownerText)}">${owners.map((h) => avatar(h)).join('')}<span class="visually-hidden">${esc(ownerText)}</span></span>
        </div>
      </div>
    </article>
  </li>`;
}

/* Type tabs sit above the toolbar and drive the type facet. */

function renderTypeTabs() {
  const facet = activeFacets.find((f) => f.id === 'type');
  el.typeTabs.hidden = !facet;
  if (!facet) return;
  const tab = (value, label) => `<button type="button" class="type-tab" data-type="${esc(value)}" aria-pressed="false">${esc(label)}<span class="tab-count"></span></button>`;
  el.typeTabs.innerHTML = tab('', 'All') + facet.options.map((v) => tab(v, `${typeInfo(v).label}s`)).join('');
}

function updateTypeTabs(pool) {
  if (el.typeTabs.hidden) return;
  const selected = state.filters.get('type');
  const counts = new Map();
  let all = 0;
  for (const asset of pool) {
    if (!matches(asset, 'type')) continue;
    all += 1;
    for (const value of asset._f.type) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  for (const button of $$('.type-tab', el.typeTabs)) {
    const value = button.dataset.type;
    const n = value ? counts.get(value) ?? 0 : all;
    const pressed = value ? Boolean(selected?.has(value)) : !selected?.size;
    button.setAttribute('aria-pressed', String(pressed));
    button.disabled = !n && !pressed;
    button.querySelector('.tab-count').innerHTML = `<span class="visually-hidden">, </span>${n}`;
  }
}

/* Covers resolve from coarse pixel blocks to the full image the first time they scroll into view. */

const mosaic = (() => {
  const enabled = 'IntersectionObserver' in window
    && !matchMedia('(prefers-reduced-motion: reduce)').matches
    && Boolean(document.createElement('canvas').getContext?.('2d'));
  const revealed = new Set();
  if (!enabled) return { observe() {} };
  document.documentElement.classList.add('js-mosaic');

  const show = (figure, src) => {
    figure.querySelector('canvas')?.remove();
    figure.classList.add('is-shown');
    revealed.add(src);
  };

  const play = (figure) => {
    const img = figure.querySelector('img');
    const src = img.getAttribute('src');
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(fallback);
      show(figure, src);
    };
    const fallback = setTimeout(finish, 2000);
    const run = () => {
      const w = figure.clientWidth;
      const h = figure.clientHeight;
      if (done || !w || !h || !img.naturalWidth) {
        finish();
        return;
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      canvas.setAttribute('aria-hidden', 'true');
      figure.append(canvas);
      const ctx = canvas.getContext('2d');
      const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      const sw = w / scale;
      const sh = h / scale;
      const sx = (img.naturalWidth - sw) / 2;
      const steps = [32, 16, 8, 4];
      const small = document.createElement('canvas');
      const sctx = small.getContext('2d');
      let n = 0;
      const frame = () => {
        if (done || n >= steps.length) {
          finish();
          return;
        }
        const block = steps[n];
        small.width = Math.max(1, Math.ceil(w / block));
        small.height = Math.max(1, Math.ceil(h / block));
        sctx.drawImage(img, sx, 0, sw, sh, 0, 0, small.width, small.height);
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(small, 0, 0, small.width, small.height, 0, 0, w, h);
        n += 1;
        setTimeout(frame, 90);
      };
      frame();
    };
    if (img.complete && img.naturalWidth) run();
    else {
      img.addEventListener('load', run, { once: true });
      img.addEventListener('error', finish, { once: true });
    }
  };

  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      io.unobserve(entry.target);
      play(entry.target);
    }
  }, { rootMargin: '0px 0px -10% 0px' });

  return {
    // render() replaces every card, so the previous targets are gone and can be dropped.
    observe(root) {
      io.disconnect();
      if (root.classList.contains('is-index')) return;
      for (const figure of $$('.card-cover', root)) {
        const src = figure.querySelector('img')?.getAttribute('src');
        if (!src || revealed.has(src)) figure.classList.add('is-shown');
        else io.observe(figure);
      }
    },
  };
})();

function syncSearch() {
  if (el.search.value !== state.q) el.search.value = state.q;
  const has = el.search.value.length > 0;
  el.form.classList.toggle('has-value', has);
  el.searchClear.hidden = !has;
}

function render() {
  if (!state.data) return;
  const { pool, scores } = searchPool();
  const shown = pool.filter((asset) => matches(asset)).sort(SORTS[state.sort](scores));
  const index = state.view === 'index';
  el.results.innerHTML = shown.map(card).join('');
  el.results.classList.toggle('is-index', index);
  el.results.hidden = !shown.length;
  el.empty.hidden = shown.length > 0;
  el.viewGrid.setAttribute('aria-pressed', String(!index));
  el.viewIndex.setAttribute('aria-pressed', String(index));
  updateTypeTabs(pool);
  updateFacets(pool);
  renderChips();

  const q = state.q.trim();
  const filters = filterCount();
  const panel = panelCount();
  const total = state.assets.length;
  const base = !q && !filters ? plural(total, 'asset') : `${shown.length} of ${plural(total, 'asset')}`;
  el.count.textContent = q ? `${base} for “${q}”` : base;
  el.clearAll.hidden = !panel;
  el.filtersCount.textContent = panel ? String(panel) : '';
  el.filtersToggle.setAttribute('aria-label', panel ? `Filters, ${panel} selected` : 'Filters');
  el.emptyClear.textContent = q && filters ? 'Clear search and filters' : q ? 'Clear search' : 'Clear filters';
  el.sort.value = state.sort;
  mosaic.observe(el.results);
  writeUrl();
}

function clearSearch() {
  state.q = '';
  syncSearch();
}

function focusCatalogTitle() {
  el.catalogTitle.tabIndex = -1;
  el.catalogTitle.focus({ preventScroll: true });
}

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Catalog events */

let searchTimer;
el.search.addEventListener('input', () => {
  state.q = el.search.value;
  syncSearch();
  clearTimeout(searchTimer);
  searchTimer = setTimeout(render, 120);
});

el.search.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !el.search.value) return;
  event.preventDefault();
  clearTimeout(searchTimer);
  clearSearch();
  render();
});

el.form.addEventListener('submit', (event) => {
  event.preventDefault();
  clearTimeout(searchTimer);
  state.q = el.search.value;
  render();
  $('#catalog')?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
});

el.searchClear.addEventListener('click', () => {
  clearTimeout(searchTimer);
  clearSearch();
  render();
  el.search.focus();
});

el.sort.addEventListener('change', () => {
  state.sort = Object.hasOwn(SORTS, el.sort.value) ? el.sort.value : 'match';
  render();
});

el.facets.addEventListener('change', (event) => {
  const input = event.target.closest('input[type="checkbox"]');
  if (!input) return;
  const set = state.filters.get(input.name) ?? new Set();
  if (input.checked) set.add(input.value);
  else set.delete(input.value);
  if (set.size) state.filters.set(input.name, set);
  else state.filters.delete(input.name);
  render();
});

el.facets.addEventListener('click', (event) => {
  const more = event.target.closest('[data-more]');
  if (!more) return;
  const id = more.dataset.more;
  if (state.showAll.has(id)) state.showAll.delete(id);
  else state.showAll.add(id);
  updateFacets(searchPool().pool);
});

el.chips.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  const index = $$('.chip', el.chips).indexOf(button);
  if (button.hasAttribute('data-clear-all')) {
    clearSearch();
    state.filters = keepType();
  } else if (button.dataset.chip === 'q') {
    clearSearch();
  } else {
    const set = state.filters.get(button.dataset.chip);
    set?.delete(button.dataset.value);
    if (set && !set.size) state.filters.delete(button.dataset.chip);
  }
  render();
  const remaining = $$('.chip', el.chips);
  if (index >= 0 && remaining.length) remaining[Math.min(index, remaining.length - 1)].focus();
  else focusCatalogTitle();
});

el.clearAll.addEventListener('click', () => {
  state.filters = keepType();
  render();
  el.facets.querySelector('input:not(:disabled)')?.focus();
});

el.typeTabs.addEventListener('click', (event) => {
  const button = event.target.closest('.type-tab');
  if (!button || button.disabled) return;
  const value = button.dataset.type;
  if (value) state.filters.set('type', new Set([value]));
  else state.filters.delete('type');
  render();
});

for (const [button, view] of [[el.viewGrid, 'grid'], [el.viewIndex, 'index']]) {
  button.addEventListener('click', () => {
    if (state.view === view) return;
    state.view = view;
    render();
  });
}

el.emptyClear.addEventListener('click', () => {
  clearSearch();
  state.filters = new Map();
  render();
  focusCatalogTitle();
});

el.filtersToggle.addEventListener('click', () => {
  const open = !el.filters.classList.contains('is-open');
  el.filters.classList.toggle('is-open', open);
  el.filtersToggle.setAttribute('aria-expanded', String(open));
});

/* Asset sheet: header, actions, facts */

const section = (title, iconName, html) =>
  (html ? `<section class="sheet-section"><h3>${icon(iconName)}${esc(title)}</h3>${html}</section>` : '');

const callout = (iconName, title, body, warn = false) =>
  `<div class="callout${warn ? ' callout-warn' : ''}">${icon(iconName)}<div><strong>${esc(title)}</strong><p>${body}</p></div></div>`;

const tagList = (list, muted = false) => (list?.length
  ? `<div class="tags">${list.map((t) => `<span class="tag${muted ? ' tag-muted' : ''}">${esc(t)}</span>`).join('')}</div>`
  : '');

const paragraphs = (text) => String(text ?? '')
  .split(/\n\s*\n/)
  .map((p) => p.trim())
  .filter(Boolean)
  .map((p) => `<p>${esc(p)}</p>`)
  .join('');

const assetLink = (asset) => `<a href="#/asset/${esc(asset.slug)}" data-asset="${esc(asset.slug)}">${esc(asset.title)}</a>`;

function sheetHeader(asset) {
  const type = typeInfo(asset.type);
  const status = consoleStatus(asset);
  const badges = [lcBadge(asset.lifecycle)];
  if (status !== 'not-applicable' && CONSOLE[status]) {
    badges.push(badge(esc(CONSOLE[status].label), CONSOLE[status].tone, CONSOLE[status].icon));
  }
  if (asset.visibility === 'internal') badges.push(badge('Internal', '', 'lock'));
  const admission = ADMISSION[asset.admission?.status];
  if (admission) badges.push(badge(esc(admission.label), admission.tone, 'shield'));
  const cover = coverOf(asset);
  return `
    ${cover ? `<figure class="sheet-cover"><img src="${esc(cover.src)}" alt="${esc(cover.alt)}" width="1600" height="1000" decoding="async"></figure>` : ''}
    <div class="sheet-type"><span class="type-tile">${icon(type.icon)}</span>${esc(type.label)}</div>
    <h2 id="asset-title" tabindex="-1">${esc(asset.title)}</h2>
    <p class="sheet-summary">${esc(asset.summary)}</p>
    <div class="badges">${badges.join('')}</div>`;
}

function sheetActions(asset) {
  const slug = encodeURIComponent(asset.slug);
  const manifest = typeof asset.manifestPath === 'string' ? encodePath(asset.manifestPath) : '';
  const actions = [];
  if (consoleStatus(asset) !== 'not-applicable') {
    actions.push(`<a class="button button-primary" href="${repoUrl(`issues/new?template=request-session.yml&asset=${slug}`)}">${icon('calendar')}Request a session</a>`);
  }
  const links = [['guide', 'Open the guide', 'book'], ['demo', 'Open the demo', 'play'], ['video', 'Watch the video', 'play'], ['deck', 'View the deck', 'board']];
  for (const [key, label, iconName] of links) {
    const url = safeUrl(asset.links?.[key]);
    if (url) actions.push(`<a class="button" href="${esc(url)}">${icon(iconName)}${label}</a>`);
  }
  actions.push(`<a class="button button-quiet" href="${repoUrl(`issues/new?template=report-drift.yml&asset=${slug}`)}">${icon('flag')}Report drift</a>`);
  if (manifest) {
    actions.push(`<a class="button button-quiet" href="${repoUrl(`blob/main/${manifest}`)}">${icon('file')}View manifest</a>`);
    actions.push(`<a class="button button-quiet" href="${repoUrl(`edit/main/${manifest}`)}">${icon('edit')}Propose a refresh</a>`);
  }
  return `<div class="sheet-actions">${actions.join('')}</div>`;
}

function nextStep(asset) {
  const status = consoleStatus(asset);
  const runtime = esc(state.data.hub.runtime?.name ?? 'the MicroHack console');
  if (status === 'ready') {
    return callout('server', 'Ready to run on the console', `Request a session and a runtime owner schedules it on the ${runtime}. Each participant gets their own lab environment.`);
  }
  if (status === 'packaging') {
    return callout('clock', 'Being packaged for the console', 'The owner is adapting it to the console contract. Request a session to register interest.');
  }
  if (status === 'not-started') {
    return callout('alert', 'Not packaged for the console yet', 'Run <code>copilot --agent microhack-packager</code> in the asset’s repository to draft the console packaging, then review it with the owner.', true);
  }
  if (asset.hostname && asset.hosting) {
    const where = TARGETS[asset.hosting.target] ?? 'its own hosting';
    const verb = asset.hosting.status === 'active' ? 'Runs' : 'Planned to run';
    return callout('globe', 'Hosted outside the console', `${verb} at <span class="mono">${esc(asset.hostname)}</span> on ${esc(where)}. Ask the owner before using it with customers.`);
  }
  if (asset.type === 'building-block') {
    return callout('cube', 'A building block for other assets', 'Reuse it inside labs and bootcamps rather than delivering it on its own.');
  }
  if (asset.type === 'skill') {
    return callout('terminal', 'A skill for your coding agent', 'Install it in GitHub Copilot CLI and use it while you build or package assets.');
  }
  return callout('book', 'Use it directly', 'It isn’t delivered through the console. Follow the guide or ask the owner.');
}

function deprecationNotice(asset) {
  const d = asset.deprecation;
  if (!d) return '';
  const removeAfter = parseDate(d.removeAfter);
  const successor = asset.supersededBy ? state.bySlug.get(asset.supersededBy) : null;
  const body = [
    esc(d.reason),
    removeAfter ? `It will be removed after ${esc(fmtDate(removeAfter))}.` : '',
    successor ? `Use ${assetLink(successor)} instead.` : '',
  ].filter(Boolean).join(' ');
  return callout('alert', asset.lifecycle === 'retired' ? 'Retired' : 'Deprecated', body, true);
}

function dueInfo(asset) {
  const st = lifecycle.get(asset.lifecycle) ?? {};
  if (asset.lifecycle === 'incubating' && st.maxDays) {
    const start = parseDate(asset.admission?.date);
    return start ? { label: 'Promote or deprecate by', date: addDays(start, st.maxDays) } : null;
  }
  if ((asset.lifecycle === 'preview' || asset.lifecycle === 'verified') && st.freshnessDays) {
    const last = parseDate(asset.lastVerified);
    return { label: 'Re-verify by', date: last ? addDays(last, st.freshnessDays) : null };
  }
  if (asset.lifecycle === 'deprecated') {
    const date = parseDate(asset.deprecation?.removeAfter);
    return date ? { label: 'Removal after', date } : null;
  }
  return null;
}

function facts(asset) {
  const items = [];
  const add = (label, html, wide = false) => {
    if (html) items.push(`<div${wide ? ' class="wide"' : ''}><dt>${esc(label)}</dt><dd>${html}</dd></div>`);
  };
  const st = lifecycle.get(asset.lifecycle);
  add('Lifecycle', `${lcBadge(asset.lifecycle)}${st?.console ? ` <span class="muted small">Console label: ${esc(st.console)}</span>` : ''}${st?.meaning ? `<p class="muted">${esc(st.meaning)}</p>` : ''}`, true);
  const due = dueInfo(asset);
  if (due) {
    const overdue = due.date && due.date < today();
    add(due.label, !due.date
      ? '<span class="warn-text">Not yet verified</span>'
      : `<span${overdue ? ' class="danger-text"' : ''}>${esc(fmtDate(due.date))}${overdue ? ' · overdue' : ''}</span>`);
  }
  add('Duration', esc(fmtDuration(asset.durationMinutes)));
  add('Level', esc(LEVELS[asset.audience?.level] ?? ''));
  add('Delivery', esc((asset.delivery?.modes ?? []).map((m) => MODES[m] ?? m).join(', ')));
  add('Last verified', asset.lastVerified ? esc(fmtDate(parseDate(asset.lastVerified))) : '<span class="muted">Not yet</span>');
  add('Audience', esc((asset.audience?.personas ?? []).join(', ')), true);
  add('Products', tagList(asset.products), true);
  add('Tags', tagList(asset.tags, true), true);
  return `<dl class="facts">${items.join('')}</dl>`;
}

function modulesList(asset) {
  const modules = asset.modules ?? [];
  if (!modules.length) return '';
  return `<ol class="modules">${modules.map((m) => {
    const meta = [fmtDuration(m.minutes), LEVELS[m.level]].filter(Boolean).join(' · ');
    return `<li><span>${esc(m.title)}</span>${meta ? `<span class="module-meta">${esc(meta)}</span>` : ''}</li>`;
  }).join('')}</ol>`;
}

/* Asset sheet: console, people, lineage, governance, source */

function dl(rows) {
  const html = rows
    .filter(([, value]) => value)
    .map(([label, value, wide]) => `<div${wide ? ' class="wide"' : ''}><dt>${esc(label)}</dt><dd>${value}</dd></div>`)
    .join('');
  return html ? `<dl class="facts">${html}</dl>` : '';
}

const profile = (h) => `<a href="https://github.com/${h}">${esc(h)}</a>`;

function costOf(asset) {
  const mh = asset.delivery?.microhack;
  const c = mh?.estimatedDailyCostUsd ?? {};
  const cost = {
    perLab: Math.max(0, Number(c.perLab) || 0),
    perSub: Math.max(0, Number(c.perSubscription) || 0),
    global: Math.max(0, Number(c.global) || 0),
    lps: Math.max(0, Math.floor(Number(mh?.labsPerSubscription) || 0)),
  };
  return cost.perLab || cost.perSub || cost.global ? cost : null;
}

const estimatorHtml = () => `
  <div class="estimator" data-estimator>
    <h4>Cost estimate</h4>
    <p class="muted small">Estimated Azure cost from the asset’s lab-defaults.json. Actual cost depends on region and usage.</p>
    <div class="estimator-row">
      <label class="field">Participants<input type="number" inputmode="numeric" min="1" max="500" step="1" value="20" data-est="participants"></label>
      <label class="field">Days<input type="number" inputmode="numeric" min="1" max="30" step="1" value="1" data-est="days"></label>
      <div class="estimate-out"><output class="estimate" data-est-total></output><span class="estimate-break" data-est-break></span></div>
    </div>
  </div>`;

function wireEstimator(asset) {
  const root = el.body.querySelector('[data-estimator]');
  const cost = costOf(asset);
  if (!root || !cost) return;
  const people = root.querySelector('[data-est="participants"]');
  const days = root.querySelector('[data-est="days"]');
  const read = (input) => {
    const v = Math.round(Number(input.value));
    if (!input.value || !Number.isFinite(v)) return Number(input.defaultValue);
    return Math.min(Math.max(v, Number(input.min)), Number(input.max));
  };
  const update = () => {
    const p = read(people);
    const d = read(days);
    const subs = cost.perSub ? (cost.lps ? Math.ceil(p / cost.lps) : 1) : 0;
    const daily = p * cost.perLab + subs * cost.perSub + cost.global;
    const parts = [];
    if (cost.perLab) parts.push(`${plural(p, 'lab')} × ${fmtRate(cost.perLab)}`);
    if (cost.perSub) parts.push(`${plural(subs, 'subscription')} × ${fmtRate(cost.perSub)}`);
    if (cost.global) parts.push(`${fmtRate(cost.global)} event-wide`);
    root.querySelector('[data-est-total]').textContent = `≈ ${fmtTotal(daily * d)}`;
    root.querySelector('[data-est-break]').textContent = `${parts.join(' + ')} per day${d > 1 ? `, × ${d} days` : ''}`;
  };
  root.addEventListener('input', update);
  root.addEventListener('change', (event) => {
    const input = event.target.closest('[data-est]');
    if (input) input.value = String(read(input));
    update();
  });
  update();
}

function consoleSection(asset) {
  const mh = asset.delivery?.microhack;
  const status = consoleStatus(asset);
  if (!mh || status === 'not-applicable') return '';
  const info = CONSOLE[status] ?? { label: cap(status), tone: '', icon: 'server' };
  const access = mh.participantAccess;
  const risky = access?.azure === 'contributor' || access?.azure === 'owner';
  const accessHtml = access?.azure
    ? `${risky ? badge(esc(ACCESS[access.azure]), 'warn', 'alert') : esc(ACCESS[access.azure] ?? access.azure)}${access.justification ? `<p class="muted">${esc(access.justification)}</p>` : ''}`
    : '';
  const rows = [
    ['Content pack', mh.contentPack ? (mh.contentPack === '/' ? 'Repository root' : `<span class="mono">${esc(mh.contentPack)}</span>`) : ''],
    ['Deployment', esc(DEPLOYMENT[mh.deploymentType] ?? '')],
    ['Hooks', mh.hooks?.length ? `<div class="tags">${mh.hooks.map((h) => `<span class="tag tag-muted mono">${esc(h)}</span>`).join('')}</div>` : ''],
    ['Labs per subscription', mh.labsPerSubscription ? esc(mh.labsPerSubscription) : ''],
    ['Entra groups', mh.groups?.length ? esc(mh.groups.join(', ')) : ''],
    ['Participant Azure access', accessHtml, true],
  ];
  const cost = costOf(asset);
  if (status === 'not-started' && !rows.some(([, v]) => v) && !cost) return '';
  const body = dl([['Status', badge(esc(info.label), info.tone, info.icon)], ...rows]) + (cost ? estimatorHtml() : '');
  return section('Run it on MicroHack', 'server', `<div class="box">${body}</div>`);
}

function ownersSection(asset) {
  const o = asset.owners ?? {};
  const people = [[o.primary, 'Primary owner'], [o.backup, 'Backup owner']].filter(([h]) => typeof h === 'string' && HANDLE.test(h));
  const list = people.length
    ? `<ul class="people">${people.map(([h, role]) => `<li class="person">${avatar(h, true)}<span>${profile(h)}<small>${role}</small></span></li>`).join('')}</ul>`
    : '<p class="muted">No owner yet. Every asset needs a named owner before admission.</p>';
  const notes = [];
  if (o.confirmed === false) notes.push('Not yet confirmed by the people named.');
  if (people.length && !o.backup) notes.push('No backup owner yet. One is required before Preview.');
  const note = notes.length ? `<p class="sheet-note muted small">${notes.join(' ')}</p>` : '';
  return section(o.confirmed === false ? 'Proposed owners' : 'Owners', 'users', list + note);
}

function lineageSection(asset) {
  const from = asset.derivedFrom ? state.bySlug.get(asset.derivedFrom) : null;
  const into = (asset.derivedAssets ?? []).map((slug) => state.bySlug.get(slug)).filter(Boolean);
  const next = asset.supersededBy ? state.bySlug.get(asset.supersededBy) : null;
  return section('Lineage', 'branch', dl([
    ['Derived from', from ? assetLink(from) : ''],
    ['Remixed into', into.map(assetLink).join(', ')],
    ['Superseded by', next ? assetLink(next) : ''],
  ]));
}

function dependenciesSection(asset) {
  const deps = asset.dependencies ?? [];
  if (!deps.length) return '';
  const now = today();
  const items = deps.map((d) => {
    const retires = parseDate(d.retires);
    let retire = '';
    if (retires) {
      const days = Math.round((retires - now) / DAY);
      retire = badge(`${days < 0 ? 'Retired' : 'Retires'} ${esc(fmtDate(retires))}`, days < 0 ? 'danger' : days <= 90 ? 'warn' : '', 'calendar');
    }
    const note = d.note ? `<span class="dep-note muted small">${esc(d.note)}</span>` : '';
    return `<li>${icon(DEP_ICON[d.kind] ?? 'layers')}<div class="dep"><strong>${esc(d.name)}</strong><span class="tag tag-muted">${esc(DEP_KINDS[d.kind] ?? d.kind)}</span>${retire}${note}</div></li>`;
  });
  return section('Dependencies', 'cube', `<ul class="plain-list">${items.join('')}</ul>`);
}

function gapsSection(asset) {
  const gaps = asset.knownGaps ?? [];
  if (!gaps.length) return '';
  return section('Known gaps', 'alert', `<ul class="plain-list gap-list">${gaps.map((g) => `<li>${icon('alert')}<span>${esc(g)}</span></li>`).join('')}</ul>`);
}

function admissionSection(asset) {
  const a = asset.admission;
  if (!a) return '';
  const info = ADMISSION[a.status] ?? { label: cap(a.status), tone: '' };
  const deciders = (a.decidedBy ?? []).filter((h) => typeof h === 'string' && HANDLE.test(h));
  return section('Admission', 'shield', dl([
    ['Status', badge(esc(info.label), info.tone, 'shield')],
    ['Date', esc(fmtDate(parseDate(a.date)))],
    ['Decided by', deciders.map(profile).join(', ')],
    ['Issue', Number.isInteger(a.issue) ? `<a href="${repoUrl(`issues/${a.issue}`)}">#${a.issue}</a>` : ''],
    ['Note', esc(a.note ?? ''), true],
  ]));
}

function hostingSection(asset) {
  const h = asset.hosting;
  if (!h || h.target === 'none') return '';
  const live = h.status === 'active' && asset.hostnameLive === true;
  const host = asset.hostname
    ? `${live ? `<a class="mono" href="https://${esc(asset.hostname)}">${esc(asset.hostname)}</a>` : `<span class="mono">${esc(asset.hostname)}</span>`} ${badge(live ? 'Live' : 'Planned', live ? 'ok' : '')}`
    : '';
  return section('Hosting', 'globe', dl([
    ['Address', host, true],
    ['Runs on', esc(TARGETS[h.target] ?? h.target)],
    ['Origin', !asset.sourceRestricted && h.origin ? `<span class="mono">${esc(h.origin)}</span>` : ''],
  ]));
}

function sourceSection(asset) {
  const s = asset.source ?? {};
  const rows = [];
  if (asset.sourceRestricted || typeof s.repo !== 'string' || !REPO.test(s.repo)) {
    rows.push(['Repository', `<span class="inline-icon">${icon('lock')}Source restricted. Ask the owner for access.</span>`, true]);
  } else {
    const ref = s.ref ? encodePath(s.ref) : 'HEAD';
    rows.push(['Repository', `<a href="https://github.com/${s.repo}">${esc(s.repo)}</a>`]);
    if (s.ref) rows.push(['Ref', `<span class="mono">${esc(s.ref)}</span>`]);
    if (s.paths?.length) {
      const paths = s.paths.map((p) => `<li>${icon('file')}<a class="mono" href="https://github.com/${s.repo}/tree/${ref}/${encodePath(p)}">${esc(p)}</a></li>`);
      rows.push(['Paths', `<ul class="plain-list">${paths.join('')}</ul>`, true]);
    }
  }
  const unlicensed = !s.license || String(s.license).toLowerCase() === 'none';
  rows.push(['Licence', unlicensed
    ? '<span class="warn-text">None yet</span><p class="muted">Ask the owner before reusing it outside this catalog.</p>'
    : `<span class="mono">${esc(s.license)}</span>`, true]);
  return section('Source', 'code', dl(rows));
}

function sheetHtml(asset) {
  const main = [
    sheetHeader(asset),
    sheetActions(asset),
    nextStep(asset),
    deprecationNotice(asset),
    asset.description ? `<div class="sheet-description">${paragraphs(asset.description)}</div>` : '',
    section('Modules', 'book', modulesList(asset)),
    gapsSection(asset),
    dependenciesSection(asset),
    lineageSection(asset),
  ];
  const side = [
    consoleSection(asset),
    section('At a glance', 'layers', facts(asset)),
    ownersSection(asset),
    sourceSection(asset),
    hostingSection(asset),
    admissionSection(asset),
  ];
  return `<div class="sheet-main">${main.join('')}</div><aside class="sheet-side" aria-label="Details">${side.join('')}</aside>`;
}

/* Routing and the asset dialog */

const baseTitle = document.title;
let openSlug = null;

const routeSlug = () => ROUTE.exec(location.hash)?.[1] ?? null;
const stripRoute = () => history.replaceState(history.state, '', `${location.pathname}${location.search}`);

function openAsset(asset) {
  openSlug = asset.slug;
  el.body.innerHTML = sheetHtml(asset);
  el.body.scrollTop = 0;
  el.crumb.textContent = `catalog/assets/${asset.slug}.yaml`;
  wireEstimator(asset);
  if (!el.dialog.open) el.dialog.showModal();
  document.documentElement.classList.add('sheet-open');
  document.title = `${asset.title} · ${state.data.hub.name ?? 'IT4SE'}`;
  $('#asset-title', el.body)?.focus({ preventScroll: true });
}

function restoreFocus() {
  let target = lastFocus && document.contains(lastFocus) ? lastFocus : null;
  if (!target && openSlug) target = el.results.querySelector(`a[data-asset="${CSS.escape(openSlug)}"]`);
  lastFocus = null;
  target?.focus();
}

function syncRoute() {
  if (!state.data) return;
  const slug = routeSlug();
  const asset = slug ? state.bySlug.get(slug) : null;
  if (asset) {
    if (!(el.dialog.open && openSlug === asset.slug)) openAsset(asset);
    return;
  }
  if (location.hash.startsWith('#/asset/')) {
    stripRoute();
    announce('That asset isn’t in the catalog.');
  }
  if (el.dialog.open) {
    dialogPushed = false;
    el.dialog.close();
  }
}

function showAsset(asset, origin) {
  const url = `${location.pathname}${location.search}#/asset/${asset.slug}`;
  if (el.dialog.open) {
    history.replaceState(history.state, '', url);
  } else {
    lastFocus = origin ?? null;
    history.pushState({ asset: asset.slug }, '', url);
    dialogPushed = true;
  }
  openAsset(asset);
}

document.addEventListener('click', (event) => {
  const link = event.target.closest?.('a[data-asset]');
  if (!link || event.defaultPrevented || event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const asset = state.bySlug.get(link.dataset.asset);
  if (!asset) return;
  event.preventDefault();
  showAsset(asset, link);
});

el.dialog.addEventListener('close', () => {
  document.documentElement.classList.remove('sheet-open');
  document.title = baseTitle;
  if (routeSlug()) {
    if (dialogPushed) history.back();
    else stripRoute();
  }
  dialogPushed = false;
  restoreFocus();
  openSlug = null;
});

el.dialog.addEventListener('click', (event) => {
  if (event.target !== el.dialog) return;
  const r = el.dialog.getBoundingClientRect();
  const inside = event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom;
  if (!inside) el.dialog.close();
});

el.close.addEventListener('click', () => el.dialog.close());
window.addEventListener('popstate', syncRoute);
window.addEventListener('hashchange', syncRoute);

/* Hub sections: stats, value streams, domain, governance and roles */

const fill = (selector, html) => {
  const node = $(selector);
  if (node) node.innerHTML = html;
  return node;
};

function renderStats(stats = {}) {
  const items = [
    ['Assets', stats.assets],
    ['Console-ready', stats.consoleReady],
    ['Products', stats.products],
    ['Owners', stats.owners],
  ].filter(([, n]) => Number.isFinite(n));
  fill('#stats', items.map(([label, n]) => `<div><dt>${label}</dt><dd>${esc(n)}</dd></div>`).join(''));
}

function renderStreams(streams = []) {
  fill('#streams', streams.map((s, i) => `
    <li class="stream">
      <div class="stream-head"><span class="stream-num">${pad(i + 1)}</span><span class="stream-inspired">IT4IT: ${esc(s.inspiredBy)}</span></div>
      <h3>${esc(s.name)}</h3>
      <p>${esc(s.summary)}</p>
      <ol class="stepper">${(s.steps ?? []).map((step) => `<li>${esc(step)}</li>`).join('')}</ol>
    </li>`).join(''));
}

function renderDomain(domain, assets) {
  if (!domain?.apex) return;
  $('#domain-apex').textContent = domain.apex;
  const status = $('#domain-status');
  const live = domain.status === 'active';
  status.className = `badge ${live ? 'badge-ok' : 'badge-warn'}`;
  status.textContent = live ? 'Live' : cap(domain.status ?? 'proposed');
  $('#domain-note').textContent = domain.note ?? '';

  const hosted = assets.filter((a) => a.hostname).sort((a, b) => collator.compare(a.hostname, b.hostname));
  fill('#hosts', [
    `<tr><td><span class="mono">${esc(domain.apex)}</span></td><td data-label="Serves">This catalog</td><td data-label="From">GitHub Pages</td></tr>`,
    ...hosted.map((a) => `<tr><td><span class="mono">${esc(a.hostname)}</span></td><td data-label="Serves">${assetLink(a)}</td><td data-label="From">${esc(TARGETS[a.hosting?.target] ?? a.hosting?.target)}</td></tr>`),
  ].join(''));

  const reserved = $('#domain-reserved');
  if (domain.reserved?.length) {
    reserved.classList.add('reserved');
    reserved.innerHTML = `<span>Reserved for the hub:</span>${domain.reserved.map((r) => `<span class="tag tag-muted mono">${esc(r)}</span>`).join('')}`;
  }

  const alternatives = domain.alternatives ?? [];
  fill('#domain-alternatives', alternatives.map((alt) => `
    <li><strong>${esc(alt.name)}</strong> <span class="mono muted">${esc(alt.example)}</span><p>${esc(alt.tradeoff)}</p></li>`).join(''))
    ?.closest('details')?.toggleAttribute('hidden', !alternatives.length);
}

function limitText(s) {
  if (s.maxDays) return `${s.maxDays} days, then promote or deprecate`;
  if (s.freshnessDays) return `Re-verify every ${s.freshnessDays} days`;
  if (s.noticeDays) return `At least ${s.noticeDays} days’ notice`;
  return '';
}

function renderLifecycle(states = [], promotions = [], counts = {}) {
  fill('#lifecycle', states.map((s) => {
    const n = Number(counts[s.id]) || 0;
    const limit = limitText(s);
    return `
      <li class="track-step lc-${esc(s.id)}">
        <span class="track-dot" aria-hidden="true"></span>
        <div class="track-name">${esc(s.name)}<span class="track-count">${n}<span class="visually-hidden"> ${n === 1 ? 'asset' : 'assets'}</span></span></div>
        <div class="track-console">Console: ${esc(s.console)}</div>
        <p>${esc(s.meaning)}</p>
        ${limit ? `<p class="track-limit">${esc(limit)}</p>` : ''}
      </li>`;
  }).join(''));
  fill('#promotions', promotions.map((p) => `
    <div class="promo">
      <div class="promo-path">${lcBadge(p.from)}${icon('arrow')}<span class="visually-hidden"> to </span>${lcBadge(p.to)}</div>
      <p>${esc(p.needs)}</p>
    </div>`).join(''));
}

const ACTION_TONE = { deprecate: 'orange', 'unlist now': 'danger', 'unlist until fixed': 'warn' };

function renderRules(gates = [], triggers = []) {
  fill('#gates', gates.map((g, i) => `
    <li class="gate"><span class="gate-num">${pad(i + 1)}</span><h4>${esc(g.name)}</h4><p>${esc(g.rule)}</p></li>`).join(''));
  fill('#triggers', triggers.map((t) => `
    <tr><th scope="row">${esc(t.name)}</th><td data-label="When">${esc(t.rule)}</td><td data-label="Action">${badge(esc(t.action), ACTION_TONE[String(t.action).toLowerCase()] ?? '')}</td></tr>`).join(''));
}

const KEY_ROLES = new Set(['moderator', 'runtime-owner']);

function renderRoles(roles = []) {
  fill('#roles-grid', roles.map((r) => {
    const people = (r.people ?? []).filter((h) => typeof h === 'string' && HANDLE.test(h));
    const flags = [];
    if (r.interim) flags.push(badge('Interim', 'warn'));
    if (Array.isArray(r.people) && !people.length) flags.push(badge(`Open${r.minimum ? ` · needs ${r.minimum}` : ''}`, 'warn', 'alert'));
    const who = people.length
      ? `<div class="role-people">${people.map((h) => `<span class="role-person">${avatar(h)}${profile(h)}</span>`).join('')}</div>`
      : '';
    return `
      <li class="role${KEY_ROLES.has(r.id) ? ' is-key' : ''}">
        <div class="role-head"><h3>${esc(r.name)}</h3>${flags.join('')}</div>
        <p>${esc(r.summary)}</p>
        ${who}
      </li>`;
  }).join(''));
}

const RACI = {
  'A/R': ['raci-ar', 'Accountable and responsible'],
  A: ['raci-a', 'Accountable'],
  R: ['raci-r', 'Responsible'],
  C: ['raci-c', 'Consulted'],
  I: ['raci-i', 'Informed'],
};

function renderRaci(raci, roles = []) {
  const table = $('#raci');
  if (!table || !raci?.roles?.length) return;
  const names = new Map(roles.map((r) => [r.id, r.name]));
  const head = `<thead><tr><th scope="col">Activity</th>${raci.roles.map((id) => `<th scope="col">${esc(names.get(id) ?? id)}</th>`).join('')}</tr></thead>`;
  const rows = (raci.activities ?? []).map((activity) => {
    const cells = raci.roles.map((id) => {
      const code = activity.assign?.[id];
      const info = Object.hasOwn(RACI, code ?? '') ? RACI[code] : null;
      return info
        ? `<td><span class="raci-cell ${info[0]}" title="${info[1]}" aria-hidden="true">${esc(code)}</span><span class="visually-hidden">${info[1]}</span></td>`
        : '<td><span class="raci-cell raci-none" aria-hidden="true">–</span><span class="visually-hidden">None</span></td>';
    });
    return `<tr><th scope="row">${esc(activity.name)}</th>${cells.join('')}</tr>`;
  });
  $$('thead, tbody', table).forEach((node) => node.remove());
  table.insertAdjacentHTML('beforeend', `${head}<tbody>${rows.join('')}</tbody>`);
}

const runtimeUrl = () => safeUrl(state.data?.hub?.runtime?.url) ?? safeUrl($('a[data-runtime]')?.href);

function renderLinks(hub) {
  for (const link of $$('a[data-repo-path]')) link.href = repoUrl(link.dataset.repoPath);
  const runtime = safeUrl(hub.runtime?.url);
  if (runtime) {
    for (const link of $$('a[data-runtime]')) link.href = runtime;
    const host = new URL(runtime).host;
    for (const node of $$('[data-runtime-host]')) node.textContent = host;
  }
  const contract = safeUrl(hub.runtime?.contract);
  const contractLink = $('#contract-link');
  if (contract && contractLink) contractLink.href = contract;
}

function renderGenerated(iso) {
  const date = typeof iso === 'string' ? new Date(iso) : null;
  if (!date || Number.isNaN(date.getTime())) return;
  fill('#generated', `Catalog generated <time datetime="${esc(date.toISOString())}">${DATE_FMT.format(date)}, ${TIME_FMT.format(date)} UTC</time>`);
}

function renderHub() {
  const { hub, stats, generatedAt } = state.data;
  const steps = [
    () => renderStats(stats),
    () => renderStreams(hub.valueStreams),
    () => renderDomain(hub.domain, state.assets),
    () => renderLifecycle(hub.lifecycle?.states, hub.lifecycle?.promotions, stats?.byLifecycle),
    () => renderRules(hub.admissionGates, hub.retirementTriggers),
    () => renderRoles(hub.roles),
    () => renderRaci(hub.raci, hub.roles),
    () => renderLinks(hub),
    () => renderGenerated(generatedAt),
  ];
  for (const step of steps) {
    try {
      step();
    } catch (error) {
      console.error('IT4SE: could not render a hub section', error);
    }
  }
}

/* Theme, copy buttons, keyboard and init */

const themeToggle = $('#theme-toggle');
const darkScheme = matchMedia('(prefers-color-scheme: dark)');

function storedTheme() {
  try {
    const theme = localStorage.getItem('it4se-theme');
    return theme === 'light' || theme === 'dark' ? theme : null;
  } catch {
    return null;
  }
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  themeToggle?.setAttribute('aria-label', `Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`);
}

applyTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

themeToggle?.addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  try {
    localStorage.setItem('it4se-theme', next);
  } catch {
    // Private browsing can block storage; the theme still applies for this page.
  }
});

darkScheme.addEventListener('change', (event) => {
  if (!storedTheme()) applyTheme(event.matches ? 'dark' : 'light');
});

const copyTimers = new WeakMap();

document.addEventListener('click', async (event) => {
  const button = event.target.closest?.('button[data-copy]');
  const source = button && $(button.dataset.copy);
  if (!source) return;
  try {
    await navigator.clipboard.writeText(source.textContent.trim());
  } catch {
    const range = document.createRange();
    range.selectNodeContents(source);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    announce('Couldn’t copy automatically. The command is selected, so copy it with your keyboard.');
    return;
  }
  const use = $('use', button);
  use?.setAttribute('href', '#i-check');
  button.classList.add('is-copied');
  clearTimeout(copyTimers.get(button));
  copyTimers.set(button, setTimeout(() => {
    use?.setAttribute('href', '#i-copy');
    button.classList.remove('is-copied');
  }, 1600));
  announce('Copied to the clipboard.');
});

document.addEventListener('keydown', (event) => {
  if (event.key !== '/' || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || el.dialog.open) return;
  const target = event.target;
  if (target instanceof Element && (target.isContentEditable || target.closest('input, textarea, select'))) return;
  event.preventDefault();
  el.search.focus();
  el.search.select();
});

document.addEventListener('keydown', (event) => {
  if (event.defaultPrevented || event.altKey || event.shiftKey || !(event.metaKey || event.ctrlKey)) return;
  if (event.key.toLowerCase() !== 'k' || el.dialog.open) return;
  event.preventDefault();
  palette.toggle();
});

document.addEventListener('error', (event) => {
  const img = event.target;
  if (!(img instanceof HTMLImageElement) || !img.classList.contains('avatar')) return;
  const fallback = document.createElement('span');
  fallback.className = img.className;
  fallback.textContent = img.dataset.initials ?? '';
  fallback.setAttribute('aria-hidden', 'true');
  img.replaceWith(fallback);
}, true);

const searchKey = () => JSON.stringify([state.q, state.sort, state.view, [...state.filters].map(([id, values]) => [id, [...values].sort()])]);

window.addEventListener('popstate', () => {
  if (!state.data) return;
  const before = searchKey();
  readUrl();
  if (searchKey() === before) return;
  syncSearch();
  render();
});

/* Hero stack, ready-to-run list and build line */

const readyFirst = (a, b) => (CONSOLE_RANK[consoleStatus(a)] ?? 2) - (CONSOLE_RANK[consoleStatus(b)] ?? 2) || featured(a, b);

function renderHeroStack() {
  const root = $('#hero-stack');
  const caption = $('#hero-caption');
  const picks = state.assets.filter((a) => coverOf(a)).sort(readyFirst).slice(0, 3);
  if (!root || !picks.length) return;
  const n = picks.length;
  root.setAttribute('aria-hidden', 'true');
  root.innerHTML = picks.map((a, i) => `
    <a class="stack-card" data-pos="${i}" data-asset="${esc(a.slug)}" href="#/asset/${esc(a.slug)}" tabindex="-1">
      <span class="stack-bar">${esc(a.slug)}.yaml</span>
      <img src="${esc(coverOf(a).src)}" alt="" width="1600" height="1000" decoding="async"${i ? ' loading="lazy"' : ''}>
    </a>`).join('');
  const cards = $$('.stack-card', root);
  let front = 0;
  const paint = () => {
    cards.forEach((card, i) => { card.dataset.pos = String((i - front + n) % n); });
    const a = picks[front];
    const meta = [typeInfo(a.type).label, fmtDuration(a.durationMinutes)].filter(Boolean).map(esc).join(' · ');
    if (caption) caption.innerHTML = `<span>[${front + 1}/${n}]</span> ${assetLink(a)} <span>· ${meta}</span>`;
  };
  paint();
  if (n < 2 || reducedMotion()) return;

  const hero = root.closest('.hero') ?? root;
  let paused = false;
  hero.addEventListener('pointerenter', () => { paused = true; });
  hero.addEventListener('pointerleave', () => { paused = false; });
  hero.addEventListener('focusin', () => { paused = true; });
  hero.addEventListener('focusout', (event) => {
    if (!hero.contains(event.relatedTarget)) paused = false;
  });
  setInterval(() => {
    if (paused || document.hidden) return;
    front = (front + 1) % n;
    paint();
  }, 5000);
}

function renderRunReady() {
  const list = $('#run-ready');
  if (!list) return;
  const ready = state.assets.filter((a) => consoleStatus(a) === 'ready').sort(featured);
  if (!ready.length) {
    list.innerHTML = '<li class="ready-empty">No assets are console-ready yet. Packaged assets appear here once they pass the console contract.</li>';
    return;
  }
  list.innerHTML = ready.map((a) => {
    const cover = coverOf(a);
    const slug = esc(a.slug);
    return `
      <li class="ready-item">
        ${cover ? `<img class="ready-thumb" src="${esc(cover.src)}" alt="" width="1600" height="1000" loading="lazy" decoding="async">` : '<span class="ready-thumb" aria-hidden="true"></span>'}
        <div class="ready-body">
          <p class="ready-meta">${metaLine(a)}</p>
          <h4 class="ready-title">${esc(a.title)}</h4>
          <div class="ready-actions">
            <a class="button button-small button-primary" href="${repoUrl(`issues/new?template=request-session.yml&asset=${slug}`)}">${icon('calendar')}Request a session<span class="visually-hidden"> for ${esc(a.title)}</span></a>
            <a class="text-link" href="#/asset/${slug}" data-asset="${slug}">Details<span class="visually-hidden"> for ${esc(a.title)}</span></a>
          </div>
        </div>
      </li>`;
  }).join('');
}

function renderBuildLine() {
  const node = $('#build-line');
  const date = parseDate(state.data.generatedAt);
  if (!node || !date) return;
  const count = Number.isFinite(state.data.stats?.assets) ? state.data.stats.assets : state.assets.length;
  node.textContent = `--- ${pad(count)} assets indexed · last build ${DATE_FMT.format(date)} ${TIME_FMT.format(date)} UTC ---`;
}

/* Index view: a floating cover follows the pointer over each row */

function wireIndexPreview() {
  const preview = $('.index-preview');
  const img = preview && $('img', preview);
  if (!img || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  let current = null;
  const hide = () => {
    preview.classList.remove('is-visible');
    current = null;
  };
  el.results.addEventListener('pointermove', (event) => {
    const card = state.view === 'index' && event.pointerType === 'mouse' ? event.target.closest('.card') : null;
    const cover = card && $('.card-cover img', card);
    if (!cover) {
      hide();
      return;
    }
    if (card !== current) {
      img.src = cover.getAttribute('src');
      current = card;
    }
    const w = preview.offsetWidth;
    const h = preview.offsetHeight;
    let x = event.clientX + 24;
    if (x + w > innerWidth - 12) x = event.clientX - w - 24;
    const y = Math.max(12, Math.min(event.clientY - h / 2, innerHeight - h - 12));
    preview.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    preview.classList.add('is-visible');
  });
  el.results.addEventListener('pointerleave', hide);
  window.addEventListener('scroll', hide, { passive: true });
}

/* Start menu: a command palette for sections, actions and assets */

const palette = (() => {
  const dialog = $('#palette');
  const input = $('#palette-input');
  const list = $('#palette-list');
  const start = $('#start');
  if (!dialog || !input || !list || typeof dialog.showModal !== 'function') {
    if (start) start.hidden = true;
    return { toggle() {} };
  }

  let visible = [];
  let active = -1;
  let opener = null;
  let skipRestore = false;

  const goTo = (id) => () => {
    const target = document.getElementById(id);
    if (!target) return;
    if (location.hash === `#${id}`) target.scrollIntoView({ block: 'start' });
    else location.hash = id;
  };
  const visit = (path) => () => location.assign(repoUrl(path));

  function items() {
    const runtime = runtimeUrl();
    const list = [
      { group: 'Go to', label: 'Catalog', icon: 'grid', meta: 'Section', run: goTo('catalog') },
      { group: 'Go to', label: 'Run on MicroHack', icon: 'server', meta: 'Section', run: goTo('run') },
      { group: 'Go to', label: 'Contribute', icon: 'plus', meta: 'Section', run: goTo('contribute') },
      { group: 'Go to', label: 'Governance', icon: 'shield', meta: 'Section', run: goTo('governance') },
      { group: 'Go to', label: 'Roles', icon: 'users', meta: 'Section', run: goTo('roles') },
      runtime && { group: 'Actions', label: 'Open the MicroHack console', icon: 'external', meta: new URL(runtime).host, run: () => window.open(runtime, '_blank', 'noopener') },
      { group: 'Actions', label: 'Request a session', icon: 'calendar', meta: 'GitHub', run: visit('issues/new?template=request-session.yml') },
      { group: 'Actions', label: 'Submit an asset', icon: 'plus', meta: 'GitHub', run: visit('issues/new?template=submit-asset.yml') },
      { group: 'Actions', label: 'Report drift', icon: 'flag', meta: 'GitHub', run: visit('issues/new?template=report-drift.yml') },
      { group: 'Actions', label: 'Switch theme', icon: 'moon', meta: 'Light or dark', run: () => themeToggle?.click() },
      ...[...state.assets].sort(featured).map((a) => ({
        group: 'Assets',
        label: a.title,
        icon: typeInfo(a.type).icon,
        meta: [typeInfo(a.type).label, consoleStatus(a) === 'ready' ? 'Console ready' : ''].filter(Boolean).join(' · '),
        keywords: [a.slug, ...(a.products ?? []), ...ownersOf(a)].join(' '),
        run: () => showAsset(a, opener),
      })),
    ].filter(Boolean);
    for (const item of list) {
      item.name = norm(item.label);
      item.text = norm(`${item.label} ${item.group} ${item.meta} ${item.keywords ?? ''}`);
    }
    return list;
  }

  let all = [];

  function setActive(i, scroll = true) {
    const options = $$('.palette-option', list);
    options[active]?.setAttribute('aria-selected', 'false');
    active = i;
    const option = options[i];
    if (!option) {
      input.removeAttribute('aria-activedescendant');
      return;
    }
    option.setAttribute('aria-selected', 'true');
    input.setAttribute('aria-activedescendant', option.id);
    if (scroll) option.scrollIntoView({ block: 'nearest' });
  }

  function update() {
    const tokens = norm(input.value).split(' ').filter(Boolean);
    const hits = all.filter((item) => tokens.every((t) => item.text.includes(t)));
    // Title matches beat keyword-only matches, keeping each group contiguous so headers stay unique.
    const named = (item) => tokens.every((t) => item.name.includes(t));
    const groups = [...new Set(hits.map((item) => item.group))].map((name) => {
      const members = hits.filter((item) => item.group === name);
      const top = members.filter(named);
      return { top: top.length > 0, items: [...top, ...members.filter((item) => !named(item))] };
    });
    visible = [...groups.filter((g) => g.top), ...groups.filter((g) => !g.top)].flatMap((g) => g.items);
    active = -1;
    if (!visible.length) {
      list.innerHTML = '<li class="palette-empty" role="presentation">No matches. Try an asset, product or owner.</li>';
      setActive(-1);
      return;
    }
    let group = '';
    list.innerHTML = visible.map((item, i) => {
      const head = item.group === group ? '' : `<li class="palette-group" role="presentation" aria-hidden="true">${esc(item.group)}</li>`;
      group = item.group;
      return `${head}<li class="palette-option" role="option" id="palette-opt-${i}" data-index="${i}" aria-selected="false">${icon(item.icon)}<span class="palette-label">${esc(item.label)}</span>${item.meta ? `<span class="palette-meta">${esc(item.meta)}</span>` : ''}</li>`;
    }).join('');
    setActive(0);
  }

  function open() {
    if (dialog.open) return;
    const focused = document.activeElement;
    opener = focused instanceof HTMLElement && focused !== document.body ? focused : start;
    all = items();
    input.value = '';
    update();
    dialog.showModal();
    start?.setAttribute('aria-expanded', 'true');
    input.focus();
  }

  function activate(item) {
    if (!item) return;
    skipRestore = true;
    dialog.close();
    item.run();
  }

  input.addEventListener('input', update);
  input.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    const n = visible.length;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (n) setActive((active + (event.key === 'ArrowDown' ? 1 : -1) + n) % n);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      activate(visible[active]);
    }
  });
  list.addEventListener('mousedown', (event) => event.preventDefault());
  list.addEventListener('pointermove', (event) => {
    const option = event.target.closest('.palette-option');
    const i = option ? Number(option.dataset.index) : -1;
    if (option && i !== active) setActive(i, false);
  });
  list.addEventListener('click', (event) => {
    const option = event.target.closest('.palette-option');
    if (option) activate(visible[Number(option.dataset.index)]);
  });
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    const inside = event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom;
    if (!inside) dialog.close();
  });
  dialog.addEventListener('close', () => {
    start?.setAttribute('aria-expanded', 'false');
    if (!skipRestore && opener && document.contains(opener)) opener.focus();
    skipRestore = false;
  });
  start?.setAttribute('aria-expanded', 'false');
  start?.addEventListener('click', () => open());

  const kbd = $('kbd', start ?? document.createElement('div'));
  if (kbd && /Mac|iPhone|iPad/.test(navigator.userAgentData?.platform ?? navigator.platform ?? '')) kbd.textContent = '⌘ K';

  return {
    toggle() {
      if (dialog.open) dialog.close();
      else open();
    },
  };
})();

/* Taskbar: Amsterdam clock, console reachability and the section spy */

function startClock() {
  const clock = $('#clock');
  if (!clock) return;
  const fmt = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Amsterdam', timeZoneName: 'short',
  });
  const tick = () => {
    const now = new Date();
    const parts = Object.fromEntries(fmt.formatToParts(now).map((p) => [p.type, p.value]));
    clock.textContent = `AMS ${parts.hour}:${parts.minute} ${parts.timeZoneName ?? ''}`.trim();
    clock.dateTime = now.toISOString();
  };
  tick();
  setTimeout(() => {
    tick();
    setInterval(tick, 60_000);
  }, 60_000 - (Date.now() % 60_000) + 50);
}

// An opaque no-cors response only proves the host answered, so failures stay "unknown" rather than "down".
async function checkReach() {
  const nodes = $$('[data-reach]');
  if (!nodes.length) return;
  const set = (value, text) => {
    for (const node of nodes) {
      node.dataset.state = value;
      node.title = text;
      const label = $('.reach-text', node);
      if (label) label.textContent = text;
    }
  };
  const runtime = runtimeUrl();
  if (!runtime || typeof AbortController !== 'function') {
    set('unknown', 'Status unknown');
    return;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    await fetch(runtime, { mode: 'no-cors', method: 'HEAD', cache: 'no-store', signal: controller.signal });
    set('up', 'Console responding');
  } catch {
    set('unknown', 'Status unknown');
  } finally {
    clearTimeout(timer);
  }
}

function wireScrollSpy() {
  const links = $$('[data-spy]');
  const path = $('#window-path');
  const sections = ['top', 'catalog', 'run', 'contribute', 'governance', 'roles']
    .map((id) => document.getElementById(id))
    .filter(Boolean);
  if (!('IntersectionObserver' in window) || !sections.length) return;
  const mark = (id) => {
    for (const link of links) {
      if (link.dataset.spy === id) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
    if (path) path.textContent = `it4se://${id === 'top' ? 'catalog' : id}`;
  };
  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) if (entry.isIntersecting) mark(entry.target.id);
  }, { rootMargin: '-40% 0px -55% 0px' });
  sections.forEach((section) => io.observe(section));
}

function safely(step) {
  try {
    step();
  } catch (error) {
    console.error('IT4SE: a page feature could not start', error);
  }
}

/* The full search hint doesn't fit on phones, so fall back to the label there */
function wireSearchHint() {
  const full = el.search.placeholder;
  const narrow = matchMedia('(max-width: 759px)');
  const apply = () => { el.search.placeholder = narrow.matches ? 'Search the catalog' : full; };
  narrow.addEventListener('change', apply);
  apply();
}

async function init() {
  [startClock, wireScrollSpy, wireIndexPreview, wireSearchHint].forEach(safely);

  let data;
  try {
    const response = await fetch('catalog.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    data = await response.json();
    if (!data?.hub || !Array.isArray(data.assets)) throw new Error('Unexpected catalog format');
  } catch (error) {
    console.error('IT4SE: could not load the catalog', error);
    el.count.innerHTML = `The catalog couldn’t load. <a href="${repoUrl('tree/main/catalog/assets')}">Browse the manifests on GitHub</a> instead.`;
    checkReach();
    return;
  }

  if (typeof data.hub.repo === 'string' && REPO.test(data.hub.repo)) hubRepo = data.hub.repo;
  lifecycle = new Map((data.hub.lifecycle?.states ?? []).map((s) => [s.id, s]));
  state.data = data;
  state.assets = data.assets.filter((a) => typeof a?.slug === 'string' && /^[a-z0-9-]+$/.test(a.slug));
  state.assets.forEach(prepare);
  state.bySlug = new Map(state.assets.map((a) => [a.slug, a]));

  buildFacetModel();
  renderFacets();
  renderTypeTabs();
  readUrl();
  syncSearch();
  render();
  renderHub();
  [renderHeroStack, renderRunReady, renderBuildLine].forEach(safely);
  checkReach();
  syncRoute();
}

init();
