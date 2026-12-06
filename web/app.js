// FAIR-MAST level 2 as one Icechunk 3 store, explored entirely in the browser.
// The browser opens the store from S3 (summary, index queries, shot tree). Signal values come
// from the demo server, which reads them through the virtual refs from STFC with IC3 Python.
import { Repository, createFetchStorage } from '@earthmover/icechunk'

const REPO_URL = 'https://em-sandbox-public-eu.s3.eu-west-2.amazonaws.com/fair-mast-ic3/level2'
const REPO_S3 = 's3://em-sandbox-public-eu/fair-mast-ic3/level2'
const PAGE = 50

// index -> label and units for the query builder (types come from listIndexes)
const LABELS = {
  shot_id: 'Shot number', campaign: 'Campaign', timestamp: 'Date', plasma_max_current: 'Ip max (kA)',
  plasma_time_avg_current: 'Ip time-avg (kA)', min_q95: 'Min q95', nbi_power_max: 'NBI max (MW)',
  thomson_temp_max: 'Te max, Thomson (eV)', thomson_density_max: 'ne max, Thomson (m⁻³)',
  heating: 'Heating', plasma_shape: 'Plasma shape', current_range: 'Current range',
  pellets: 'Pellets', diagnostics: 'Has diagnostic',
}
const PRESETS = [
  { label: 'M9 with Ip ≥ 800 kA', q: [{ index: 'campaign', eq: 'M9' }, { index: 'plasma_max_current', lo: 800 }] },
  { label: 'Ip ≥ 1 MA', q: [{ index: 'plasma_max_current', lo: 1000 }] },
  { label: 'Pellet injection', q: [{ index: 'pellets', eq: true }] },
  { label: 'Te max ≥ 1.5 keV', q: [{ index: 'thomson_temp_max', lo: 1500 }] },
  { label: 'Beam heated, with Thomson', q: [{ index: 'heating', eq: 'SS Beam' }, { index: 'diagnostics', eq: 'thomson_scattering' }] },
]
const FACTS = [
  ['timestamp', 'Date'], ['campaign', 'Campaign'], ['shot_program', 'Programme'],
  ['plasma_max_current', 'Ip max (kA)'], ['plasma_time_avg_current', 'Ip time-avg (kA)'],
  ['generic_min_q95', 'Min q95'], ['heating', 'Heating'], ['nbi_power_max_power', 'NBI max (MW)'],
  ['thomson_temp_max', 'Te max (eV)'], ['thomson_density_max', 'ne max (m⁻³)'],
  ['plasma_shape', 'Plasma shape'], ['current_range', 'Current range'], ['pellets', 'Pellets'],
  ['shot_physicist', 'Physicist'], ['preshot_description', 'Pre-shot notes'],
  ['postshot_description', 'Post-shot notes'],
]
// variables the scatter can plot: attribute on each shot group, label, log axis
const AXES = [
  { key: 'timestamp', attr: 'timestamp', label: 'Shot date', date: true },
  { key: 'shot_id', attr: 'shot_id', label: 'Shot number' },
  { key: 'plasma_max_current', attr: 'plasma_max_current', label: 'Ip max (kA)' },
  { key: 'plasma_time_avg_current', attr: 'plasma_time_avg_current', label: 'Ip time-avg (kA)' },
  { key: 'min_q95', attr: 'generic_min_q95', label: 'Min q95' },
  { key: 'nbi_power_max', attr: 'nbi_power_max_power', label: 'NBI max (MW)' },
  { key: 'thomson_temp_max', attr: 'thomson_temp_max', label: 'Te max, Thomson (eV)' },
  { key: 'thomson_density_max', attr: 'thomson_density_max', label: 'ne max, Thomson (m⁻³)', log: true },
  {
    key: 'pe_peak_current', label: 'Peak electron pressure at peak current (kPa)', log: true,
    // p_e = n_e k_B T_e; with T_e in eV, n_e T_e x 1.602e-19 is in Pa
    get: (s) => (s.thomson_density_max_current ?? NaN) * (s.thomson_temp_max_current ?? NaN) * 1.602176634e-19 / 1e3,
    note: 'Peak electron pressure is computed in the page as p = ne·Te from two catalog values: the Thomson maxima of ne and Te at the time of peak plasma current. The fusion triple product is this pressure times the energy confinement time, which the catalog does not have.',
  },
]
const DEFAULT_AXES = { x: 'timestamp', y: 'pe_peak_current' }
const axisByKey = (k) => AXES.find((a) => a.key === k) ?? AXES.find((a) => a.key === DEFAULT_AXES.y)
const EXAMPLE = { shot: 30421, signal: 'thomson_scattering/t_e' }
const WELCOME_KEY = 'fair-mast-ic3-welcome-seen'
const CAMPAIGN_COLORS = { M5: '#1f77b4', M6: '#ff7f0e', M7: '#2ca02c', M8: '#d62728', M9: '#9467bd', Unknown: '#8c8c8c' }

