// FAIR-MAST level 2 as one Icechunk 3 store, explored entirely in the browser.
// The repo is read from S3; signal chunks are read through virtual refs from STFC.
import { Repository, Storage, createFetchStorage } from '@earthmover/icechunk'
import { fetchStorageBackend } from './vendor/icechunk/fetch-storage-backend.mjs'
import * as zarr from 'zarrita'

const REPO_URL = 'https://em-sandbox-public.s3.us-east-1.amazonaws.com/fair-mast-ic3/level2'
const REPO_S3 = 's3://em-sandbox-public/fair-mast-ic3/level2'
const STFC = 'https://s3.echo.stfc.ac.uk/mast'
const PAGE = 50
const MAX_POINTS = 5000
const MAX_SIDE = 400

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
const CAMPAIGN_COLORS = { M5: '#1f77b4', M6: '#ff7f0e', M7: '#2ca02c', M8: '#d62728', M9: '#9467bd', Unknown: '#8c8c8c' }

const $ = (id) => document.getElementById(id)
const fmt = new Intl.NumberFormat('en-GB')
const state = { phase: 'loading', timings: {} }
window.demo = state

function publish() { $('demo-state').textContent = JSON.stringify(state.public ?? { phase: state.phase }) }
function setPublic(patch) { state.public = { ...(state.public ?? {}), phase: state.phase, ...patch }; publish() }
const ms = (t0) => Math.round(performance.now() - t0)
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

// STFC allows CORS on GET only, so check Last-Modified with a 1-byte ranged GET instead of HEAD.
function stfcStorage(base) {
  const b = fetchStorageBackend(base)
  b.getObjectLastModified = async (_err, path) => {
    const url = `${base}/${path}`
    const resp = await fetch(url, { headers: { Range: 'bytes=0-0' } })
    if (!resp.ok) throw new Error(`HTTP ${resp.status}: ${url}`)
    const lm = resp.headers.get('last-modified')
    if (!lm) throw new Error(`No Last-Modified header: ${url}`)
    return new Date(lm)
  }
  return Storage.newCustom(b)
}

// ------------------------------------------------------------------ startup
async function open() {
  let t0 = performance.now()
  const repo = await Repository.open(createFetchStorage(REPO_URL), null, { 's3://mast/': null })
  await repo.setVirtualChunkStorage('s3://mast/', stfcStorage(STFC))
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

  const build = (init = {}) => {
    const vt = indexByName(idx.value).valueType
    op.innerHTML = ''
    vals.innerHTML = ''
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
      if (init.eq !== undefined) { op.value = 'eq'; lo.value = init.eq }
      else if (init.lo !== undefined && init.hi !== undefined) { op.value = 'between'; lo.value = init.lo; hi.value = init.hi }
      else if (init.hi !== undefined) { op.value = 'lt'; lo.value = init.hi }
      else if (init.lo !== undefined) { op.value = 'ge'; lo.value = init.lo }
      const sync = () => { hi.hidden = op.value !== 'between'; lo.placeholder = op.value === 'between' ? 'from' : 'value' }
      op.onchange = sync
      sync()
      vals.append(lo, hi)
    }
  }
  idx.onchange = () => build()
  build(c)
  row.append(idx, op, vals, del)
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
  $('result-line').innerHTML = conds.length === 0
    ? `All <b>${fmt.format(ids.length)}</b> shots. Add conditions or pick a preset to query the indexes.`
    : `<b>${fmt.format(ids.length)}</b> shots match · index query took <b>${qms < 10 ? qms.toFixed(1) : Math.round(qms)} ms</b>`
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
  const matched = new Set(state.matches)
  const all = state.shots
  const base = {
    type: 'scattergl', mode: 'markers', hoverinfo: 'text',
    x: all.map((s) => s.timestamp), y: all.map((s) => s.plasma_max_current),
    text: all.map((s) => `Shot ${s.shot_id}`), customdata: all.map((s) => s.shot_id),
    marker: { size: 4, color: 'rgba(128,128,128,0.18)' }, name: 'all shots', showlegend: true,
  }
  const traces = [base]
  const showMatches = state.conds?.length > 0
  if (showMatches) {
    const groups = {}
    for (const s of all) if (matched.has(s.shot_id)) (groups[s.campaign] ??= []).push(s)
    for (const [c, ss] of Object.entries(groups).sort()) {
      traces.push({
        type: 'scattergl', mode: 'markers', name: c, hoverinfo: 'text',
        x: ss.map((s) => s.timestamp), y: ss.map((s) => s.plasma_max_current),
        text: ss.map((s) => `Shot ${s.shot_id} · ${c} · ${s.plasma_max_current?.toFixed(0)} kA`),
        customdata: ss.map((s) => s.shot_id), marker: { size: 6, color: CAMPAIGN_COLORS[c] ?? '#555' },
      })
    }
  } else {
    base.marker.color = all.map((s) => CAMPAIGN_COLORS[s.campaign] ?? '#555')
    base.marker.opacity = 0.55
    base.text = all.map((s) => `Shot ${s.shot_id} · ${s.campaign}`)
    base.name = 'all shots (coloured by campaign)'
  }
  const ink = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim()
  const line = getComputedStyle(document.documentElement).getPropertyValue('--line').trim()
  Plotly.react('scatter', traces, {
    margin: { l: 56, r: 10, t: 10, b: 40 }, paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)',
    font: { color: ink, size: 12 }, legend: { orientation: 'h', y: 1.08 },
    xaxis: { title: 'Shot date', gridcolor: line }, yaxis: { title: 'Ip max (kA)', gridcolor: line },
  }, { displaylogo: false, responsive: true })
  const el = $('scatter')
  if (!el._wired) { el.on('plotly_click', (e) => openShot(e.points[0].customdata)); el._wired = true }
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
  $('shot-title').textContent = `Shot ${s.shot_id}`
  $('facts').innerHTML = FACTS.filter(([k]) => s[k] !== null && s[k] !== undefined && s[k] !== '')
    .map(([k, l]) => `<div><dt>${l}</dt><dd>${esc(factValue(k, s[k]))}</dd></div>`).join('')
  renderTable()
  const diags = (await state.session.store.listDir(`${s.shot_id}/`)).filter((n) => n !== 'zarr.json').sort()
  $('tree').innerHTML = diags.map((d) => `<details data-diag="${esc(d)}"><summary>${esc(d)}</summary><ul><li class="dim">loading…</li></ul></details>`).join('')
  for (const det of $('tree').querySelectorAll('details')) det.addEventListener('toggle', () => det.open && loadDiag(det), { once: false })
  $('plot').innerHTML = ''
  $('plot-line').textContent = 'Pick a signal to plot it. Values are read through the store\'s virtual references, straight from the STFC object store.'
  setPublic({ shot: s.shot_id, diagnostics: diags, signal: null })
  syncUrl()
  if (signal) {
    const [diag] = signal.split('/')
    const det = $('tree').querySelector(`details[data-diag="${CSS.escape(diag)}"]`)
    if (det) { det.open = true; await loadDiag(det) }
    await plotSignal(signal)
  }
  if (!signal) $('shot').scrollIntoView({ behavior: 'smooth', block: 'start' })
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

