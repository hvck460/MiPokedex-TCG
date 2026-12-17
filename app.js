'use strict'
const VERSION = '1.2'
const NEWS = ['Cartas más grandes en las fichas, que ahora ocupan toda la pantalla del móvil.',
  'Los filtros se guardan en un desplegable «Filtros», con más espacio.',
  'La cabecera se esconde al deslizar hacia abajo y vuelve al subir un poco.']
const LANGS = { en: ['Inglés', 1], es: ['Español', 4], fr: ['Francés', 2], de: ['Alemán', 3], it: ['Italiano', 5], pt: ['Portugués', 8], ja: ['Japonés', 7], ko: ['Coreano', 10], 'zh-cn': ['Chino simpl.', 6], 'zh-tw': ['Chino trad.', 11] }
const TYPES = { Grass: 'Planta', Fire: 'Fuego', Water: 'Agua', Lightning: 'Rayo', Psychic: 'Psíquico', Fighting: 'Lucha', Darkness: 'Oscuro', Metal: 'Metal', Dragon: 'Dragón', Fairy: 'Hada', Colorless: 'Incoloro' }
const REGION = ['', 'de Alola', 'de Galar', 'de Hisui', 'de Paldea']
const GENS = [[1, 151], [152, 251], [252, 386], [387, 493], [494, 649], [650, 721], [722, 809], [810, 905], [906, 1025]]
const DAY = 864e5

const $ = s => document.querySelector(s)
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const load = (k, def) => { try { return JSON.parse(localStorage.getItem(k)) ?? def } catch { return def } }
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true } catch { return false } }
const emptyState = () => ({ owned: {}, chosen: {}, binders: [], lang: '', sort: 'date', seen: '', fa: false, faFix: {}, noImgHide: false })
let state = { ...emptyState(), ...load('mpdx-state', {}) }
let prices = load('mpdx-prices', {})
const save = () => { if (!store('mpdx-state', state)) alert('No se han podido guardar los cambios en este navegador.') }

let DB, CARDS = [], BYID = new Map(), SLOTS = { dex: [], mega: [] }
let view = 'dex', binder = null, query = '', gen = 0, have = '', limit = 120

async function init() {
  DB = await (await fetch('catalog.json')).json()
  CARDS = DB.cards.map(([sk, localId, name, forms, langs, illu, type, rarity, cm, tcg, fa, pt]) =>
    ({ id: sk + '|' + localId, set: DB.sets[sk], sk, localId, name, forms, langs, illu, type, rarity, cm, tcg, fa, pt }))
  CARDS.sort((a, b) => a.set.date.localeCompare(b.set.date) || a.set.asia - b.set.asia || a.sk.localeCompare(b.sk) || a.localId.localeCompare(b.localId, undefined, { numeric: true }))
  CARDS.forEach(c => BYID.set(c.id, c))
  buildSlots()
  render()
  if (state.seen !== VERSION) showNews()
}

function buildSlots() {
  const dex = new Map(), mega = new Map()
  const add = (map, key, slot, card) => {
    if (!map.has(key)) map.set(key, { ...slot, key, cards: [] })
    const list = map.get(key).cards
    if (list[list.length - 1] !== card) list.push(card)
  }
  for (let d = 1; d <= 1025; d++) dex.set(`${d}-0`, { key: `${d}-0`, d, r: 0, x: 0, cards: [] })
  for (const c of CARDS) for (const [d, r, m, x] of c.forms) {
    if (m) add(mega, `${d}-m${x}`, { d, r: 0, x, mega: true }, c)
    else add(dex, `${d}-${r}`, { d, r, x: 0 }, c)
  }
  const order = (a, b) => a.d - b.d || a.r - b.r || a.x - b.x
  SLOTS = { dex: [...dex.values()].sort(order), mega: [...mega.values()].sort(order) }
}