const $ = (id) => document.getElementById(id)
const fmt = new Intl.NumberFormat('en-GB')
const state = { phase: 'loading', timings: {}, axes: { ...DEFAULT_AXES } }
window.demo = state

function publish() { $('demo-state').textContent = JSON.stringify(state.public ?? { phase: state.phase }) }
function setPublic(patch) { state.public = { ...(state.public ?? {}), phase: state.phase, ...patch }; publish() }
const ms = (t0) => Math.round(performance.now() - t0)
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

// ------------------------------------------------------------------ startup
async function open() {
  let t0 = performance.now()
  const repo = await Repository.open(createFetchStorage(REPO_URL), null, null)
  const session = await repo.readonlySession({ branch: 'main' })
  state.timings.open_ms = ms(t0)

  t0 = performance.now()
  const [rootBytes, records, indexes, stats, history] = await Promise.all([
    session.store.get('zarr.json'),
    session.queryRecords({ range: { index: 'shot_id' } }),
    session.listIndexes(),
    session.indexStats(),
    repo.ancestry({ branch: 'main' }),
  ])
  state.timings.load_ms = ms(t0)
  Object.assign(state, {
    repo, session, history,
    root: JSON.parse(new TextDecoder().decode(rootBytes)).attributes,
    shots: records.map((r) => ({ path: r.path, ...r.zarrJson.attributes })).sort((a, b) => a.shot_id - b.shot_id),
    indexes: indexes.map((i) => ({ ...i, entries: stats.indexes.find((s) => s.name === i.name)?.entries })),
  })
  state.byId = new Map(state.shots.map((s) => [s.shot_id, s]))
}

function renderHeader() {
  const r = state.root
  const tb = (r.source_bytes / 1e12).toFixed(2)
  $('totals').innerHTML = [
    `<b>${fmt.format(r.n_shots)}</b> shots`, `<b>${fmt.format(r.n_groups)}</b> groups`,
    `<b>${fmt.format(r.n_arrays)}</b> arrays`, `<b>${fmt.format(r.n_virtual_refs)}</b> virtual chunk refs`,
    `<b>${tb} TB</b> of source data referenced, none copied`,
  ].join(' · ')
  $('store-line').innerHTML = `<code>${REPO_S3}</code> · branch <code>main</code> at <code>${esc(state.session.snapshotId)}</code> · ${state.history.length} commits · opened in ${state.timings.open_ms} ms, ${fmt.format(state.shots.length)} shot records loaded in ${state.timings.load_ms} ms`
  $('history-btn').disabled = false
  for (const el of document.querySelectorAll('[data-total]')) el.textContent = fmt.format(state.root[el.dataset.total])
}

// ------------------------------------------------------------------ query builder
const indexByName = (n) => state.indexes.find((i) => i.name === n)
const isChoice = (vt) => vt === 'string' || vt === 'bool'

