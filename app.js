'use strict'
const VERSION = '1.4'
const NEWS = ['Recuperadas miles de cartas secretas, sobre todo asiáticas, que no aparecían en su Pokémon.',
  'Puedes marcar varias rarezas a la vez: se muestran las que sean de cualquiera de ellas.',
  'En Pokédex y Megas, en color las cartas asignadas y con ✓ las que ya tienes.',
  'En el detalle, el precio de cada tienda aparece bajo su botón.']
const LANGS = { en: ['Inglés', 1], es: ['Español', 4], fr: ['Francés', 2], de: ['Alemán', 3], it: ['Italiano', 5], pt: ['Portugués', 8], ja: ['Japonés', 7], ko: ['Coreano', 10], 'zh-cn': ['Chino simpl.', 6], 'zh-tw': ['Chino trad.', 11] }
const TYPES = { Grass: 'Planta', Fire: 'Fuego', Water: 'Agua', Lightning: 'Rayo', Psychic: 'Psíquico', Fighting: 'Lucha', Darkness: 'Oscuro', Metal: 'Metal', Dragon: 'Dragón', Fairy: 'Hada', Colorless: 'Incoloro' }
const REGION = ['', 'de Alola', 'de Galar', 'de Hisui', 'de Paldea']
const GENS = [[1, 151], [152, 251], [252, 386], [387, 493], [494, 649], [650, 721], [722, 809], [810, 905], [906, 1025]]
const DAY = 864e5

const $ = s => document.querySelector(s)
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const load = (k, def) => { try { return JSON.parse(localStorage.getItem(k)) ?? def } catch { return def } }
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true } catch { return false } }
const emptyState = () => ({ owned: {}, chosen: {}, binders: [], lang: '', sort: 'date', seen: '', fa: false, faFix: {}, exFull: false, rar: [], noImgHide: false })
let state = { ...emptyState(), ...load('mpdx-state', {}) }
let prices = load('mpdx-prices', {})
const save = () => { if (!store('mpdx-state', state)) alert('No se han podido guardar los cambios en este navegador.') }