const slotName = s => {
  const n = DB.dexNames[s.d] || `#${s.d}`
  if (s.mega) return `Mega ${n}${['', ' X', ' Y'][s.x]}`
  return s.r ? `${n} ${REGION[s.r]}` : n
}
const inLang = c => !state.lang || c.langs.includes(state.lang)
const isFull = c => (state.faFix[c.id] ?? c.fa) === 1
const passes = c => inLang(c) && (!state.fa || isFull(c))
const chosenKey = s => state.fa ? s.key + '|fa' : s.key
const num = d => '#' + String(d).padStart(4, '0')

/* ---------- imágenes, precios y enlaces ---------- */
function images(c) {
  const pref = c.set.asia ? ['ja', 'zh-tw', 'zh-cn'] : [state.lang, 'en', 'es']
  const langs = [...new Set([...pref, ...c.langs])].filter(l => c.langs.includes(l))
  const urls = langs.slice(0, 3).map(l => `https://assets.tcgdex.net/${l}/${c.set.serie}/${c.set.id}/${c.localId}/low.webp`)
  if (c.pt) urls.splice(1, 0, `https://images.pokemontcg.io/${c.pt}.png`)
  if (c.tcg) urls.push(`https://product-images.tcgplayer.com/fit-in/437x437/${c.tcg}.jpg`, `https://tcgplayer-cdn.tcgplayer.com/product/${c.tcg}_200w.jpg`)
  return urls.map(encodeURI)
}
const img = c => {
  const [first, ...rest] = images(c)
  return `<img loading="lazy" alt="${esc(c.name)}" data-id="${esc(c.id)}" src="${first}" data-next="${rest.join(' ')}">`
}
document.addEventListener('error', e => {
  const el = e.target
  if (el.tagName !== 'IMG') return
  const next = (el.dataset.next || '').split(' ').filter(Boolean)
  if (next.length) { el.src = next.shift(); el.dataset.next = next.join(' ') }
  else imageFailed(el)
}, true)
const noImg = new Set() // solo en memoria: un fallo de red no debe quedarse guardado
function imageFailed(el) {
  if (navigator.onLine) noImg.add(el.dataset.id)
  const tile = el.closest('[data-slot]')
  if (tile && DB) {
    // En el hueco, probamos con otra carta del mismo Pokémon
    const s = SLOTS[view]?.find(x => x.key === tile.dataset.slot)
    const other = s && !state.chosen[chosenKey(s)] && !slotOwned(s) && slotCard(s)
    if (other && !noImg.has(other.id)) return void (el.parentNode.innerHTML = img(other))
  }
  el.replaceWith(el.alt + ' (sin imagen)')
}

function parsePrice(data) {
  const all = [data.pricing, ...(data.variants_detailed || []).map(v => v.pricing)].filter(Boolean)
  let low = null, trend = null, pid = 0, usd = null
  for (const p of all) {
    const cm = p.cardmarket
    if (cm) for (const suffix of ['', '-holo']) {
      const l = cm['low' + suffix], t = cm['trend' + suffix]
      if (l > 0 && (low === null || l < low)) { low = l; trend = t > 0 ? t : null; pid = cm.idProduct || 0 }
    }
    for (const v of Object.values(p.tcgplayer || {})) {
      if (v && v.marketPrice > 0 && (usd === null || v.marketPrice < usd)) usd = v.marketPrice
    }
  }
  return { low, trend, pid, usd }
}
const pending = new Map()
function getPrice(c) {
  const hit = prices[c.id]
  if (hit && Date.now() - hit.at < DAY) return Promise.resolve(hit)
  if (pending.has(c.id)) return pending.get(c.id)
  const lang = c.set.asia ? (c.langs.includes('ja') ? 'ja' : c.langs[0]) : (c.langs.includes('en') ? 'en' : c.langs[0])
  const p = fetch(`https://api.tcgdex.net/v2/${lang}/cards/${encodeURIComponent(c.set.id + '-' + c.localId)}`)
    .then(async r => {
      if (!r.ok && r.status !== 404) throw new Error(r.status)
      const value = { ...(r.ok ? parsePrice(await r.json()) : {}), at: Date.now() }
      return (prices[c.id] = value)
    })
    .catch(() => ({ failed: true }))
    .finally(() => pending.delete(c.id))
  pending.set(c.id, p)
  return p
}
async function getPrices(cards, onEach) {
  const queue = [...cards]
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (queue.length) { const c = queue.shift(); onEach?.(c, await getPrice(c)) }
  }))
  if (!store('mpdx-prices', prices)) { prices = {}; store('mpdx-prices', prices) }
}
const eur = n => n.toLocaleString('es-ES', { style: 'currency', currency: 'EUR' })
const priceText = p => !p ? '…' : p.failed ? 'Sin conexión con los precios' :
  p.low ? `desde ${eur(p.low)}` + (p.trend ? ` <span class="mut">tendencia ${eur(p.trend)}</span>` : '') : 'Sin precio en Cardmarket'