function choicesFor(name) {
  const vals = new Set()
  for (const s of state.shots) {
    const v = s[indexAttr(name)]
    if (Array.isArray(v)) v.forEach((x) => vals.add(x))
    else if (v !== null && v !== undefined) vals.add(v)
  }
  return [...vals].sort((a, b) => String(a).localeCompare(String(b)))
}
const indexAttr = (name) => indexByName(name).selector.replace(/^\//, '')

// catalog range of an indexed numeric/date attribute: min, median, max (cached)
const statsCache = new Map()
function statsFor(name) {
  if (statsCache.has(name)) return statsCache.get(name)
  const attr = indexAttr(name)
  const vt = indexByName(name).valueType
  let vals = state.shots.map((s) => s[attr]).filter((v) => v !== null && v !== undefined && v !== '')
  if (vt !== 'timestamp') vals = vals.filter((v) => typeof v === 'number' && Number.isFinite(v))
  vals.sort((a, b) => (vt === 'timestamp' ? String(a).localeCompare(String(b)) : a - b))
  const st = vals.length ? { min: vals[0], median: vals[Math.floor(vals.length / 2)], max: vals.at(-1), n: vals.length } : null
  statsCache.set(name, st)
  return st
}
const sig2 = (v) => (v === 0 ? 0 : Number(v.toPrecision(2)))
const fmtVal = (v, vt) => (vt === 'timestamp' ? String(v).slice(0, 10)
  : Math.abs(v) >= 1e6 ? v.toExponential(2) : fmt.format(vt === 'int64' ? v : +v.toPrecision(3)))
function defaultsFor(name) {
  const vt = indexByName(name).valueType, st = statsFor(name)
  if (!st) return {}
  if (vt === 'timestamp') return { lo: String(st.median).slice(0, 10), hi: String(st.max).slice(0, 10) }
  if (vt === 'int64') return { lo: st.median, hi: st.max }
  return { lo: sig2(st.median), hi: sig2(st.max) }
}

function addCondition(c = {}) {
  const row = document.createElement('div')
  row.className = 'cond'
  const idx = document.createElement('select')
  for (const i of state.indexes) idx.add(new Option(LABELS[i.name] ?? i.name, i.name))
  idx.value = c.index ?? 'campaign'
  const op = document.createElement('select')
  const vals = document.createElement('div')
  vals.className = 'vals'
  const del = Object.assign(document.createElement('button'), { className: 'ghost', textContent: '✕', title: 'Remove condition' })
  del.onclick = () => row.remove()

  const range = Object.assign(document.createElement('div'), { className: 'range' })
  const build = (init = {}) => {
    const vt = indexByName(idx.value).valueType
    op.innerHTML = ''
    vals.innerHTML = ''
    range.textContent = ''
    if (isChoice(vt)) {
      op.add(new Option('=', 'eq'))
      const sel = document.createElement('select')
      for (const v of choicesFor(idx.value)) sel.add(new Option(String(v), JSON.stringify(v)))
      if (init.eq !== undefined) sel.value = JSON.stringify(init.eq)
      vals.append(sel)
    } else {
      for (const [v, l] of [['ge', '≥'], ['lt', '<'], ['between', 'between'], ...(vt === 'int64' ? [['eq', '=']] : [])]) op.add(new Option(l, v))
      const type = vt === 'timestamp' ? 'date' : 'number'
      const lo = Object.assign(document.createElement('input'), { type, step: 'any', placeholder: 'from' })
      const hi = Object.assign(document.createElement('input'), { type, step: 'any', placeholder: 'to' })
      const d = defaultsFor(idx.value)
      if (init.eq !== undefined) { op.value = 'eq'; lo.value = init.eq }
      else if (init.lo !== undefined && init.hi !== undefined) { op.value = 'between'; lo.value = init.lo; hi.value = init.hi }
      else if (init.hi !== undefined) { op.value = 'lt'; lo.value = init.hi }
      else if (init.lo !== undefined) { op.value = 'ge'; lo.value = init.lo }
      else { op.value = 'ge'; lo.value = d.lo ?? '' }
      const sync = () => {
        hi.hidden = op.value !== 'between'
        lo.placeholder = op.value === 'between' ? 'from' : 'value'
        if (op.value === 'between' && hi.value === '') hi.value = d.hi ?? ''
      }
      op.onchange = sync
      sync()
      vals.append(lo, hi)
      const st = statsFor(idx.value)
      if (st) {
        range.textContent = `In the catalog: ${fmtVal(st.min, vt)} to ${fmtVal(st.max, vt)}, median ${fmtVal(st.median, vt)} (${fmt.format(st.n)} shots have a value)`
      }
    }
  }
  idx.onchange = () => build()
  build(c)
  row.append(idx, op, vals, del, range)
  $('conditions').append(row)
}

function readConditions() {
  const out = []
  for (const row of $('conditions').children) {
    const [idx, op, vals] = row.children
    const vt = indexByName(idx.value).valueType
    const [a, b] = vals.children
    if (isChoice(vt)) { out.push({ index: idx.value, eq: JSON.parse(a.value) }); continue }
    const conv = (s) => (vt === 'timestamp' ? s : Number(s))
    if (a.value === '') continue
    if (op.value === 'eq') out.push({ index: idx.value, eq: conv(a.value) })
    else if (op.value === 'ge') out.push({ index: idx.value, lo: conv(a.value) })
    else if (op.value === 'lt') out.push({ index: idx.value, hi: conv(a.value) })
    else if (b.value !== '') out.push({ index: idx.value, lo: conv(a.value), hi: conv(b.value) })
  }
  return out
}

function setConditions(conds) {
  $('conditions').innerHTML = ''
  conds.forEach(addCondition)
}

// UI condition -> icechunk-js query
function toQuery(conds) {
  const parts = conds.map((c) => {
    const vt = indexByName(c.index).valueType
    const v = (x) => (vt === 'timestamp' && x !== undefined ? `${x}T00:00:00` : x)
    if (c.eq !== undefined) return { eq: { index: c.index, value: v(c.eq) } }
    const r = { index: c.index }
    if (c.lo !== undefined) r.lo = v(c.lo)
    if (c.hi !== undefined) r.hi = v(c.hi)
    return { range: r }
  })
  return parts.length === 1 ? parts[0] : { and: parts }
}

async function runQuery(conds) {
  state.conds = conds
  let ids, qms = null
  if (conds.length === 0) {
    ids = state.shots.map((s) => s.shot_id)
  } else {
    const t0 = performance.now()
    const paths = await state.session.query(toQuery(conds))
    qms = performance.now() - t0
    ids = paths.map((p) => Number(p.replace(/^\//, ''))).sort((a, b) => a - b)
  }
  state.matches = ids
  state.page = 0
  const hint = ' <span class="click-hint">· click a shot to see its time traces</span>'
  $('result-line').innerHTML = (conds.length === 0
    ? `All <b>${fmt.format(ids.length)}</b> shots. Add conditions or pick a preset to query the indexes.`
    : `<b>${fmt.format(ids.length)}</b> shots match · index query took <b>${qms < 10 ? qms.toFixed(1) : Math.round(qms)} ms</b>`) + hint
  await renderScatter()
  renderTable()
  syncUrl()
  setPublic({ query: conds, count: ids.length, query_ms: qms })
}

// ------------------------------------------------------------------ results
// Plotly loads as a deferred classic script; wait for it rather than assume order.
const plotlyReady = new Promise((resolve, reject) => {
  const t0 = performance.now()
  const tick = () => (window.Plotly ? resolve(window.Plotly)
    : performance.now() - t0 > 30000 ? reject(new Error('Plotly did not load')) : setTimeout(tick, 50))
  tick()
})

async function renderScatter() {
  await plotlyReady
  const ax = axisByKey(state.axes.x), ay = axisByKey(state.axes.y)
  const val = (s, a) => { const v = a.get ? a.get(s) : s[a.attr]; return v === null || v === undefined || v === '' || (typeof v === 'number' && !Number.isFinite(v)) || (a.log && v <= 0) ? null : v }
  const all = state.shots.filter((s) => val(s, ax) !== null && val(s, ay) !== null)
  const missing = state.shots.length - all.length
  const matched = new Set(state.matches)
  const show = (v, a) => (a.date ? String(v).slice(0, 10) : fmtVal(v, a.key === 'shot_id' ? 'int64' : 'float64'))
  const hover = (s) => `Shot ${s.shot_id} · ${s.campaign}<br>${ay.label}: ${show(val(s, ay), ay)}<br>${ax.label}: ${show(val(s, ax), ax)}`
  const trace = (ss, extra) => ({
    type: 'scattergl', mode: 'markers', hoverinfo: 'text',
    x: ss.map((s) => val(s, ax)), y: ss.map((s) => val(s, ay)), text: ss.map(hover), customdata: ss.map((s) => s.shot_id), ...extra,
  })
  const traces = []
  if (state.conds?.length > 0) {
    traces.push(trace(all, { name: 'all shots', marker: { size: 4, color: 'rgba(128,128,128,0.18)' } }))
    const groups = {}
    for (const s of all) if (matched.has(s.shot_id)) (groups[s.campaign] ??= []).push(s)
    for (const [c, ss] of Object.entries(groups).sort()) traces.push(trace(ss, { name: c, marker: { size: 6, color: CAMPAIGN_COLORS[c] ?? '#555' } }))
  } else {
    const groups = {}
    for (const s of all) (groups[s.campaign] ??= []).push(s)
    for (const [c, ss] of Object.entries(groups).sort()) traces.push(trace(ss, { name: c, marker: { size: 4, opacity: 0.55, color: CAMPAIGN_COLORS[c] ?? '#555' } }))
  }
  const sel = state.shotId && all.find((s) => s.shot_id === state.shotId)
  if (sel) traces.push(trace([sel], { name: `shot ${sel.shot_id}`, marker: { size: 13, color: 'rgba(0,0,0,0)', line: { width: 2, color: getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() } } }))
  const ink = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim()
  const line = getComputedStyle(document.documentElement).getPropertyValue('--line').trim()
  const axis = (a) => ({ title: a.label, gridcolor: line, type: a.date ? 'date' : a.log ? 'log' : 'linear', ...(a.log ? { exponentformat: 'power' } : {}) })
  Plotly.react('scatter', traces, {
    margin: { l: 64, r: 10, t: 10, b: 44 }, paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)',
    font: { color: ink, size: 12 }, legend: { orientation: 'h', y: 1.1 }, uirevision: `${ax.key}|${ay.key}`,
    xaxis: axis(ax), yaxis: axis(ay),
  }, { displaylogo: false, responsive: true })
  $('axis-note').textContent = missing ? `${fmt.format(missing)} shots without a value for these variables are not shown.` : ''
  $('axis-explain').textContent = [ay, ax].map((a) => a.note).filter(Boolean).join(' ')
  $('axis-explain').hidden = !$('axis-explain').textContent
  const el = $('scatter')
  if (!el._wired) { el.on('plotly_click', (e) => openShot(e.points[0].customdata)); el._wired = true }
}

function setupAxes() {
  for (const [id, which] of [['x-axis', 'x'], ['y-axis', 'y']]) {
    const sel = $(id)
    for (const a of AXES) if (which === 'x' || !a.date) sel.add(new Option(a.label, a.key))
    sel.value = state.axes[which]
    sel.onchange = () => { state.axes[which] = sel.value; renderScatter(); syncUrl() }
  }
}

const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d) : '')

function renderTable() {
  const ids = state.matches
  const pages = Math.max(1, Math.ceil(ids.length / PAGE))
  const slice = ids.slice(state.page * PAGE, (state.page + 1) * PAGE)
  $('results').tBodies[0].innerHTML = slice.map((id) => {
    const s = state.byId.get(id)
    return `<tr data-shot="${id}" class="${id === state.shotId ? 'sel' : ''}"><td>${id}</td><td>${esc(String(s.timestamp ?? '').slice(0, 10))}</td><td>${esc(s.campaign)}</td><td class="num">${num(s.plasma_max_current)}</td><td>${esc(s.heating ?? '')}</td><td class="num">${num(s.nbi_power_max_power, 2)}</td></tr>`
  }).join('')
  $('pager').innerHTML = ids.length > PAGE
    ? `<button class="ghost" id="prev" ${state.page === 0 ? 'disabled' : ''}>‹</button> page ${state.page + 1} of ${pages} <button class="ghost" id="next" ${state.page >= pages - 1 ? 'disabled' : ''}>›</button>`
    : ''
  $('prev')?.addEventListener('click', () => { state.page--; renderTable() })
  $('next')?.addEventListener('click', () => { state.page++; renderTable() })
}

// ------------------------------------------------------------------ shot panel
async function nodeMeta(path) {
  const bytes = await state.session.store.get(`${path}/zarr.json`)
  return bytes ? JSON.parse(new TextDecoder().decode(bytes)) : null
}

function factValue(k, v) {
  if (k === 'timestamp') return String(v).replace('T', ' ')
  if (typeof v !== 'number') return v
  if (Math.abs(v) >= 1e6) return v.toExponential(3)
  return Number.isInteger(v) ? v : +v.toPrecision(4)
}

async function openShot(id, signal) {
  const s = state.byId.get(Number(id))
  if (!s) return showError(`Shot ${id} is not in the store.`)
  state.shotId = s.shot_id
  state.signal = null
  $('shot').hidden = false
  $('shot-empty').hidden = true
  $('shot-title').textContent = `Shot ${s.shot_id}`
  $('facts').innerHTML = FACTS.filter(([k]) => s[k] !== null && s[k] !== undefined && s[k] !== '')
    .map(([k, l]) => `<div><dt>${l}</dt><dd>${esc(factValue(k, s[k]))}</dd></div>`).join('')
  $('tree').innerHTML = '<p class="dim">Loading diagnostics…</p>'
  $('plot').innerHTML = ''
  $('plot-line').textContent = signal ? `Reading ${signal} through virtual refs from STFC…` : ''
  // scroll first, so the click visibly does something before anything has loaded
  $('shot').scrollIntoView({ behavior: 'smooth', block: 'start' })
  renderTable()
  renderScatter()
  const diags = (await state.session.store.listDir(`${s.shot_id}/`)).filter((n) => n !== 'zarr.json').sort()
  if (state.shotId !== s.shot_id) return  // another shot was opened meanwhile
  $('tree').innerHTML = diags.map((d) => `<details data-diag="${esc(d)}"><summary>${esc(d)}</summary><ul><li class="dim">loading…</li></ul></details>`).join('')
  for (const det of $('tree').querySelectorAll('details')) det.addEventListener('toggle', () => det.open && loadDiag(det), { once: false })
  if (!signal) $('plot-line').textContent = 'Open a diagnostic on the left and pick a signal to plot its time trace. Values are read through the store\'s virtual references from the STFC object store.'
  setPublic({ shot: s.shot_id, diagnostics: diags, signal: null })
  syncUrl()
  if (signal) {
    const [diag] = signal.split('/')
    const det = $('tree').querySelector(`details[data-diag="${CSS.escape(diag)}"]`)
    if (det) { det.open = true; await loadDiag(det) }
    await plotSignal(signal)
  }
}

// a floating button back to the open shot whenever its panel is below the visible area
function setupJumpToShot() {
  const btn = $('jump-to-shot')
  btn.onclick = () => $('shot').scrollIntoView({ behavior: 'smooth', block: 'start' })
  new IntersectionObserver(([e]) => {
    const below = !e.isIntersecting && e.boundingClientRect.top > 0
    btn.hidden = !(below && state.shotId && !$('shot').hidden)
    if (!btn.hidden) btn.textContent = `Shot ${state.shotId} is open below ↓`
  }, { threshold: 0.05 }).observe($('shot'))
}

async function loadDiag(det) {
  if (det.dataset.loaded) return
  det.dataset.loaded = '1'
  const diag = det.dataset.diag
  const base = `${state.shotId}/${diag}`
  const names = (await state.session.store.listDir(`${base}/`)).filter((n) => n !== 'zarr.json').sort()
  const metas = await Promise.all(names.map((n) => nodeMeta(`${base}/${n}`)))
  det.querySelector('ul').innerHTML = names.map((n, i) => {
    const m = metas[i]
    if (!m || m.node_type !== 'array') return `<li class="dim">${esc(n)}/ (group)</li>`
    const u = m.attributes?.units ? ` · ${esc(m.attributes.units)}` : ''
    return `<li><button data-signal="${esc(diag)}/${esc(n)}" title="${esc(m.attributes?.description ?? '')}">${esc(n)}<div class="meta">${esc(m.data_type)} [${m.shape.join('×')}]${u}</div></button></li>`
  }).join('') || '<li class="dim">empty</li>'
  for (const b of det.querySelectorAll('button[data-signal]')) b.onclick = () => plotSignal(b.dataset.signal)
}

async function plotSignal(sig) {
  const [diag, name] = sig.split('/')
  for (const b of $('tree').querySelectorAll('button[data-signal]')) b.classList.toggle('sel', b.dataset.signal === sig)
  state.signal = sig
  syncUrl()
  const shot = state.shotId
  $('plot-line').textContent = `Reading ${diag}/${name} through virtual refs from STFC…`
  window.Plotly?.purge?.('plot')
  $('plot').innerHTML = `<div class="plot-loading">Reading ${esc(diag)}/${esc(name)} for shot ${shot}…</div>`
  try {
    const t0 = performance.now()
    const [resp] = await Promise.all([fetch(`api/signal/${shot}/${encodeURIComponent(diag)}/${encodeURIComponent(name)}`), plotlyReady])
    const p = await resp.json()
    if (state.shotId !== shot || state.signal !== sig) return  // the user moved on
    if (!resp.ok) throw new Error(p.detail ?? `HTTP ${resp.status}`)
    const totalMs = ms(t0)
    if (p.kind === 'none') {
      $('plot').innerHTML = ''
      $('plot-line').textContent = `${diag}/${name} is not plotted: ${p.reason}.`
      return setPublic({ signal: sig, plotted: false, reason: p.reason })
    }
    const ink = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim()
    const line = getComputedStyle(document.documentElement).getPropertyValue('--line').trim()
    const layout = {
      margin: { l: 64, r: 10, t: 30, b: 44 }, paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)',
      font: { color: ink, size: 12 }, title: { text: `Shot ${shot} · ${diag}/${name}`, font: { size: 13 } },
      xaxis: { title: p.x_name, gridcolor: line },
      yaxis: { title: p.kind === 'line' ? (p.units ?? '') : p.y_name, gridcolor: line },
    }
    const trace = p.kind === 'line'
      ? { type: 'scattergl', mode: 'lines', x: p.x, y: p.y, line: { width: 1.2 } }
      : { type: 'heatmap', x: p.x, y: p.y, z: p.z, colorbar: { title: p.units ?? '' } }
    $('plot').innerHTML = ''
    Plotly.react('plot', [trace], layout, { displaylogo: false, responsive: true })
    const shape = p.kind === 'line' ? [p.y.length] : [p.z.length, p.z[0]?.length ?? 0]
    const how = p.cached ? 'served from the demo server\'s cache' : `read in ${fmt.format(Math.round(p.read_ms))} ms`
    $('plot-line').textContent = `Read through the store's virtual refs from the STFC object store (s3.echo.stfc.ac.uk) · ${p.n_chunks} chunk${p.n_chunks === 1 ? '' : 's'} ${how} · ${fmt.format(totalMs)} ms in total`
    setPublic({ signal: sig, plotted: true, kind: p.kind, shape, read_ms: p.read_ms, total_ms: totalMs, cached: p.cached })
  } catch (e) {
    if (state.signal !== sig) return
    $('plot').innerHTML = ''
    $('plot-line').textContent = `Could not read ${diag}/${name}: ${e.message ?? e}`
    setPublic({ signal: sig, plotted: false, error: String(e.message ?? e) })
  }
}