let DB, CARDS = [], BYID = new Map(), SLOTS = { dex: [], mega: [] }
let view = 'dex', binder = null, query = '', gen = 0, have = '', limit = 120
let ptype = '', form = '', picked = ''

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
const isEx = c => /([ -]|[^A-Za-z ])(ex|EX)$/.test(c.name)
const isFull = c => (state.faFix[c.id] ?? (c.fa || (state.exFull && isEx(c)) ? 1 : 0)) === 1
const rarity = c => c.rarity && c.rarity !== 'None' ? c.rarity : 'Sin rareza'
const inRarity = c => !state.rar.length || state.rar.includes(rarity(c))
const passes = c => inLang(c) && inRarity(c) && (!state.fa || isFull(c))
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
function cmLink(c) {
  // Siempre en inglés: con el nombre del Pokémon salen todas sus versiones de esa expansión
  const name = DB.dexNames[c.forms[0]?.[0]] || c.name
  const set = c.set.cm ? `idExpansion=${c.set.cm}&` : ''
  return `https://www.cardmarket.com/es/Pokemon/Products/Search?${set}searchString=${encodeURIComponent(name)}`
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

let rarityOpen = false
function rarityPicker() {
  const all = [...new Set(CARDS.map(rarity))].sort((a, b) => a.localeCompare(b))
  return `<details class="rarities" ${rarityOpen ? 'open' : ''}><summary>Rarezas${state.rar.length ? ` (${state.rar.length})` : ''}</summary><div class="checks">${all.map(r =>
    `<label><input type="checkbox" data-r="${esc(r)}" ${state.rar.includes(r) ? 'checked' : ''}> ${esc(r)}</label>`).join('')}</div></details>`
}
function bindRarity(root, redraw) {
  const box = root.querySelector('.rarities')
  if (!box) return
  box.ontoggle = () => { rarityOpen = box.open }
  box.querySelectorAll('[data-r]').forEach(el => el.onchange = () => {
    state.rar = el.checked ? [...state.rar, el.dataset.r] : state.rar.filter(r => r !== el.dataset.r)
    save(); redraw()
  })
}

const faButton = () => `<button id="fa" class="${state.fa ? 'on' : ''}" aria-pressed="${state.fa}">${state.fa ? '✓ ' : ''}Full art</button>`

const mainSelect = (id, label, values, current) => `<select id="${id}" aria-label="${label}"><option value="">${label}</option>${values.map(([v, n]) => `<option value="${v}" ${current === v ? 'selected' : ''}>${n}</option>`).join('')}</select>`

function renderDex() {
  $('#filters').innerHTML = `<div class="row">
    <input id="q" type="search" placeholder="Nombre o número" value="${esc(query)}">${faButton()}</div>
    ${panel([gen, have, state.lang, ptype, form, picked, state.rar.length].filter(Boolean).length, `
    <select id="gen" aria-label="Generación"><option value="0">Todas las gen.</option>${GENS.map((_, i) => `<option value="${i + 1}" ${gen === i + 1 ? 'selected' : ''}>Gen ${i + 1}</option>`).join('')}</select>
    <select id="have" aria-label="Estado"><option value="">Tengo y faltan</option><option value="yes" ${have === 'yes' ? 'selected' : ''}>Tengo</option><option value="no" ${have === 'no' ? 'selected' : ''}>Me faltan</option></select>
    ${langSelect()}
    ${mainSelect('ptype', 'Todos los tipos', Object.entries(TYPES), ptype)}
    ${view === 'dex' ? mainSelect('form', 'Todas las formas', [['0', 'Originales'], ['1', 'De Alola'], ['2', 'De Galar'], ['3', 'De Hisui'], ['4', 'De Paldea']], form) : ''}
    ${mainSelect('picked', 'Elegidas y sin elegir', [['yes', 'Con carta elegida'], ['no', 'Sin carta elegida']], picked)}
    ${rarityPicker()}`)}`
  bindPanel($('#filters'))
  bindRarity($('#filters'), renderDex)
  $('#ptype').onchange = e => { ptype = e.target.value; drawSlots() }
  $('#picked').onchange = e => { picked = e.target.value; drawSlots() }
  if ($('#form')) $('#form').onchange = e => { form = e.target.value; drawSlots() }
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

const OWNED = '<span class="badge" title="La tengo">✓</span>'
function drawSlots() {
  const q = query.trim().toLowerCase()
  const all = SLOTS[view].filter(s => (!state.fa && !state.rar.length) || s.cards.some(c => inRarity(c) && (!state.fa || isFull(c))))
  const list = all.filter(s => {
    if (gen && (s.d < GENS[gen - 1][0] || s.d > GENS[gen - 1][1])) return false
    if (q && !(slotName(s).toLowerCase().includes(q) || String(s.d) === q)) return false
    if (ptype && !s.cards.some(c => c.type === ptype)) return false
    if (form && view === 'dex' && s.r !== +form) return false
    if (picked && !!state.chosen[chosenKey(s)] !== (picked === 'yes')) return false
    return !have || slotOwned(s) === (have === 'yes')
  })
  $('#count').textContent = `${all.filter(slotOwned).length} / ${all.length}`
  $('#main').innerHTML = list.length ? `<div class="grid">${list.map(s => {
    const c = slotCard(s)
    const assigned = !!state.chosen[chosenKey(s)]
    return `<button class="tile ${assigned ? 'set' : 'miss'}" data-slot="${s.key}"><div class="pic">${c ? img(c) : 'Sin cartas'}</div>${c && state.owned[c.id] ? OWNED : ''}<small>${num(s.d)} ${esc(slotName(s))}</small></button>`
  }).join('')}</div>` : '<p class="empty">No hay nada con esos filtros.</p>'
}

/* ---------- ficha con la lista de cartas ---------- */
let sheet = null // { title, cards, slot, shown }
function openSheet(data) {
  filters = noFilters(); panelOpen = false
  sheet = { shown: 60, ...data }
  updateSheet()
  if (!$('#sheet').open) { $('#sheet').showModal(); history.pushState({ sheet: 1 }, '') }
  $('#sheet').scrollTop = 0
}

const noFilters = () => ({ serie: '', have: '', set: '', illu: '', kind: '', origin: '', max: '' })
let filters = noFilters()
const kind = c => c.name.match(/(VMAX|VSTAR|V-UNION|GX|ex|EX)$/)?.[1] || (/[^A-Za-z]V$/.test(c.name) ? 'V' : 'normal')
const applyFilters = (list, ignorePrice) => list.filter(c => passes(c) &&
  (!filters.serie || c.set.serie === filters.serie) &&
  (!filters.set || c.sk === filters.set) &&
  (!filters.illu || c.illu === filters.illu) &&
  (!filters.kind || kind(c) === filters.kind) &&
  (!filters.origin || !!c.set.asia === (filters.origin === 'asia')) &&
  (!filters.have || !!state.owned[c.id] === (filters.have === 'yes')) &&
  (ignorePrice || !filters.max || prices[c.id]?.low <= +filters.max) &&
  (!state.noImgHide || !noImg.has(c.id)))

// Las opciones salen de las propias cartas, así no hay filtros vacíos
function filterBar(all) {
  const select = (key, label, values) => `<select data-f="${key}" aria-label="${label}"><option value="">${label}</option>${values.map(([v, n]) => `<option value="${esc(v)}" ${filters[key] === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`
  const unique = f => [...new Set(all.map(f).filter(v => v && v !== 'None'))]
  const series = new Map()
  all.forEach(c => series.has(c.set.serie) || series.set(c.set.serie, c.set.date.slice(0, 4)))
  const sets = new Map(all.map(c => [c.sk, `${c.set.name} (${c.set.date.slice(0, 4)})`]))
  const active = [...Object.values(filters), state.rar.length, state.lang, state.noImgHide].filter(Boolean).length
  return `<div class="row filterbar">${faButton()}</div>${panel(active, `
    ${rarityPicker()}
    ${select('kind', 'Versión', unique(kind).map(k => [k, k === 'normal' ? 'Normal' : k]))}
    ${select('set', 'Expansión', [...sets])}
    ${select('serie', 'Época', [...series].map(([k, year]) => [k, `${k} (${year})`]))}
    ${select('illu', 'Ilustrador', unique(c => c.illu).sort().map(n => [n, n]))}
    ${select('origin', 'Origen', [['west', 'Occidentales'], ['asia', 'Asiáticas']])}
    ${select('have', 'Tengo y faltan', [['yes', 'Las que tengo'], ['no', 'Me faltan']])}
    ${select('max', 'Cualquier precio', ['1', '2', '5', '10', '20', '50', '100'].map(n => [n, `Hasta ${n} €`]))}
    <select data-f="lang" aria-label="Idioma">${langSelect().replace(/^<select[^>]*>|<\/select>$/g, '')}</select>
    <label class="btn"><input type="checkbox" data-f="img" ${state.noImgHide ? 'checked' : ''}> Ocultar sin imagen</label>
    <button data-f-clear>Quitar filtros</button>`)}`
}
function bindFilters(root, redraw) {
  bindPanel(root)
  bindRarity(root, redraw)
  root.querySelectorAll('[data-f]').forEach(el => el.onchange = () => {
    const key = el.dataset.f
    if (key === 'lang') state.lang = el.value
    else if (key === 'img') state.noImgHide = el.checked
    else filters[key] = el.value
    save(); redraw()
  })
  const clear = root.querySelector('[data-f-clear]')
  if (clear) clear.onclick = () => { filters = noFilters(); state.rar = []; state.lang = ''; state.noImgHide = false; state.fa = false; save(); redraw() }
  const fa = root.querySelector('#fa')
  if (fa) fa.onclick = () => { state.fa = !state.fa; save(); redraw() }
}

const sheetCards = () => {
  const list = applyFilters(sheet.cards)
  const price = c => prices[c.id]?.low ?? Infinity
  return state.sort === 'price' ? [...list].sort((a, b) => price(a) - price(b)) : list
}
const shortPrice = p => !p ? '…' : p.low ? eur(p.low) : '—'

function cardCell(c) {
  const mark = (state.chosen[chosenKey(sheet.slot || { key: '' })] === c.id ? '★ ' : '') 
  return `<button class="cell ${state.owned[c.id] ? 'own' : ''}" data-card="${esc(c.id)}"><div class="pic">${img(c)}</div>${state.owned[c.id] ? OWNED : ''}<span class="price">${mark}<b>${shortPrice(prices[c.id])}</b></span></button>`
}

function drawSheet() {
  const list = sheetCards()
  $('#sheet').innerHTML = `<div class="row"><h2>${esc(sheet.title)}</h2><button data-act="close">Cerrar</button></div>
    ${filterBar(sheet.cards)}
    <div class="row" style="margin-top:8px">
      <select id="sort"><option value="date">Más antigua primero</option><option value="price" ${state.sort === 'price' ? 'selected' : ''}>Más barata primero</option></select>
      ${sheet.slot ? '<button class="primary" data-act="cheap">Elegir la más barata</button>' : ''}
    </div><div class="mut" id="status">${list.length} cartas</div>
    <div class="cgrid">${list.slice(0, sheet.shown).map(cardCell).join('')}</div>
    ${list.length ? '' : '<p class="empty">No hay cartas con esos filtros.</p>'}
    ${list.length > sheet.shown ? '<button class="more" data-act="more">Ver más</button>' : ''}`
  bindFilters($('#sheet'), updateSheet)
  $('#sort').onchange = e => { state.sort = e.target.value; save(); updateSheet() }
  refreshPrices(list.slice(0, sheet.shown))
}
// Para ordenar o filtrar por precio hacen falta antes todos los precios
async function updateSheet() {
  const mine = sheet
  drawSheet()
  if (state.sort === 'price' || filters.max) {
    await loadAllPrices()
    if (sheet === mine) drawSheet()
  }
}

async function refreshPrices(cards) {
  const mine = sheet
  await getPrices(cards, (c, p) => {
    if (sheet !== mine) return
    const cell = [...$('#sheet').querySelectorAll('[data-card]')].find(r => r.dataset.card === c.id)
    if (cell) cell.querySelector('.price b').textContent = shortPrice(p)
  })
}
async function loadAllPrices() {
  const list = applyFilters(sheet.cards, true)
  let done = 0
  await getPrices(list, () => { const el = $('#status'); if (el) el.textContent = `Buscando precios… ${++done} / ${list.length}` })
}

/* ---------- detalle de una carta ---------- */
document.body.insertAdjacentHTML('beforeend', '<dialog id="detail"></dialog>')
let detail = null // { card, slot, binder }
function openDetail(card, slot, fromBinder) {
  detail = { card, slot, binder: fromBinder }
  drawDetail()
  $('#detail').showModal()
  history.pushState({ sheet: 1 }, '')
  $('#detail').scrollTop = 0
  getPrice(card).then(() => { if (detail?.card === card && $('#detail').open) drawDetail() })
}
function drawDetail() {
  const { card: c, slot: s, binder: b } = detail, p = prices[c.id]
  const chosen = s && state.chosen[chosenKey(s)] === c.id
  $('#detail').innerHTML = `<div class="row"><h2>${esc(c.name)}</h2><button data-act="close">Cerrar</button></div>
    <div class="big pic">${img(c)}</div>
    <div class="mut">${esc(c.set.name)} · ${esc(c.localId)} · ${c.set.date.slice(0, 4)}${c.set.asia ? ' · asiática' : ''}<br>${esc([c.rarity, c.illu].filter(Boolean).join(' · '))}</div>
    <div class="actions" data-card="${esc(c.id)}">
      <button data-act="own" class="${state.owned[c.id] ? 'on' : ''}">${state.owned[c.id] ? '✓ La tengo' : 'La tengo'}</button>
      ${s ? `<button data-act="pick" class="${chosen ? 'on' : ''}">${chosen ? '★ En el binder' : 'Elegir'}</button>` : ''}
      <button data-act="add">+ Binder</button>
      <button data-act="fa" class="${isFull(c) ? 'on' : ''}">${isFull(c) ? '✓ Es full art' : 'No es full art'}</button>
      <a class="btn" target="_blank" rel="noopener" href="${cmLink(c)}">Cardmarket<span class="price">${priceText(p)}</span></a>
      ${c.tcg ? `<a class="btn" target="_blank" rel="noopener" href="https://www.tcgplayer.com/product/${c.tcg}">TCGplayer<span class="price">${!p ? '…' : p.usd ? '$' + p.usd.toFixed(2) : 'Sin precio'}</span></a>` : ''}
      ${b ? '<button data-act="remove">Quitar de este binder</button>' : ''}
    </div>`
}
const closeSheet = () => history.back()
addEventListener('popstate', () => {
  if ($('#detail').open) {
    $('#detail').close()
    if ($('#sheet').open) { const top = $('#sheet').scrollTop; drawSheet(); $('#sheet').scrollTop = top } else render()
  } else if ($('#sheet').open) { $('#sheet').close(); panelOpen = false; render() }
})
for (const d of [$('#sheet'), $('#detail')]) d.addEventListener('cancel', e => { e.preventDefault(); closeSheet() })

$('#sheet').addEventListener('click', async e => {
  const cell = e.target.closest('.cell')
  if (cell) return openDetail(BYID.get(cell.dataset.card), sheet.slot)
  const act = e.target.closest('[data-act]')?.dataset.act
  if (act === 'close') return closeSheet()
  if (act === 'more') { const top = $('#sheet').scrollTop; sheet.shown += 60; drawSheet(); $('#sheet').scrollTop = top }
  if (act === 'cheap') {
    e.target.disabled = true
    await loadAllPrices()
    const best = applyFilters(sheet.cards).filter(c => prices[c.id]?.low).sort((a, b) => prices[a.id].low - prices[b.id].low)[0]
    if (!best) { e.target.disabled = false; return void ($('#status').textContent = 'No se ha encontrado ningún precio.') }
    state.chosen[chosenKey(sheet.slot)] = best.id
    state.sort = 'price'
    save(); drawSheet(); $('#sheet').scrollTop = 0
  }
})

$('#detail').addEventListener('click', e => {
  const el = e.target.closest('[data-act]')
  if (!el) return
  const act = el.dataset.act, id = detail.card.id
  if (act === 'close') return closeSheet()
  if (act === 'add') return addToBinder(id, el)
  if (act === 'own') { state.owned[id] ? delete state.owned[id] : state.owned[id] = 1 }
  if (act === 'pick') { const k = chosenKey(detail.slot); state.chosen[k] === id ? delete state.chosen[k] : state.chosen[k] = id }
  if (act === 'fa') state.faFix[id] = isFull(detail.card) ? 0 : 1
  if (act === 'remove') detail.binder.cards = detail.binder.cards.filter(x => x !== id)
  save()
  if (act === 'remove') return closeSheet()
  drawDetail()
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
    `<button class="tile ${b.type === 'manual' || state.owned[c.id] ? 'set' : 'miss'}" data-open="${esc(c.id)}"><div class="pic">${img(c)}</div>${state.owned[c.id] ? OWNED : ''}<small>${esc(c.name)}</small></button>`).join('')}</div>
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
    <div class="box"><b>Full art</b><p><label><input id="exfull" type="checkbox" ${state.exFull ? 'checked' : ''}> Contar también las «ex» y «EX»</label></p></div>
    <div class="box"><b>Copia de seguridad</b><p class="mut">Incluye cartas, elecciones, binders y ajustes. Los datos viven solo en este dispositivo: exporta para pasarlos a otro.</p>
      <div class="row"><button data-s="export">Exportar</button><label class="btn">Importar<input id="import" type="file" accept=".json,application/json" hidden></label></div></div>
    <div class="box"><b>Versión ${VERSION}</b><p class="mut">Catálogo del ${esc(DB.built)} · ${CARDS.length.toLocaleString('es-ES')} cartas · Datos de TCGdex</p>
      <div class="row"><button data-s="news">Ver novedades</button><button data-s="update">Buscar actualización</button></div></div>`
  $('#exfull').onchange = e => { state.exFull = e.target.checked; save() }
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
    const current = state.binders.find(x => x.id === binder)
    openDetail(BYID.get(open.dataset.open), null, current?.type === 'manual' ? current : null)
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