function cmLink(c, p) {
  const id = p?.pid || c.cm[0]
  const lang = LANGS[state.lang] ? `&language=${LANGS[state.lang][1]}` : ''
  return id ? `https://www.cardmarket.com/es/Pokemon/Products?idProduct=${id}${lang}`
    : `https://www.cardmarket.com/es/Pokemon/Products/Search?searchString=${encodeURIComponent(c.name)}`
}

/* ---------- vistas ---------- */
function render() {
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('sel', b.dataset.view === view))
  $('#count').textContent = ''
  if (view === 'settings') return renderSettings()
  if (view === 'binders') return binder ? renderBinder() : renderBinders()
  renderDex()
}

const langSelect = () => `<select id="lang" aria-label="Idioma"><option value="">Cualquier idioma</option>${Object.entries(LANGS).map(([k, [n]]) => `<option value="${k}" ${state.lang === k ? 'selected' : ''}>${n}</option>`).join('')}</select>`

let panelOpen = false // recordamos si el desplegable estaba abierto al redibujar
const panel = (active, content) => `<details class="filters" ${panelOpen ? 'open' : ''}><summary>Filtros${active ? ` (${active})` : ''}</summary><div class="fgrid">${content}</div></details>`
const bindPanel = root => root.querySelectorAll('details.filters').forEach(d => d.ontoggle = () => { panelOpen = d.open })

const faButton = () => `<button id="fa" class="${state.fa ? 'on' : ''}" aria-pressed="${state.fa}">${state.fa ? '✓ ' : ''}Full art</button>`

function renderDex() {
  $('#filters').innerHTML = `<div class="row">
    <input id="q" type="search" placeholder="Nombre o número" value="${esc(query)}">${faButton()}</div>
    ${panel([gen, have, state.lang].filter(Boolean).length, `
    <select id="gen" aria-label="Generación"><option value="0">Todas las gen.</option>${GENS.map((_, i) => `<option value="${i + 1}" ${gen === i + 1 ? 'selected' : ''}>Gen ${i + 1}</option>`).join('')}</select>
    <select id="have" aria-label="Estado"><option value="">Tengo y faltan</option><option value="yes" ${have === 'yes' ? 'selected' : ''}>Tengo</option><option value="no" ${have === 'no' ? 'selected' : ''}>Me faltan</option></select>
    ${langSelect()}`)}`
  bindPanel($('#filters'))
  $('#q').oninput = e => { query = e.target.value; drawSlots() }
  $('#gen').onchange = e => { gen = +e.target.value; drawSlots() }
  $('#have').onchange = e => { have = e.target.value; drawSlots() }
  $('#lang').onchange = e => { state.lang = e.target.value; save(); drawSlots() }
  $('#fa').onclick = () => { state.fa = !state.fa; save(); renderDex() }
  drawSlots()
}

const slotOwned = s => s.cards.some(c => state.owned[c.id] && (!state.fa || isFull(c)))
function slotCard(s) {
  const mine = BYID.get(state.chosen[chosenKey(s)]) || s.cards.find(c => state.owned[c.id] && (!state.fa || isFull(c)))
  if (mine) return mine
  const ok = s.cards.filter(c => passes(c) && !noImg.has(c.id))
  return ok.find(c => c.pt) || ok.find(c => !c.set.asia) || ok[0] || s.cards.find(passes)
}