// ------------------------------------------------------------------ history, url, errors
function renderHistory() {
  $('history-table').tBodies[0].innerHTML = state.history.map((c) =>
    `<tr><td><code>${esc(c.id)}</code></td><td>${esc(c.writtenAt.slice(0, 19).replace('T', ' '))} UTC</td><td>${esc(c.message)}</td></tr>`).join('')
}

function syncUrl() {
  const p = new URLSearchParams()
  if (state.conds?.length) p.set('q', JSON.stringify(state.conds))
  if (state.shotId && !$('shot').hidden) p.set('shot', state.shotId)
  if (state.signal) p.set('signal', state.signal)
  if (state.axes.x !== DEFAULT_AXES.x) p.set('x', state.axes.x)
  if (state.axes.y !== DEFAULT_AXES.y) p.set('y', state.axes.y)
  history.replaceState(null, '', p.toString() ? `?${p}` : location.pathname)
}

function welcomeSeen() {
  try { return localStorage.getItem(WELCOME_KEY) === '1' } catch { return false }
}
function markWelcomeSeen() {
  try { localStorage.setItem(WELCOME_KEY, '1') } catch { /* private mode: show it again next time */ }
}
function closeWelcome() {
  markWelcomeSeen()
  $('welcome').close()
}

function showError(msg) {
  $('error').hidden = false
  $('error').textContent = msg
}