function toNumbers(data) {
  if (data instanceof BigInt64Array || data instanceof BigUint64Array) return Float64Array.from(data, Number)
  return data
}

function downsampleMinMax(x, y) {
  const n = y.length
  if (n <= MAX_POINTS) return [Array.from(x), Array.from(y)]
  const buckets = Math.floor(MAX_POINTS / 2), xs = [], ys = []
  for (let b = 0; b < buckets; b++) {
    const s = Math.floor((b * n) / buckets), e = Math.floor(((b + 1) * n) / buckets)
    let lo = -1, hi = -1
    for (let i = s; i < e; i++) {
      const v = y[i]
      if (!Number.isFinite(v)) continue
      if (lo < 0 || v < y[lo]) lo = i
      if (hi < 0 || v > y[hi]) hi = i
    }
    if (lo < 0) { xs.push(x[s]); ys.push(null); continue }
    for (const i of lo === hi ? [lo] : [Math.min(lo, hi), Math.max(lo, hi)]) { xs.push(x[i]); ys.push(y[i]) }
  }
  return [xs, ys]
}

async function readArray(path) {
  const arr = await zarr.open(zarr.root(state.session.store).resolve(path), { kind: 'array' })
  return { arr, ...(await zarr.get(arr)) }
}

async function coordFor(diagPath, dim, length) {
  try {
    const { data, shape } = await readArray(`${diagPath}/${dim}`)
    if (shape.length === 1 && shape[0] === length && typeof data[0] !== 'string') return toNumbers(data)
  } catch { /* no such coordinate */ }
  return null
}

