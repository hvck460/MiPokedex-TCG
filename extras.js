'use strict'
/* Extras de la 1.7: apariencia, búsqueda, estadísticas, listas, CSV, alta por código y copias */

/* ---------- apariencia ---------- */
const ACCENTS = ['#ffcb3d', '#ff7b7b', '#5aa9ff', '#4ecb8f', '#b48cff', '#ff8fc7']
function applyTheme() {
  const dark = state.theme === 'dark' || (state.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.documentElement.dataset.miss = state.gray ? 'gray' : 'color'
  document.documentElement.style.setProperty('--acc', state.acc || ACCENTS[0])
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#14151c' : '#f3f4f9')
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme)
applyTheme()

/* ---------- búsqueda ---------- */
let sq = '', sOwn = false, searchLimit = 90, hay = null
function buildHay() {
  hay = CARDS.map(c => fold([c.name, ...c.forms.map(f => DB.dexNames[f[0]]), c.set.name, c.set.alt, c.set.id, c.illu, c.localId, c.rarity].join(' ')))
}
function renderSearch() {
  $('#filters').innerHTML = `<div class="row"><input id="sq" type="search" placeholder="Carta, Pokémon, expansión o ilustrador" value="${esc(sq)}" autocomplete="off"></div>
    <div class="row" style="margin-top:8px"><label class="btn"><input type="checkbox" id="sown" ${sOwn ? 'checked' : ''}> Solo las que tengo</label>${langSelect()}</div>`
  $('#sq').oninput = e => { sq = e.target.value; searchLimit = 90; drawSearch() }
  $('#sown').onchange = e => { sOwn = e.target.checked; searchLimit = 90; drawSearch() }
  $('#lang').onchange = e => { state.lang = e.target.value; save(); searchLimit = 90; drawSearch() }
  drawSearch()
}
const miniCell = c => `<button class="cell ${state.owned[c.id] ? 'own' : ''}" data-card="${esc(c.id)}"><div class="pic">${img(c)}</div>${state.owned[c.id] ? OWNED : ''}${famBadge(c) ? `<span class="lg">${famBadge(c)}</span>` : ''}<span class="price"><small>${esc(c.set.id)} ${esc(c.localId)}</small></span></button>`
function drawSearch() {
  const words = fold(sq).split(/[\s/]+/).filter(Boolean)
  if (!words.length && !sOwn) { $('#count').textContent = ''; return void ($('#main').innerHTML = '<p class="empty">Escribe un nombre, una expansión (SV2a), un ilustrador o un número.</p>') }
  if (!hay) buildHay()
  const found = []
  for (let i = 0; i < CARDS.length; i++) {
    const c = CARDS[i]
    if ((sOwn && !state.owned[c.id]) || !inLang(c) || !words.every(w => hay[i].includes(w))) continue
    found.push(c)
  }
  const shown = collapse(found)
  $('#count').textContent = `${shown.length.toLocaleString('es-ES')} cartas`
  $('#main').innerHTML = shown.length ? `<div class="cgrid">${shown.slice(0, searchLimit).map(miniCell).join('')}</div>
    ${shown.length > searchLimit ? '<button class="more" data-sq="more">Ver más</button>' : ''}` : '<p class="empty">No hay cartas con eso.</p>'
  const more = $('[data-sq=more]')
  if (more) more.onclick = () => { searchLimit += 90; drawSearch() }
}

/* ---------- estadísticas ---------- */
const bar = (label, a, b) => `<div class="bar"><span>${esc(label)}</span><div class="track"><i style="width:${b ? Math.round(a / b * 100) : 0}%"></i></div><b>${a}/${b}</b></div>`
const ownedCards = () => Object.keys(state.owned).map(id => BYID.get(id)).filter(Boolean)
function chart(h) {
  if (h.length < 2) return '<p class="mut">La gráfica se irá llenando con cada día que abras la app.</p>'
  const W = 300, H = 110, xs = h.map(p => p[0]), ys = h.map(p => p[1])
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  const px = t => 6 + (t - x0) / (x1 - x0 || 1) * (W - 12), py = v => H - 8 - (v - y0) / (y1 - y0 || 1) * (H - 16)
  const date = t => new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Valor de la colección en el tiempo"><polyline fill="none" stroke="var(--acc)" stroke-width="2.5" stroke-linejoin="round" points="${h.map(p => `${px(p[0]).toFixed(1)},${py(p[1]).toFixed(1)}`).join(' ')}"/></svg>
    <div class="row mut"><span style="flex:1">${date(x0)} · ${eur(h[0][1])}</span><span>${date(x1)} · ${eur(h[h.length - 1][1])}</span></div>`
}
function collectionValue() {
  let value = 0, unpriced = 0
  for (const c of ownedCards()) cheapV(prices[c.id]) ? value += cheapV(prices[c.id]) * qty(c.id) : unpriced++
  return { value, unpriced }
}
function renderStats() {
  $('#filters').innerHTML = ''
  const owned = ownedCards(), copies = owned.reduce((t, c) => t + qty(c.id), 0)
  const { value, unpriced } = collectionValue()
  const slots = SLOTS.dex, megas = SLOTS.mega
  const dexOwned = slots.filter(slotOwnedAny).length, megaOwned = megas.filter(slotOwnedAny).length
  const gens = GENS.map(([a, z], i) => { const s = slots.filter(x => slotGen(x) === i + 1); return bar(`Gen ${i + 1}`, s.filter(slotOwnedAny).length, s.length) }).join('')
  const types = Object.entries(TYPES).map(([k, n]) => [n, owned.filter(c => c.type === k).length]).filter(x => x[1]).sort((a, b) => b[1] - a[1])
  const maxType = Math.max(1, ...types.map(x => x[1]))
  const size = new Map(), mine = new Map()
  for (const c of CARDS) size.set(c.sk, (size.get(c.sk) || 0) + 1)
  for (const c of owned) mine.set(c.sk, (mine.get(c.sk) || 0) + 1)
  const sets = [...mine].sort((a, b) => b[1] / size.get(b[0]) - a[1] / size.get(a[0]) || b[1] - a[1]).slice(0, 20)
  $('#main').innerHTML = `<div class="box"><div class="big-number">${eur(value)}</div>
      <div class="mut">${copies} copias · ${owned.length} cartas distintas${unpriced ? ` · ${unpriced} sin precio` : ''}</div>
      <div class="row" style="margin-top:8px"><button id="st-prices">Actualizar precios de mi colección</button></div><div class="mut" id="st-status"></div></div>
    <div class="box"><b>Valor en el tiempo</b>${chart(state.hist)}</div>
    <div class="box"><b>Pokédex</b>${bar('Pokédex', dexOwned, slots.length)}${bar('Megas', megaOwned, megas.length)}
      <div class="row" style="margin-top:8px"><button id="st-missing">Ver los que me faltan</button></div></div>
    <div class="box"><b>Por generación</b>${gens}</div>
    <div class="box"><b>Cartas por tipo</b>${types.length ? types.map(([n, v]) => bar(n, v, maxType).replace(`${v}/${maxType}`, v)).join('') : '<p class="mut">Aún no tienes cartas marcadas.</p>'}</div>
    <div class="box"><b>Expansiones más avanzadas</b>${sets.length ? sets.map(([k, v]) => bar(DB.sets[k].name.replace(/\s*\[.*\]$/, ''), v, size.get(k))).join('') : '<p class="mut">Aún no tienes cartas marcadas.</p>'}</div>`
  $('#st-missing').onclick = () => { view = 'dex'; have = 'no'; render(); scrollTo(0, 0) }
  $('#st-prices').onclick = async e => {
    e.target.disabled = true
    let done = 0
    await getPrices(owned, () => { $('#st-status') && ($('#st-status').textContent = `Buscando precios… ${++done} / ${owned.length}`) })
    await snapshot(true)
    if (view === 'stats') renderStats()
  }
}
async function snapshot(force) {
  const owned = ownedCards()
  if (!owned.length) return
  const last = state.hist[state.hist.length - 1]
  if (!force && last && Date.now() - last[0] < 20 * 36e5) return
  await getPrices(owned)
  state.hist.push([Date.now(), Math.round(collectionValue().value * 100) / 100, owned.length])
  state.hist = state.hist.slice(-400)
  save()
}

/* ---------- listas para compartir ---------- */
function shareList(id) {
  const b = findBinder(id), cards = binderCards(b)
  if (!cards.length) return toast('La lista está vacía.')
  const line = c => {
    const extra = id === 'wish' ? (state.wish[c.id] ? ` · hasta ${state.wish[c.id]} €` : '')
      : ` · ${state.cond[c.id] || 'NM'}${state.olang[c.id] ? ' · ' + LANGS[state.olang[c.id]][0] : ''}${qty(c.id) > 1 ? ` · ×${qty(c.id)}` : ''}`
    return `• ${c.name} (${c.set.name.replace(/\s*\[.*\]$/, '')} ${c.localId})${extra}`
  }
  const text = `${id === 'wish' ? 'Busco' : 'Para cambiar'}:\n${cards.map(line).join('\n')}`
  if (navigator.share) navigator.share({ text }).catch(() => {})
  else navigator.clipboard?.writeText(text).then(() => toast('Lista copiada.'), () => toast('No se ha podido copiar.'))
}

/* ---------- CSV y alta por código ---------- */
function exportCsv() {
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`
  const rows = [['Código', 'Nombre', 'Expansión', 'Número', 'Rareza', 'Idioma', 'Estado', 'Cantidad', 'Precio desde €', 'Notas']]
  for (const c of ownedCards()) rows.push([`${c.set.id} ${c.localId}`, c.name, c.set.name.replace(/\s*\[.*\]$/, ''), c.localId, rarity(c),
    state.olang[c.id] ? LANGS[state.olang[c.id]][0] : '', state.cond[c.id] || 'NM', qty(c.id), cheapV(prices[c.id]) ? cheapV(prices[c.id]).toFixed(2).replace('.', ',') : '', state.notes[c.id] || ''])
  download(`mipokedex-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8', '\ufeff' + rows.map(r => r.map(q).join(';')).join('\r\n'))
}
let setIndex = null
function buildSetIndex() {
  setIndex = new Map()
  const put = (key, c) => { if (!key) return; const m = setIndex.get(key) || new Map(), n = number(c.localId); m.set(n, [...(m.get(n) || []), c]); setIndex.set(key, m) }
  for (const c of CARDS) { put(flat(c.set.id), c); put(flat(c.set.name), c); put(flat(c.set.name.replace(/\s*\[.*\]$/, '')), c) }
}
function bulkAdd(text) {
  if (!setIndex) buildSetIndex()
  let added = 0
  const failed = []
  for (const raw of text.split(/\r?\n/)) {
    let line = raw.trim()
    if (!line) continue
    let n = 1
    const m = line.match(/(?:^\s*(\d+)\s*[x×]\s+)|(?:\s*[x×]\s*(\d+)\s*$)/i)
    if (m) { n = +(m[1] || m[2]); line = line.replace(m[0], '').trim() }
    const parts = line.match(/^(.+?)\s*[\s:#\-]\s*([A-Za-z]{0,3}\d+[a-z]?)(?:\s*\/\s*\S+)?$/i)
    const found = parts && setIndex.get(flat(parts[1]))?.get(number(parts[2]))
    if (!found) { failed.push(raw.trim()); continue }
    const c = found[0], id = c.id
    state.owned[id] = qty(id) + n
    if (!state.olang[id]) state.olang[id] = c.langs.includes(state.lang) ? state.lang : c.langs.length === 1 ? c.langs[0] : ''
    added += n
  }
  save()
  return { added, failed }
}

/* ---------- copias internas y avisos ---------- */
function internalBackup() {
  const all = load('mpdx-bak', [])
  if (all[0] && Date.now() - all[0].at < DAY) return
  store('mpdx-bak', [{ at: Date.now(), state }, ...all].slice(0, 3))
}
function remindExport() {
  if (!Object.keys(state.owned).length || Date.now() - state.lastExport < 14 * DAY || Date.now() - state.remind < 7 * DAY) return
  state.remind = Date.now(); save()
  toast('Hace tiempo que no exportas una copia de seguridad.', 'Exportar', exportBackup)
}
async function wishAlert() {
  const wanted = Object.entries(state.wish).filter(([, max]) => max > 0).map(([id, max]) => [BYID.get(id), max]).filter(([c]) => c)
  if (!wanted.length) return
  await getPrices(wanted.map(x => x[0]))
  const hit = wanted.filter(([c, max]) => cheapV(prices[c.id]) && cheapV(prices[c.id]) <= max)
  if (hit.length) toast(`${hit.length} carta${hit.length > 1 ? 's' : ''} de tu wishlist ${hit.length > 1 ? 'están' : 'está'} en tu precio.`, 'Ver', () => { view = 'binders'; binder = 'wish'; render(); scrollTo(0, 0) })
}
function startBackground() {
  navigator.storage?.persist?.().catch(() => {})
  internalBackup()
  setTimeout(async () => { remindExport(); await wishAlert(); await snapshot(false) }, 2500)
}

/* ---------- ajustes ---------- */
const extrasSettings = () => `<div class="box"><b>Apariencia</b>
    <div class="row" style="margin-top:8px"><select id="theme" aria-label="Tema">${[['auto', 'Según el móvil'], ['dark', 'Oscuro'], ['light', 'Claro']].map(([k, n]) => `<option value="${k}" ${state.theme === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
    <div class="swatches">${ACCENTS.map(c => `<button data-acc="${c}" class="${state.acc === c ? 'sel' : ''}" style="background:${c}" aria-label="Color ${c}"></button>`).join('')}</div></div>
  <div class="box"><b>Alta rápida por código</b><p class="mut">Una carta por línea: <code>SV2a 151/165</code>, <code>sv2a-151</code> o <code>SV2a 151 x2</code>.</p>
    <textarea id="bulk" rows="4" placeholder="SV2a 151/165"></textarea>
    <div class="row" style="margin-top:8px"><button id="bulk-go">Añadir</button><button id="csv">Exportar a CSV</button></div><div class="mut" id="bulk-status"></div></div>
  <div class="box"><b>Copias internas</b><p class="mut">La app guarda sola una copia al día, las 3 últimas. Viven en este mismo navegador: no sustituyen a exportar.</p><div id="baks"></div></div>`
function extrasBind() {
  $('#theme').onchange = e => { state.theme = e.target.value; save(); applyTheme() }
  document.querySelectorAll('[data-acc]').forEach(b => b.onclick = () => {
    state.acc = b.dataset.acc; save(); applyTheme()
    document.querySelectorAll('[data-acc]').forEach(x => x.classList.toggle('sel', x === b))
  })
  $('#csv').onclick = exportCsv
  $('#bulk-go').onclick = () => {
    const { added, failed } = bulkAdd($('#bulk').value)
    $('#bulk-status').textContent = `Añadidas ${added}.` + (failed.length ? ` No encontradas (${failed.length}): ${failed.slice(0, 8).join(' · ')}${failed.length > 8 ? '…' : ''}` : '')
    if (!failed.length) $('#bulk').value = ''
  }
  const baks = load('mpdx-bak', [])
  $('#baks').innerHTML = baks.length ? baks.map((b, i) => `<div class="row" style="margin-top:6px"><span style="flex:1">${new Date(b.at).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' })} · ${Object.keys(b.state.owned || {}).length} cartas</span><button data-bak="${i}">Restaurar</button></div>`).join('') : '<p class="mut">Todavía no hay ninguna.</p>'
  document.querySelectorAll('[data-bak]').forEach(b => b.onclick = () => {
    if (!confirm('Esto sustituye lo que tienes ahora. ¿Seguir?')) return
    state = { ...emptyState(), ...baks[+b.dataset.bak].state }; save(); applyTheme(); renderSettings(); toast('Copia restaurada.')
  })
}