function drawSlots() {
  const q = query.trim().toLowerCase()
  const all = SLOTS[view].filter(s => !state.fa || s.cards.some(isFull))
  const list = all.filter(s => {
    if (gen && (s.d < GENS[gen - 1][0] || s.d > GENS[gen - 1][1])) return false
    if (q && !(slotName(s).toLowerCase().includes(q) || String(s.d) === q)) return false
    return !have || slotOwned(s) === (have === 'yes')
  })
  $('#count').textContent = `${all.filter(slotOwned).length} / ${all.length}`
  $('#main').innerHTML = list.length ? `<div class="grid">${list.map(s => {
    const c = slotCard(s)
    return `<button class="tile ${slotOwned(s) ? 'own' : 'miss'}" data-slot="${s.key}"><div class="pic">${c ? img(c) : 'Sin cartas'}</div><small>${num(s.d)} ${esc(slotName(s))}</small></button>`
  }).join('')}</div>` : '<p class="empty">No hay nada con esos filtros.</p>'
}

/* ---------- ficha con la lista de cartas ---------- */
let sheet = null // { title, cards, slot, shown }
function openSheet(data) {
  if (!$('#sheet').open) { filters = noFilters(); panelOpen = false }
  sheet = { shown: 30, ...data }
  drawSheet()
  if (!$('#sheet').open) { $('#sheet').showModal(); history.pushState({ sheet: 1 }, '') }
  $('#sheet').scrollTop = 0
}
const closeSheet = () => history.state?.sheet ? history.back() : $('#sheet').close()
addEventListener('popstate', () => { if ($('#sheet').open) { $('#sheet').close(); render() } })
$('#sheet').addEventListener('cancel', e => { e.preventDefault(); closeSheet() })

const noFilters = () => ({ rarity: '', serie: '', have: '' })
let filters = noFilters()
const applyFilters = list => list.filter(c => passes(c) &&
  (!filters.rarity || c.rarity === filters.rarity) &&
  (!filters.serie || c.set.serie === filters.serie) &&
  (!filters.have || !!state.owned[c.id] === (filters.have === 'yes')) &&
  (!state.noImgHide || !noImg.has(c.id)))