async function plotSignal(sig) {
  const [diag, name] = sig.split('/')
  const diagPath = `/${state.shotId}/${diag}`
  for (const b of $('tree').querySelectorAll('button[data-signal]')) b.classList.toggle('sel', b.dataset.signal === sig)
  state.signal = sig
  syncUrl()
  $('plot-line').textContent = `Reading ${diag}/${name} through virtual refs from STFC…`
  try {
    const meta = await nodeMeta(`${state.shotId}/${diag}/${name}`)
    const dims = meta.dimension_names ?? meta.shape.map((_, i) => `dim_${i}`)
    const units = meta.attributes?.units ?? ''
    const nChunks = meta.shape.reduce((a, s, i) => a * Math.ceil(s / meta.chunk_grid.configuration.chunk_shape[i]), 1)
    if (meta.data_type === 'string' || meta.data_type === 'variable_length_utf8' || meta.shape.length === 0 || meta.shape.length > 2) {
      const why = meta.shape.length === 0 ? 'a scalar' : meta.shape.length > 2 ? `${meta.shape.length}-D` : 'text values'
      $('plot').innerHTML = ''
      $('plot-line').textContent = `${diag}/${name} is ${why}, so it is not plotted. Shape [${meta.shape.join('×')}], ${meta.data_type}.`
      return setPublic({ signal: sig, plotted: false })
    }
    await plotlyReady
    const t0 = performance.now()
    const { data, shape } = await readArray(`${diagPath}/${name}`)
    const coords = await Promise.all(dims.map((d, i) => (d === name ? null : coordFor(diagPath, d, shape[i]))))
    const readMs = ms(t0)
    const y = toNumbers(data)
    const ink = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim()
    const line = getComputedStyle(document.documentElement).getPropertyValue('--line').trim()
    const layout = {
      margin: { l: 64, r: 10, t: 30, b: 44 }, paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)',
      font: { color: ink, size: 12 }, title: { text: `Shot ${state.shotId} · ${diag}/${name}`, font: { size: 13 } },
      xaxis: { title: dims[0], gridcolor: line }, yaxis: { title: units, gridcolor: line },
    }
    let detail
    if (shape.length === 1) {
      const x = coords[0] ?? Float64Array.from({ length: shape[0] }, (_, i) => i)
      const [xs, ys] = downsampleMinMax(x, y)
      Plotly.react('plot', [{ type: 'scattergl', mode: 'lines', x: xs, y: ys, line: { width: 1.2 } }], layout, { displaylogo: false, responsive: true })
      detail = `${fmt.format(shape[0])} values${xs.length < shape[0] ? `, ${fmt.format(xs.length)} plotted (min/max per bucket)` : ''}`
    } else {
      // put a time-like dimension on x when there is one, the other on y
      const [n0, n1] = shape
      const ax = /time/i.test(dims[1]) && !/time/i.test(dims[0]) ? 1 : 0, ay = 1 - ax
      const nx = shape[ax], ny = shape[ay], sx = Math.ceil(nx / MAX_SIDE), sy = Math.ceil(ny / MAX_SIDE)
      const xc = coords[ax] ?? Float64Array.from({ length: nx }, (_, i) => i)
      const yc = coords[ay] ?? Float64Array.from({ length: ny }, (_, i) => i)
      const xi = [], yi = []
      for (let i = 0; i < nx; i += sx) xi.push(i)
      for (let j = 0; j < ny; j += sy) yi.push(j)
      const at = (i, j) => (ax === 0 ? y[i * n1 + j] : y[j * n1 + i])
      const z = yi.map((j) => xi.map((i) => { const v = at(i, j); return Number.isFinite(v) ? v : null }))
      Plotly.react('plot', [{ type: 'heatmap', x: xi.map((i) => xc[i]), y: yi.map((j) => yc[j]), z, colorbar: { title: units } }],
        { ...layout, xaxis: { title: dims[ax], gridcolor: line }, yaxis: { title: dims[ay], gridcolor: line } }, { displaylogo: false, responsive: true })
      detail = `${fmt.format(n0)}×${fmt.format(n1)} values${sx > 1 || sy > 1 ? `, shown at ${xi.length}×${yi.length}` : ''}`
    }
    $('plot-line').textContent = `Read via virtual refs from the STFC object store (${STFC.replace('https://', '')}) in ${readMs} ms · ${nChunks} chunk${nChunks === 1 ? '' : 's'} · ${detail}`
    setPublic({ signal: sig, plotted: true, shape, read_ms: readMs, n_finite: Array.from(y).filter(Number.isFinite).length })
  } catch (e) {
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
  history.replaceState(null, '', p.toString() ? `?${p}` : location.pathname)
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
    $('shot-close').onclick = () => { $('shot').hidden = true; state.shotId = null; state.signal = null; renderTable(); syncUrl() }
    $('history-btn').onclick = () => $('history').showModal()
    $('history-close').onclick = () => $('history').close()

    const p = new URLSearchParams(location.search)
    const conds = p.get('q') ? JSON.parse(p.get('q')) : []
    setConditions(conds.length ? conds : [{ index: 'campaign', eq: 'M9' }])
    state.phase = 'ready'
    setPublic({ totals: state.root, n_records: state.shots.length, commits: state.history.length, timings: state.timings })
    await runQuery(conds)
    if (p.get('shot')) await openShot(p.get('shot'), p.get('signal'))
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