async function main() {
  try {
    await open()
    renderHeader()
    renderHistory()
    $('index-table').tBodies[0].innerHTML = state.indexes.map((i) =>
      `<tr><td>${esc(LABELS[i.name] ?? i.name)} <span class="dim mono">${esc(i.name)}</span></td><td>${esc(i.valueType)}</td><td class="num">${fmt.format(i.entries ?? 0)}</td></tr>`).join('')
    $('presets').innerHTML = ''
    for (const p of PRESETS) {
      const b = Object.assign(document.createElement('button'), { className: 'ghost', textContent: p.label })
      b.onclick = () => { setConditions(p.q); runQuery(p.q) }
      $('presets').append(b)
    }
    $('add-cond').onclick = () => addCondition()
    $('run-query').onclick = () => runQuery(readConditions()).catch((e) => showError(`Query failed: ${e.message ?? e}`))
    $('clear-query').onclick = () => { setConditions([]); runQuery([]) }
    $('results').tBodies[0].onclick = (e) => { const tr = e.target.closest('tr[data-shot]'); if (tr) openShot(tr.dataset.shot) }
    $('shot-close').onclick = () => { $('shot').hidden = true; $('shot-empty').hidden = false; state.shotId = null; state.signal = null; renderTable(); renderScatter(); syncUrl() }
    $('history-btn').onclick = () => $('history').showModal()
    const example = () => openShot(EXAMPLE.shot, EXAMPLE.signal)
    $('example-btn').onclick = example
    $('welcome-example').onclick = () => { closeWelcome(); example() }
    $('welcome-close').onclick = closeWelcome
    $('welcome').addEventListener('cancel', () => markWelcomeSeen())
    $('tour-btn').onclick = () => $('welcome').showModal()
    setupJumpToShot()
    $('history-close').onclick = () => $('history').close()

    const p = new URLSearchParams(location.search)
    state.axes = { x: AXES.some((a) => a.key === p.get('x')) ? p.get('x') : DEFAULT_AXES.x,
                   y: AXES.some((a) => a.key === p.get('y') && !a.date) ? p.get('y') : DEFAULT_AXES.y }
    setupAxes()
    const conds = p.get('q') ? JSON.parse(p.get('q')) : []
    setConditions(conds.length ? conds : [{ index: 'campaign', eq: 'M9' }])
    state.phase = 'ready'
    setPublic({ totals: state.root, n_records: state.shots.length, commits: state.history.length, timings: state.timings })
    await runQuery(conds)
    if (p.get('shot')) await openShot(p.get('shot'), p.get('signal'))
    else if (p.get('tour') !== '0' && !welcomeSeen()) $('welcome').showModal()
    document.documentElement.dataset.state = 'ready'
  } catch (e) {
    state.phase = 'error'
    console.error(e)
    showError(`Could not open the store: ${e.message ?? e}`)
    setPublic({ error: String(e.stack ?? e) })
    document.documentElement.dataset.state = 'error'
  }
}

main()