// Las opciones salen de las propias cartas, así no hay filtros vacíos
function filterBar(all) {
  const select = (key, label, values) => `<select data-f="${key}" aria-label="${label}"><option value="">${label}</option>${values.map(([v, n]) => `<option value="${esc(v)}" ${filters[key] === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`
  const rarities = [...new Set(all.map(c => c.rarity).filter(r => r && r !== 'None'))].sort()
  const series = new Map(all.map(c => [c.set.serie, c.set.date.slice(0, 4)]))
  const active = [filters.rarity, filters.serie, filters.have, state.lang, state.noImgHide].filter(Boolean).length
  return `<div class="row filterbar">${faButton()}</div>${panel(active, `
    ${select('rarity', 'Rareza', rarities.map(r => [r, r]))}
    ${select('serie', 'Época', [...series].map(([k]) => [k, `${k} (${all.find(c => c.set.serie === k).set.date.slice(0, 4)})`]))}
    ${select('have', 'Tengo y faltan', [['yes', 'Las que tengo'], ['no', 'Me faltan']])}
    <select data-f="lang" aria-label="Idioma">${langSelect().replace(/^<select[^>]*>|<\/select>$/g, '')}</select>
    <label class="btn"><input type="checkbox" data-f="img" ${state.noImgHide ? 'checked' : ''}> Ocultar sin imagen</label>`)}`
}
function bindFilters(root, redraw) {
  bindPanel(root)
  root.querySelectorAll('[data-f]').forEach(el => el.onchange = () => {
    const key = el.dataset.f
    if (key === 'lang') state.lang = el.value
    else if (key === 'img') state.noImgHide = el.checked
    else filters[key] = el.value
    save(); redraw()
  })
  const fa = root.querySelector('#fa')
  if (fa) fa.onclick = () => { state.fa = !state.fa; save(); redraw() }
}

const sheetCards = () => {
  const list = sheet.single ? sheet.cards : applyFilters(sheet.cards)
  const price = c => prices[c.id]?.low ?? Infinity
  return state.sort === 'price' ? [...list].sort((a, b) => price(a) - price(b)) : list
}

function cardRow(c) {
  const s = sheet.slot, chosen = s && state.chosen[chosenKey(s)] === c.id
  return `<div class="item" data-card="${esc(c.id)}"><div class="pic">${img(c)}</div><div class="info">
    <b>${esc(c.name)}</b>
    <div class="mut">${esc(c.set.name)} · ${esc(c.localId)} · ${c.set.date.slice(0, 4)}${c.set.asia ? ' · asiática' : ''}<br>${esc([c.rarity, c.illu].filter(Boolean).join(' · '))}</div>
    <div class="price">${priceText(prices[c.id])}</div>
    ${prices[c.id]?.usd ? `<div class="mut">TCGplayer $${prices[c.id].usd.toFixed(2)}</div>` : ''}
    </div><div class="actions">
      <button data-act="own" class="${state.owned[c.id] ? 'on' : ''}">${state.owned[c.id] ? '✓ La tengo' : 'La tengo'}</button>
      ${s ? `<button data-act="pick" class="${chosen ? 'on' : ''}">${chosen ? '★ En el binder' : 'Elegir'}</button>` : ''}
      <button data-act="add">+ Binder</button>
      <button data-act="fa" class="${isFull(c) ? 'on' : ''}">${isFull(c) ? '✓ Es full art' : 'No es full art'}</button>
      <a class="btn" target="_blank" rel="noopener" data-link="cm" href="${cmLink(c, prices[c.id])}">Cardmarket</a>
      ${c.tcg ? `<a class="btn" target="_blank" rel="noopener" href="https://www.tcgplayer.com/product/${c.tcg}">TCGplayer</a>` : ''}
    </div></div>`
}

function drawSheet() {
  const list = sheetCards()
  $('#sheet').innerHTML = `<div class="row"><h2>${esc(sheet.title)}</h2><button data-act="close">Cerrar</button></div>
    ${sheet.single ? '' : filterBar(sheet.cards)}
    <div class="row" style="margin-top:8px">
      <select id="sort"><option value="date">Más antigua primero</option><option value="price" ${state.sort === 'price' ? 'selected' : ''}>Más barata primero</option></select>
      ${sheet.slot ? '<button class="primary" data-act="cheap">Elegir la más barata</button>' : ''}
    </div><div class="mut" id="status">${list.length} cartas</div>
    ${list.slice(0, sheet.shown).map(cardRow).join('') || '<p class="empty">No hay cartas con esos filtros.</p>'}
    ${list.length > sheet.shown ? '<button class="more" data-act="more">Ver más</button>' : ''}`
  bindFilters($('#sheet'), drawSheet)
  $('#sort').onchange = async e => {
    state.sort = e.target.value; save()
    if (state.sort === 'price') await loadAllPrices()
    drawSheet()
  }
  refreshPrices(state.sort === 'price' ? sheetCards() : list.slice(0, sheet.shown))
}

async function refreshPrices(cards) {
  const mine = sheet
  await getPrices(cards, (c, p) => {
    if (sheet !== mine) return
    const row = [...$('#sheet').querySelectorAll('[data-card]')].find(r => r.dataset.card === c.id)
    if (!row) return
    row.querySelector('.price').innerHTML = priceText(p)
    row.querySelector('[data-link=cm]').href = cmLink(c, p)
  })
}
async function loadAllPrices() {
  const list = applyFilters(sheet.cards)
  let done = 0
  await getPrices(list, () => { const el = $('#status'); if (el) el.textContent = `Buscando precios… ${++done} / ${list.length}` })
}

$('#sheet').addEventListener('click', async e => {
  const el = e.target.closest('[data-act]')
  if (!el) return
  const act = el.dataset.act, id = el.closest('[data-card]')?.dataset.card
  const top = $('#sheet').scrollTop
  if (act === 'close') return closeSheet()
  if (act === 'more') sheet.shown += 30
  if (act === 'own') { state.owned[id] ? delete state.owned[id] : state.owned[id] = 1 }
  if (act === 'pick') { const k = chosenKey(sheet.slot); state.chosen[k] === id ? delete state.chosen[k] : state.chosen[k] = id }
  if (act === 'fa') state.faFix[id] = isFull(BYID.get(id)) ? 0 : 1
  if (act === 'add') return addToBinder(id, el)
  if (act === 'cheap') {
    el.disabled = true
    await loadAllPrices()
    const best = applyFilters(sheet.cards).filter(c => prices[c.id]?.low).sort((a, b) => prices[a.id].low - prices[b.id].low)[0]
    if (!best) { el.disabled = false; return void ($('#status').textContent = 'No se ha encontrado ningún precio.') }
    state.chosen[chosenKey(sheet.slot)] = best.id
    state.sort = 'price'
  }
  save(); drawSheet(); $('#sheet').scrollTop = act === 'cheap' ? 0 : top
})

function addToBinder(id, button) {
  const manual = state.binders.filter(b => b.type === 'manual')
  if (!manual.length) {
    const name = prompt('Nombre del nuevo binder')
    if (!name) return
    state.binders.push({ id: Date.now().toString(36), name, type: 'manual', cards: [id] }); save()
    return void (button.textContent = '✓ Añadida')
  }
  const sel = document.createElement('select')
  sel.innerHTML = '<option value="">¿A cuál?</option>' + manual.map(b => `<option value="${b.id}">${esc(b.name)}</option>`).join('')
  sel.onchange = () => {
    const b = manual.find(x => x.id === sel.value)
    if (!b) return
    if (!b.cards.includes(id)) b.cards.push(id)
    save()
    sel.replaceWith(Object.assign(document.createElement('span'), { textContent: '✓ Añadida', className: 'mut' }))
  }
  button.replaceWith(sel)
}

/* ---------- binders propios ---------- */
const BINDER_TYPES = { manual: 'A mano', pokemon: 'Por Pokémon', type: 'Por tipo', set: 'Por expansión', illu: 'Por ilustrador' }
function options(type) {
  if (type === 'pokemon') return Object.entries(DB.dexNames).map(([d, n]) => [d, `${num(d)} ${n}`])
  if (type === 'type') return Object.entries(TYPES)
  if (type === 'set') return Object.entries(DB.sets).filter(([, s]) => s.serie !== 'tcgp').sort((a, b) => a[1].date.localeCompare(b[1].date)).map(([k, s]) => [k, `${s.name} (${s.date.slice(0, 4)}${s.asia ? ', asiática' : ''})`])
  if (type === 'illu') return [...new Set(CARDS.map(c => c.illu).filter(Boolean))].sort().map(n => [n, n])
  return []
}
function binderCards(b) {
  if (b.type === 'manual') return b.cards.map(id => BYID.get(id)).filter(Boolean)
  const test = {
    pokemon: c => c.forms.some(f => f[0] === +b.value),
    type: c => c.type === b.value,
    set: c => c.sk === b.value,
    illu: c => c.illu === b.value,
  }[b.type]
  return CARDS.filter(test)
}

function renderBinders() {
  $('#filters').innerHTML = ''
  $('#main').innerHTML = `<form class="box row" id="new">
      <input name="name" placeholder="Nombre del binder" required>
      <select name="type">${Object.entries(BINDER_TYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
      <select name="value" hidden></select>
      <button class="primary">Crear</button></form>
    ${state.binders.map(b => {
      const cards = binderCards(b)
      return `<button class="box" style="width:100%;text-align:left" data-binder="${b.id}"><b>${esc(b.name)}</b><div class="mut">${BINDER_TYPES[b.type]} · ${cards.filter(c => state.owned[c.id]).length} / ${cards.length}</div></button>`
    }).join('') || '<p class="empty">Aún no tienes binders propios.</p>'}`
  const form = $('#new')
  form.elements.type.onchange = () => {
    const opts = options(form.elements.type.value), sel = form.elements.value
    sel.hidden = !opts.length
    sel.style.maxWidth = '100%'
    sel.innerHTML = opts.map(([v, n]) => `<option value="${esc(v)}">${esc(n)}</option>`).join('')
  }
  form.onsubmit = e => {
    e.preventDefault()
    const f = form.elements
    state.binders.push({ id: Date.now().toString(36), name: f.name.value, type: f.type.value, value: f.value.value, cards: [] })
    save(); renderBinders()
  }
}

function renderBinder() {
  const b = state.binders.find(x => x.id === binder)
  const all = binderCards(b), cards = applyFilters(all)
  $('#filters').innerHTML = `<div class="row"><button data-b="back">← Binders</button><b style="flex:1">${esc(b.name)}</b><button data-b="delete">Borrar</button></div>
    ${b.type === 'manual' ? '<div class="row" style="margin-top:8px"><input id="find" type="search" placeholder="Buscar carta para añadir (nombre)"></div>' : ''}
    ${filterBar(all)}`
  bindFilters($('#filters'), () => { limit = 120; renderBinder() })
  $('#count').textContent = `${cards.filter(c => state.owned[c.id]).length} / ${cards.length}`
  $('#main').innerHTML = cards.length ? `<div class="grid">${cards.slice(0, limit).map(c =>
    `<button class="tile ${state.owned[c.id] ? 'own' : 'miss'}" data-open="${esc(c.id)}"><div class="pic">${img(c)}</div><small>${esc(c.name)}</small></button>`).join('')}</div>
    ${cards.length > limit ? '<button class="more" data-b="more">Ver más</button>' : ''}`
    : `<p class="empty">${all.length ? 'No hay cartas con esos filtros.' : 'Binder vacío. Busca una carta arriba o usa «+ Binder» desde la Pokédex.'}</p>`
  const find = $('#find')
  if (find) find.onchange = () => {
    const q = find.value.trim().toLowerCase()
    if (q.length < 2) return
    openSheet({ title: `Resultados: ${find.value}`, cards: CARDS.filter(c => c.name.toLowerCase().includes(q)) })
  }
}

/* ---------- ajustes, copias y avisos ---------- */
function renderSettings() {
  $('#filters').innerHTML = ''
  $('#main').innerHTML = `
    <div class="box"><b>Coste de lo que me falta</b><p class="mut">Suma el precio «desde» de las cartas que has elegido en Pokédex y Megas y aún no tienes.</p>
      <button data-s="total">Calcular</button> <span id="total"></span></div>
    <div class="box"><b>Copia de seguridad</b><p class="mut">Incluye cartas, elecciones, binders y ajustes. Los datos viven solo en este dispositivo: exporta para pasarlos a otro.</p>
      <div class="row"><button data-s="export">Exportar</button><label class="btn">Importar<input id="import" type="file" accept=".json,application/json" hidden></label></div></div>
    <div class="box"><b>Versión ${VERSION}</b><p class="mut">Catálogo del ${esc(DB.built)} · ${CARDS.length.toLocaleString('es-ES')} cartas · Datos de TCGdex</p>
      <div class="row"><button data-s="news">Ver novedades</button><button data-s="update">Buscar actualización</button></div></div>`
  $('#import').onchange = async e => {
    try {
      const data = JSON.parse(await e.target.files[0].text())
      if (data.app !== 'mipokedex' || !data.state?.owned || !Array.isArray(data.state.binders)) throw 0
      if (!confirm('Esto sustituye lo que tienes ahora. ¿Seguir?')) return
      state = { ...emptyState(), ...data.state }; save(); alert('Copia importada.')
    } catch { alert('Ese archivo no es una copia válida.') }
  }
}
async function total(button) {
  const cards = [...SLOTS.dex, ...SLOTS.mega].filter(s => !slotOwned(s)).map(s => BYID.get(state.chosen[s.key])).filter(Boolean)
  button.disabled = true
  $('#total').textContent = 'Calculando…'
  await getPrices(cards)
  const known = cards.filter(c => prices[c.id]?.low)
  if ($('#total')) $('#total').textContent = `${eur(known.reduce((t, c) => t + prices[c.id].low, 0))} · ${known.length} cartas` +
    (cards.length > known.length ? ` (${cards.length - known.length} sin precio)` : '')
  button.disabled = false
}

function showNews() {
  $('#news').innerHTML = `<h2>Novedades de la versión ${VERSION}</h2><ul>${NEWS.map(n => `<li>${n}</li>`).join('')}</ul><form method="dialog"><button class="primary">Entendido</button></form>`
  $('#news').onclose = () => { state.seen = VERSION; save() }
  $('#news').showModal()
}
function toast(text, label, action) {
  const t = $('#toast')
  t.innerHTML = `<span>${text}</span>${label ? `<button>${label}</button>` : ''}`
  t.hidden = false
  if (action) t.querySelector('button').onclick = action
  else setTimeout(() => (t.hidden = true), 3000)
}

// Cabecera que se esconde al bajar y vuelve al subir un poco
let lastY = 0
addEventListener('scroll', () => {
  const header = document.querySelector('header'), y = Math.max(0, scrollY)
  if (y < 60) header.classList.remove('hide')
  else if (Math.abs(y - lastY) < 8) return
  else header.classList.toggle('hide', y > lastY && document.activeElement?.type !== 'search')
  lastY = y
}, { passive: true })

$('#nav').onclick = e => {
  const b = e.target.closest('button')
  if (!b || !DB) return
  view = b.dataset.view; binder = null; query = ''; limit = 120; panelOpen = false
  document.querySelector('header').classList.remove('hide')
  render(); scrollTo(0, 0)
}
document.querySelector('header').addEventListener('click', e => {
  const act = e.target.closest('[data-b]')?.dataset.b
  if (act === 'back') { binder = null; render() }
  if (act === 'delete' && confirm('¿Borrar este binder?')) { state.binders = state.binders.filter(b => b.id !== binder); binder = null; save(); render() }
})
$('#main').addEventListener('click', e => {
  const slot = e.target.closest('[data-slot]'), open = e.target.closest('[data-open]'), b = e.target.closest('[data-binder]')
  const s = e.target.closest('[data-s]'), more = e.target.closest('[data-b=more]')
  if (slot) {
    const found = SLOTS[view].find(x => x.key === slot.dataset.slot)
    openSheet({ title: `${num(found.d)} ${slotName(found)}`, cards: found.cards, slot: found })
  }
  if (open) {
    const c = BYID.get(open.dataset.open), current = state.binders.find(x => x.id === binder)
    openSheet({ title: c.name, cards: [c], single: true })
    if (current?.type === 'manual') {
      const rm = Object.assign(document.createElement('button'), { textContent: 'Quitar de este binder', className: 'more' })
      rm.onclick = () => { current.cards = current.cards.filter(id => id !== c.id); save(); closeSheet() }
      $('#sheet').append(rm)
    }
  }
  if (b) { binder = b.dataset.binder; limit = 120; filters = noFilters(); render(); scrollTo(0, 0) }
  if (more) { limit += 120; renderBinder() }
  if (s?.dataset.s === 'total') total(s)
  if (s?.dataset.s === 'news') showNews()
  if (s?.dataset.s === 'update') navigator.serviceWorker?.getRegistration().then(r => r?.update()).then(() => toast('Comprobado. Si hay versión nueva, verás el aviso.'))
  if (s?.dataset.s === 'export') {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'mipokedex', version: VERSION, state })], { type: 'application/json' }))
    a.download = `mipokedex-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
})

if ('serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller
  let reloading = false
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !reloading) { reloading = true; location.reload() } })
  navigator.serviceWorker.register('sw.js').then(reg => {
    const offer = w => toast('Hay una actualización de la app.', 'Actualizar', () => w.postMessage('skip'))
    if (reg.waiting && had) offer(reg.waiting)
    reg.addEventListener('updatefound', () => {
      const w = reg.installing
      w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w) })
    })
  }).catch(() => {})
}
init().catch(err => { console.error(err); $('#main').innerHTML = '<p class="empty">No se ha podido cargar el catálogo. Recarga la página.</p>' })
