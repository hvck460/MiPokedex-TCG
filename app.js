'use strict'
const VERSION = '2.11'
const NEWS = ['Checklist: filtro Todos / Sin tick / Con tick (se combina con los demás filtros). Las casillas con tick llevan un ☑ también en la vista normal si aún no tienes la carta.',
  'Arreglado: en el móvil no se podía ver la última hoja.',
  'Buscar: debajo de cada carta ahora sale el precio más barato en vez de la expansión.',
  'Paldea ahora sigue el orden de la Pokédex nacional (con Wooper y Tauros de Paldea en su sitio). Alola, Galar y Hisui no cambian.',
  'Pokédex en orden de binder: gens 1-6 en orden nacional y después un bloque por región (Alola, Galar, Hisui, Paldea) con sus Pokémon y sus formas regionales en el orden de su Pokédex regional.',
  'La checklist ☑ enseña también el sprite de cada Pokémon junto al número y el nombre.',
  'Botón ☑ (junto a Full art): checklist aparte para ir tachando. Muestra número y nombre en las mismas hojas y, al tocar una casilla, solo se marca con ✓ (no cambia las cartas que tienes ni abre nada). Funciona en Pokédex, Megas y binders.',
  'En PC la hoja 1 va sola y las demás de dos en dos (2-3, 4-5…).',
  'Arreglado el botón «Actualizar» (a veces no hacía nada si había imágenes cargando).',
  'En PC (pantalla ancha) la Pokédex y los binders enseñan dos hojas a la vez, como un libro abierto. Las flechas ← → del teclado pasan de hoja.',
  'Rayquaza ya no sale dos veces en la Pokédex (las cartas «Delta» venían con un número 384.1).',
  'Nueva hoja de 20 (5 columnas × 4 filas) para tus binders: cámbiala en el selector de vista o al crear el binder.',
  'La pestaña Buscar ahora tiene los mismos filtros que el resto (rareza, ilustrador, Pokémon, expansión, tipo, precio…).',
  'Pokémon, ilustrador y expansión se eligen con un buscador: escribes y saltas directo, también al crear binders.',
  'El Worker ya no escribe en KV para los precios y el índice (se guarda en tu móvil). Hay que pegar el Worker nuevo en Cloudflare: Ajustes → «Guardar y probar» te dice si es la versión 2.3.',
  'Si un binder oculta cartas, ahora lo ves: el filtro «Solo full art» (y los demás) aparece arriba con una ✕ para quitarlo.',
  'Binders por expansión: las subsecciones se unen a su expansión (Galería de Galar con Cenit Supremo, 30th Classic con 30th Celebration, Shiny Vaults, Trainer Galleries…).',
  'Binders y Pokédex con las cartas a color (las tuyas llevan ✓). Si prefieres el gris: Ajustes → Cartas que no tengo.',
  'La carta que se enseña mientras no la tienes sigue tu orden: SIR > IR = CHR = promo full art > UR > SR > EX/V full art.',
  'Filtro por generación: las formas regionales cuentan en la suya (Alola 7, Galar y Hisui 8, Paldea 9). Stamps y baby shiny ya no son full art.',
  'Botón «Esto está mal» en cada carta, pantalla Salud del catálogo y punto de estado de conexiones (arriba a la derecha).',
  'Vistas guardadas de filtros, «Ir a…» un Pokémon, la app recuerda la hoja en la que estabas y modo rápido ⚡.',
  'Guardar imágenes para usar sin conexión, hoja de binder como imagen y las elegidas más baratas que te faltan.']
const LANGS = { en: ['Inglés', 1], es: ['Español', 4], fr: ['Francés', 2], de: ['Alemán', 3], it: ['Italiano', 5], pt: ['Portugués', 8], ja: ['Japonés', 7], ko: ['Coreano', 10], 'zh-cn': ['Chino simpl.', 6], 'zh-tw': ['Chino trad.', 11] }
const TYPES = { Grass: 'Planta', Fire: 'Fuego', Water: 'Agua', Lightning: 'Rayo', Psychic: 'Psíquico', Fighting: 'Lucha', Darkness: 'Oscuro', Metal: 'Metal', Dragon: 'Dragón', Fairy: 'Hada', Colorless: 'Incoloro' }
const REGION = ['', 'de Alola', 'de Galar', 'de Hisui', 'de Paldea']
// Una forma regional cuenta en la generación donde se introdujo; las Megas, en la 6 (las nuevas de Leyendas Z-A, en la 9)
const REG_GEN = { 1: 7, 2: 8, 3: 8, 4: 9 }
const ZA_MEGAS = new Set([36, 71, 121, 149, 154, 160, 227, 478, 500, 530, 545, 560, 604, 609, 652, 655, 658, 668, 670, 687, 689, 691, 701, 718, 780, 870])
const GENS = [[1, 151], [152, 251], [252, 386], [387, 493], [494, 649], [650, 721], [722, 809], [810, 905], [906, 1025]]
const DAY = 864e5

const $ = s => document.querySelector(s)
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const load = (k, def) => { try { return JSON.parse(localStorage.getItem(k)) ?? def } catch { return def } }
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true } catch { return false } }
const emptyState = () => ({ cond: {}, olang: {}, fav: {}, wish: {}, trade: {}, notes: {}, hist: [], sizes: {}, theme: 'auto', acc: '#ffcb3d', lastExport: 0, remind: 0, owned: {}, chosen: {}, binders: [], lang: '', sort: 'rare', seen: '', fa: false, faFix: {}, exFull: false, rar: [], noImgHide: false, gray: false, fix: {}, views: [] })
let state = { ...emptyState(), ...load('mpdx-state', {}) }
for (const k of Object.keys(state.chosen)) { // antes había una elección aparte para el modo full art: se unifican
  if (!k.endsWith('|fa')) continue
  const base = k.slice(0, -3)
  if (!state.chosen[base]) state.chosen[base] = state.chosen[k]
  delete state.chosen[k]
}
if (state.sortV !== 2) { state.sort = 'rare'; state.sortV = 2 }
let prices = load('mpdx-prices', {})
let FX = load('mpdx-fx', { r: 0.86, at: 0 }) // dólares → euros
// Lo más barato entre todas las tiendas, en euros
function cheap(p) {
  if (!p) return null
  const o = []
  if (p.low) o.push({ v: p.low, store: 'Cardmarket' })
  if (p.tl) o.push({ v: p.tl * FX.r, store: 'TCGplayer' })
  if (p.ct) o.push({ v: p.ct, store: 'CardTrader' })
  return o.sort((a, b) => a.v - b.v)[0] || null
}
const cheapV = p => cheap(p)?.v || 0
const save = () => {
  state.mod = Date.now()
  if (!store('mpdx-state', state)) alert('No se han podido guardar los cambios en este navegador.')
  if (typeof syncSoon === 'function') syncSoon()
}

let DB, CARDS = [], BYID = new Map(), SLOTS = { dex: [], mega: [] }
let view = 'dex', binder = null, query = '', gen = 0, have = '', limit = 120
let ptype = '', form = '', picked = '', mset = { regions: [], sets: [] }

async function init() {
  DB = await (await fetch('catalog.json')).json()
  CARDS = DB.cards.map(([sk, localId, name, forms, langs, illu, type, rarity, cm, tcg, fa, pt]) =>
    ({ id: sk + '|' + localId, set: DB.sets[sk], sk, localId, name, forms, langs, illu, type, rarity, cm, tcg, fa, pt }))
  CARDS = applyFixes(CARDS)
  for (const c of CARDS) c.sg = setGroup(c.sk)
  CARDS.sort((a, b) => (a.set.date || '9999').localeCompare(b.set.date || '9999') || a.set.asia - b.set.asia || a.sk.localeCompare(b.sk) || a.localId.localeCompare(b.localId, undefined, { numeric: true }))
  CARDS.forEach((c, i) => { BYID.set(c.id, c); c.i = i })
  buildGroups()
  buildSlots()
  navRestore()
  render()
  updateConn()
  if (state.seen !== VERSION) showNews()
  startBackground()
  if (typeof syncPull === 'function') syncPull()
}

// Subsecciones que se tratan como parte de su expansión (Galería de Galar → Zenit Supremo, etc.)
const PARENT = { 'w:sma': 'w:sm115', 'w:swsh4.5sv': 'w:swsh4.5', 'w:cel25cc': 'w:cel25', 'w:swsh9tg': 'w:swsh9', 'w:swsh10tg': 'w:swsh10',
  'w:swsh11tg': 'w:swsh11', 'w:swsh12tg': 'w:swsh12', 'w:swsh12.5gg': 'w:swsh12.5', 'w:30th-c': 'w:30th', 'w:exu': 'w:ex10' }
const setGroup = sk => PARENT[sk] && DB.sets[PARENT[sk]] ? PARENT[sk] : sk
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
const REGIONS = [['west', 'Internacional'], ['ja', 'Japonés'], ['zh', 'Chino']]
const regionOf = k => k[0] === 'w' ? 'west' : k[0] === 'a' ? 'ja' : 'zh'
const setHit = (c, sel) => (!sel.regions.length || sel.regions.includes(regionOf(c.sk))) && (!sel.sets.length || sel.sets.some(k => setGroup(k) === c.sg))
const setCount = sel => sel.regions.length + sel.sets.length
const inSet = c => setHit(c, mset)
const passes = c => inLang(c) && inRarity(c) && (!state.fa || isFull(c))
const RANK = { 'Mega Hyper Rare': 100, 'Special illustration rare': 95, 'Hyper rare': 92, 'Secret Rare': 90, 'Shiny Ultra Rare': 88, 'Mega Attack Rare': 87, 'Illustration rare': 85, 'Shiny rare VMAX': 84, 'Shiny rare V': 82, 'Shiny rare': 80, 'Amazing Rare': 78, 'Rare PRIME': 76, LEGEND: 76, 'Holo Rare VMAX': 75, 'Holo Rare VSTAR': 74, 'Ultra Rare': 72, 'Triple Rare': 70, 'Character Super Rare': 70, 'Radiant Rare': 68, 'ACE SPEC Rare': 66, 'Holo Rare V': 64, 'Double rare': 62, 'Rare Shining': 60, 'Character Rare': 58, 'Futuristic Rare': 56, 'RGB Rare': 56, 'Black White Rare': 56, 'Pikachu Rare': 56, 'Full Art Trainer': 55, 'Rare Holo LV.X': 54, 'Holo Rare': 50, 'Rare Holo': 48, 'Classic Collection': 45, Promo: 40, Rare: 35, Uncommon: 20, Common: 10 }
const rank = c => RANK[c.rarity] ?? 0
// Prioridad de la carta que se enseña mientras no la tienes:
// SIR > IR = CHR = promo full art > UR > SR > EX full art = V full art (y el resto, por rareza)
const FULL_EXV = /EX$|[^A-Za-z]V$|^V$/
function tier(c) {
  const r = (c.rarity || '').toLowerCase(), full = isFull(c)
  if (r === 'special illustration rare') return 7
  if (r === 'illustration rare' || /^character (super )?rare$/.test(r) || (full && r === 'promo')) return 6
  if (/^(hyper rare|mega hyper rare|secret rare|shiny ultra rare)$/.test(r)) return 5
  if (full && FULL_EXV.test(c.name)) return 3
  if (r === 'ultra rare') return 4
  return full ? 2 : 0
}
const better = (a, b) => tier(b) - tier(a) || rarer(a, b)
const rarer = (a, b) => rank(b) - rank(a) || a.i - b.i
const chosenKey = s => s.key
const fold = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const hayOf = c => c._h ??= fold([c.name, ...c.forms.map(f => DB.dexNames[f[0]]), c.set.name, c.set.alt, c.set.id, c.illu, c.localId, rarity(c)].join(' '))
const qty = id => +state.owned[id] || 0
const COND = [['MT', 'Mint'], ['NM', 'Near Mint'], ['EX', 'Excellent'], ['GD', 'Good'], ['LP', 'Light Played'], ['PL', 'Played'], ['PO', 'Poor']]
const num = d => '#' + String(d).padStart(4, '0')

/* ---------- imágenes, precios y enlaces ---------- */
function images(c, want = state.lang) {
  if (c.pt.startsWith('tc:')) return [`https://asia.pokemon-card.com/tw/card-img/${c.pt.slice(3)}.png`]
  if (c.pt.startsWith('sc:')) return [`https://raw.githubusercontent.com/duanxr/PTCG-CHS-Datasets/main/img/${c.pt.slice(3)}.png`]
  const pref = c.set.asia ? [want, 'ja', 'zh-tw', 'zh-cn'] : [want, 'en', 'es']
  const langs = [...new Set([...pref, ...c.langs])].filter(l => c.langs.includes(l))
  const urls = langs.slice(0, 3).map(l => `https://assets.tcgdex.net/${l}/${c.set.serie}/${c.set.id}/${c.localId}/low.webp`)
  const tcgImg = c.tcg ? [`https://product-images.tcgplayer.com/fit-in/437x437/${c.tcg}.jpg`, `https://tcgplayer-cdn.tcgplayer.com/product/${c.tcg}_200w.jpg`] : []
  // En sets asiáticos las imágenes de TCGdex a veces no corresponden a la carta: manda la de TCGplayer (por id de producto)
  if (c.set.asia && tcgImg.length) urls.unshift(...tcgImg)
  if (c.pt && !(want && want !== 'en')) urls.splice(1, 0, `https://images.pokemontcg.io/${c.pt}.png`)
  if (!c.set.asia) urls.push(...tcgImg)
  const list = urls.map(encodeURI)
  return typeof cloudOn === 'function' && cloudOn() ? list.concat(list.slice(0, 3).map(cloudImg)) : list
}
const img = (c, lang, eager) => {
  const [first, ...rest] = images(c, lang || undefined)
  return `<img loading="${eager ? 'eager' : 'lazy'}" decoding="async" alt="${esc(c.name)}" data-id="${esc(c.id)}" data-first="${first}" data-rest="${rest.join(' ')}" src="${first}" data-next="${rest.join(' ')}">`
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
  if (!el.dataset.retried && navigator.onLine && el.dataset.first) {
    // un fallo suelto de red no debe dejar la carta sin imagen: un reintento
    el.dataset.retried = '1'
    setTimeout(() => { el.dataset.next = el.dataset.rest || ''; el.src = el.dataset.first + (el.dataset.first.includes('?') ? '&' : '?') + 'r=1' }, 1500)
    return
  }
  if (navigator.onLine) noImg.add(el.dataset.id)
  const tile = el.closest('[data-slot]')
  if (tile && DB) {
    // En el hueco, probamos con otra carta del mismo Pokémon
    const s = SLOTS[view]?.find(x => x.key === tile.dataset.slot)
    const st = s && slotState(s), other = st && !st.picked && !st.owned && st.card
    if (other && !noImg.has(other.id)) return void (el.parentNode.innerHTML = img(other))
  }
  const c = BYID.get(el.dataset.id), ph = document.createElement('span')
  ph.className = 'noimg'
  ph.innerHTML = `<b>${esc(el.alt)}</b>${c ? `<small>${esc(c.set.en || c.set.name)} · ${esc(c.localId)}</small>` : ''}`
  el.replaceWith(ph)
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
  const p = (async () => {
    const value = { at: Date.now() }
    if (!/^[tc]:/.test(c.sk)) {
      try {
        const r = await fetch(`https://api.tcgdex.net/v2/${lang}/cards/${encodeURIComponent(c.set.id + '-' + c.localId)}`)
        if (!r.ok && r.status !== 404) throw new Error(r.status)
        if (r.ok) Object.assign(value, parsePrice(await r.json()))
      } catch { value.failed = true }
    }
    // Tu Worker añade el precio de TCGplayer (también el de las cartas japonesas)
    const extra = await cloudPrice(c).catch(() => null)
    if (extra) { Object.assign(value, extra); delete value.failed }
    return value.failed ? { failed: true } : (prices[c.id] = value)
  })().finally(() => pending.delete(c.id))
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
const variantStrip = c => c.vs.length < 2 ? '' : `<div class="vars" role="group" aria-label="Idioma de la carta">${c.vs.map(x =>
  `<button class="chip ${x === c ? 'on' : ''}" data-var="${esc(x.id)}">${['Internacional', 'Japonés', 'Chino trad.', 'Chino simp.'][x.fam]}${qty(x.id) ? ' ✓' : ''}<small>${shortPrice(prices[x.id])}</small></button>`).join('')}</div>`
const cheapHtml = p => { const b = cheap(p); return !p ? 'Buscando precios…' : b ? `Más barato: <b>${eur(b.v)}</b> en ${b.store}` : p.failed ? 'Sin conexión con los precios' : 'Sin precio en ninguna tienda' + (typeof cloudOn === 'function' && !cloudOn() ? ' <span class="mut">(conecta tu Worker en Ajustes para más tiendas)</span>' : '')}
function cmLink(c) {
  // Siempre en inglés: con el nombre del Pokémon salen todas sus versiones de esa expansión
  const name = DB.dexNames[c.forms[0]?.[0]] || c.name
  const set = c.set.cm ? `idExpansion=${c.set.cm}&` : ''
  return `https://www.cardmarket.com/es/Pokemon/Products/Search?${set}searchString=${encodeURIComponent(name)}`
}

/* ---------- hojas de 9 o 12 huecos ---------- */
const pageNo = {}
// Sprite del Pokémon (PokeAPI) para la checklist: solo es una referencia visual
const spriteUrl = d => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${d}.png`
const spriteImg = d => d ? `<img class="spr" loading="lazy" decoding="async" alt="" src="${spriteUrl(d)}" onerror="this.remove()">` : ''
// Atajo para filtrar la checklist: todos / sin tick / con tick (se combina con el resto de filtros)
const tickBar = cur => !state.chk ? '' : `<div class="secbar">${[['', 'Todos'], ['no', 'Sin tick'], ['yes', 'Con tick']].map(([v, n]) => `<button class="chip ${cur === v ? 'on' : ''}" data-ckhave="${v}">${n}</button>`).join('')}</div>`
const chkButton = () => `<button id="chk" class="chip ${state.chk ? 'on' : ''}" aria-pressed="${!!state.chk}" aria-label="Ver como checklist" title="Checklist">☑</button>`
const sizeOf = key => state.sizes[key] ?? (key === 'dex' || key === 'mega' ? 0 : 9)
const sizeSelect = key => `<select data-size="${esc(key)}" aria-label="Vista">${[[0, 'Lista'], [9, 'Hoja 9'], [12, 'Hoja 12'], [20, 'Hoja 20']].map(([v, n]) => `<option value="${v}" ${sizeOf(key) === v ? 'selected' : ''}>${n}</option>`).join('')}</select>`
// En pantallas anchas (PC) se enseñan dos hojas a la vez, como un libro abierto
// La hoja 1 va sola (como la portada) y después de dos en dos: 2-3, 4-5…
const wide = () => matchMedia('(min-width: 900px)').matches
const pageStep = () => wide() ? 2 : 1
const pageStart = p => !wide() || p < 1 ? p : p - (p - 1) % 2
const pageSpan = (p, pages) => wide() && p >= 1 ? [p, p + 1].filter(q => q < pages) : [p]
const pageStarts = pages => Array.from({ length: pages }, (_, i) => i).filter(i => pageStart(i) === i)
function pageBar(key, total, size) {
  const pages = Math.max(1, Math.ceil(total / size)), p = pageStart(Math.min(pageNo[key] || 0, pages - 1))
  pageNo[key] = p
  return `<div class="pager" data-pager="${esc(key)}"><button data-pg="-1" ${p ? '' : 'disabled'} aria-label="Página anterior">‹</button>
    <select data-pgsel aria-label="Página">${pageStarts(pages).map(i => `<option value="${i}" ${i === p ? 'selected' : ''}>${pageSpan(i, pages).length > 1 ? `Hojas ${i + 1}-${i + 2}` : `Hoja ${i + 1}`} de ${pages}${pageLabel(key, i, size)}</option>`).join('')}</select>
    <button data-pg="1" ${p + (p ? pageStep() : 1) < pages ? '' : 'disabled'} aria-label="Página siguiente">›</button>${(key === 'dex' || key === 'mega') && key === view && !binder ? '<button data-goto aria-label="Ir a un Pokémon">Ir a…</button>' : ''}</div>`
}
const redraw = () => (view === 'dex' || view === 'mega') && !binder ? drawSlots() : view === 'search' ? drawSearch() : renderBinder()
document.addEventListener('change', e => {
  const el = e.target
  if (el.dataset.size !== undefined) { state.sizes[el.dataset.size] = +el.value; pageNo[el.dataset.size] = 0; save(); redraw() }
  else if (el.matches?.('[data-pgsel]')) { pageNo[el.closest('[data-pager]').dataset.pager] = +el.value; redraw(); scrollTo(0, 0) }
})
function turnPage(d) {
  const key = binder || view, bar = document.querySelector('[data-pager]')
  if (!bar) return
  const btn = bar.querySelector(`[data-pg="${d}"]`)
  if (btn && !btn.disabled) { pageNo[key] = Math.max(0, d > 0 ? pageNo[key] + (pageNo[key] ? pageStep() : 1) : pageNo[key] > 1 ? pageNo[key] - pageStep() : 0); redraw(); scrollTo(0, 0) }
}
document.addEventListener('keydown', e => {
  if (e.target.closest?.('input,select,textarea,dialog') || e.ctrlKey || e.metaKey || e.altKey) return
  if (e.key === 'ArrowRight') turnPage(1); else if (e.key === 'ArrowLeft') turnPage(-1)
})
matchMedia('(min-width: 900px)').addEventListener?.('change', () => { if (document.querySelector('.grid.page')) redraw() })
let touch = null
let press = null, swallow = 0
document.addEventListener('touchstart', e => {
  const t = e.target.closest('.tile[data-slot], .tile[data-open]')
  if (!t || e.touches.length !== 1 || reorder) return
  const x = e.touches[0].clientX, y = e.touches[0].clientY
  press = { x, y, t: setTimeout(() => {
    press = null; swallow = Date.now(); navigator.vibrate?.(35)
    if (t.dataset.slot) toggleSlotOwned(SLOTS[view].find(s => s.key === t.dataset.slot))
    else toggleCardOwned(BYID.get(t.dataset.open))
  }, 550) }
}, { passive: true })
const cancelPress = () => { if (press) { clearTimeout(press.t); press = null } }
document.addEventListener('touchmove', e => { if (press && Math.hypot(e.touches[0].clientX - press.x, e.touches[0].clientY - press.y) > 10) cancelPress() }, { passive: true })
document.addEventListener('touchend', cancelPress, { passive: true })
document.addEventListener('touchcancel', cancelPress, { passive: true })
document.addEventListener('contextmenu', e => { if (e.target.closest('.tile')) e.preventDefault() })
document.addEventListener('click', e => { if (Date.now() - swallow < 700 && e.target.closest('.tile')) { e.stopImmediatePropagation(); e.preventDefault() } }, true)
document.addEventListener('touchstart', e => { touch = e.touches.length === 1 && e.target.closest('#main') && !e.target.closest('select,input,textarea,.pager') && !reorder ? [e.touches[0].clientX, e.touches[0].clientY] : null }, { passive: true })
document.addEventListener('touchend', e => {
  if (!touch) return
  const dx = e.changedTouches[0].clientX - touch[0], dy = e.changedTouches[0].clientY - touch[1]
  touch = null
  if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2.5 && !$('#sheet').open && !$('#detail').open) turnPage(dx < 0 ? 1 : -1)
}, { passive: true })

/* ---------- vistas ---------- */
function render() {
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('sel', b.dataset.view === view))
  setProgress(0, 0)
  if (view === 'settings') return renderSettings()
  if (view === 'search') return renderSearch()
  if (view === 'stats') return renderStats()
  if (view === 'binders') return binder ? renderBinder() : renderBinders()
  renderDex()
}

const langSelect = () => `<select id="lang" aria-label="Idioma"><option value="">Cualquier idioma</option>${Object.entries(LANGS).map(([k, [n]]) => `<option value="${k}" ${state.lang === k ? 'selected' : ''}>${n}</option>`).join('')}</select>`

let panelOpen = false // recordamos si el desplegable estaba abierto al redibujar
function setProgress(a, b) {
  if (typeof updateFab === 'function') updateFab()
  $('#count').textContent = b ? `${a} / ${b}` : ''
  const p = $('#prog')
  p.hidden = !b
  p.firstElementChild.style.width = b ? Math.round(a / b * 100) + '%' : '0'
}
const fbtn = active => `<button class="fbtn ${active ? 'on' : ''}" data-fopen="f" aria-label="Filtros">${ICON.filter}<span>Filtros</span>${active ? `<b class="pill">${active}</b>` : ''}</button>`
const panel = (active, content) => `<div class="drawer ${panelOpen ? 'open' : ''}" data-drawer="f"><div class="dhead"><b>Filtros${active ? ` · ${active}` : ''}</b><button data-fclose>Listo</button></div>
  <div class="dbody fgrid">${content}</div><div class="dfoot"><button data-f-clear>Quitar filtros</button><button class="primary" data-fclose>Ver resultados</button></div></div>`
let fScroll = 0
const lockScroll = () => { for (const el of [document.body, $('#sheet')]) el.classList.toggle('noscroll', panelOpen || menuOpen) }
const bindPanel = root => {
  const body = root.querySelector('.dbody')
  if (body) { body.scrollTop = fScroll; body.onscroll = () => { fScroll = body.scrollTop } }
  lockScroll()
}
let menuOpen = false
document.addEventListener('click', e => {
  const open = e.target.closest('[data-fopen]'), close = e.target.closest('[data-fclose]') || (e.target.matches?.('.drawer.menu') && e.target)
  if (!open && !close) return
  const root = e.target.closest('#sheet') || document.querySelector('header')
  if (open) {
    const kindOf = open.dataset.fopen
    if (kindOf === 'f') { panelOpen = true; fScroll = 0 } else menuOpen = true
    root.querySelector(`[data-drawer="${kindOf}"]`)?.classList.add('open')
  } else { panelOpen = false; menuOpen = false; root.querySelectorAll('.drawer.open').forEach(d => d.classList.remove('open')) }
  lockScroll()
})
const ICON = {
  move: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4v16M7 4 3 8m4-4 4 4M17 20V4m0 16-4-4m4 4 4-4"/></svg>',
  plus: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  filter: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M7 12h10M10 18h4"/></svg>',
}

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

let spOpen = false, spQ = '', lastSets = []
const sheetOrBinderSets = () => lastSets
function setPicker(sel, entries) {
  const list = entries.filter(([k]) => !sel.regions.length || sel.regions.includes(regionOf(k))).sort((a, b) => b[1].date.localeCompare(a[1].date))
  return `<details class="setpick" ${spOpen ? 'open' : ''}><summary>Expansiones${setCount(sel) ? ` (${setCount(sel)})` : ''}</summary>
    <div class="checks">${REGIONS.map(([k, n]) => `<label><input type="checkbox" data-reg="${k}" ${sel.regions.includes(k) ? 'checked' : ''}> ${n}</label>`).join('')}</div>
    <input type="search" data-spq placeholder="Buscar expansión" value="${esc(spQ)}" style="width:100%;margin:8px 0">
    <div class="checks sets">${list.map(e => { const [k, name] = setLabel(e), hay = fold(name + ' ' + e[1].id + ' ' + (e[1].alt || '')); return `<label data-n="${esc(hay)}" ${spQ && !hay.includes(fold(spQ)) ? 'hidden' : ''}><input type="checkbox" data-set="${esc(k)}" ${sel.sets.includes(k) ? 'checked' : ''}> ${esc(name)}</label>` }).join('')}</div></details>`
}
function bindSetPicker(root, sel, entries, redraw) {
  const box = root.querySelector('.setpick')
  if (!box) return
  box.ontoggle = () => { spOpen = box.open }
  box.querySelectorAll('[data-reg]').forEach(el => el.onchange = () => {
    sel.regions = el.checked ? [...sel.regions, el.dataset.reg] : sel.regions.filter(r => r !== el.dataset.reg)
    if (sel.regions.length) sel.sets = sel.sets.filter(k => sel.regions.includes(regionOf(k)))
    redraw()
  })
  box.querySelectorAll('[data-set]').forEach(el => el.onchange = () => {
    sel.sets = el.checked ? [...sel.sets, el.dataset.set] : sel.sets.filter(k => k !== el.dataset.set)
    redraw()
  })
  box.querySelector('[data-spq]').oninput = e => {
    spQ = e.target.value
    box.querySelectorAll('.sets label').forEach(l => l.hidden = !!spQ && !l.dataset.n.includes(fold(spQ)))
  }
}
const LATIN = /[A-Za-z]{3,}/
const latinName = s => LATIN.test(s.name) || !s.alt ? '' : s.alt.split(' | ').filter(a => LATIN.test(a)).pop() || ''
const KIDS = new Set(Object.values(PARENT))
const setLabel = ([k, s]) => [k, `${s.name}${latinName(s) ? ' · ' + latinName(s) : ''}${KIDS.has(k) ? ' + subconjuntos' : ''} (${[s.date.slice(0, 4), k.startsWith('t:') ? 'chino trad.' : k.startsWith('c:') ? 'chino simpl.' : s.asia ? 'asiática' : ''].filter(Boolean).join(', ')})`]
function dexSets() {
  const keys = state.lang && new Set(CARDS.filter(c => c.langs.includes(state.lang)).map(c => c.sg))
  return Object.entries(DB.sets).filter(([k, s]) => s.serie !== 'tcgp' && !PARENT[k] && (!keys || keys.has(k)))
}
function setOptions(lang) {
  const keys = lang && new Set(CARDS.filter(c => c.langs.includes(lang)).map(c => c.sg))
  return Object.entries(DB.sets).filter(([k, s]) => s.serie !== 'tcgp' && !PARENT[k] && (!keys || keys.has(k)))
    .sort((a, b) => b[1].date.localeCompare(a[1].date)).map(setLabel)
}

const faButton = () => `<button id="fa" class="chip ${state.fa ? 'on' : ''}" aria-pressed="${state.fa}">${state.fa ? '✓ ' : ''}Full art</button>`

const mainSelect = (id, label, values, current) => `<select id="${id}" aria-label="${label}"><option value="">${label}</option>${values.map(([v, n]) => `<option value="${v}" ${current === v ? 'selected' : ''}>${n}</option>`).join('')}</select>`

function renderDex() {
  const nActive = [gen, have, state.lang, ptype, form, picked, setCount(mset) && 1, state.rar.length].filter(Boolean).length
  $('#filters').innerHTML = `<div class="row ctl">
    <input id="q" type="search" placeholder="Buscar Pokémon" value="${esc(query)}">${faButton()}${chkButton()}${sizeSelect(view)}${fbtn(nActive)}</div>
    ${view === 'dex' ? `<div class="secbar">${SECS.map(([v, n]) => `<button class="chip ${(state.sec || 0) === v ? 'on' : ''}" data-sec="${v}">${n}</button>`).join('')}</div>` : ''}
    ${tickBar(have)}
    ${panel(nActive, `
    ${viewsBox('dex')}
    <select id="gen" aria-label="Generación"><option value="0">Todas las gen.</option>${GENS.map((_, i) => `<option value="${i + 1}" ${gen === i + 1 ? 'selected' : ''}>Gen ${i + 1}</option>`).join('')}</select>
    <select id="have" aria-label="Estado"><option value="">${state.chk ? 'Con y sin tick' : 'Tengo y faltan'}</option><option value="yes" ${have === 'yes' ? 'selected' : ''}>${state.chk ? 'Con tick' : 'Tengo'}</option><option value="no" ${have === 'no' ? 'selected' : ''}>${state.chk ? 'Sin tick (me faltan)' : 'Me faltan'}</option></select>
    ${langSelect()}
    ${mainSelect('ptype', 'Todos los tipos', Object.entries(TYPES), ptype)}
    ${mainSelect('picked', 'Elegidas y sin elegir', [['yes', 'Con carta elegida'], ['no', 'Sin carta elegida']], picked)}
    ${setPicker(mset, dexSets())}
    ${rarityPicker()}`)}`
  bindPanel($('#filters'))
  viewsBind('dex', () => ({ gen, have, ptype, form, picked, mset, rar: state.rar, lang: state.lang, fa: state.fa }), v => {
    ;({ gen, have, ptype, picked, mset } = v); form = ''; state.rar = v.rar || []; state.lang = v.lang || ''; state.fa = !!v.fa
    pageNo[view] = 0; save(); renderDex()
  })
  $('#filters [data-f-clear]').onclick = () => { gen = 0; have = ''; ptype = ''; form = ''; picked = ''; mset = { regions: [], sets: [] }; state.rar = []; state.lang = ''; state.fa = false; spQ = ''; pageNo[view] = 0; save(); renderDex() }
  bindSetPicker($('#filters'), mset, dexSets(), () => { pageNo[view] = 0; renderDex() })
  bindRarity($('#filters'), () => { pageNo[view] = 0; renderDex() })
  const refilter = () => { pageNo[view] = 0; drawSlots() }
  $('#ptype').onchange = e => { ptype = e.target.value; refilter() }
  $('#picked').onchange = e => { picked = e.target.value; refilter() }
  if ($('#form')) $('#form').onchange = e => { form = e.target.value; refilter() }
  $('#q').oninput = e => { query = e.target.value; refilter() }
  $('#gen').onchange = e => { gen = +e.target.value; refilter() }
  $('#have').onchange = e => { have = e.target.value; refilter() }
  $('#lang').onchange = e => { state.lang = e.target.value; mset = { regions: [], sets: [] }; pageNo[view] = 0; save(); renderDex() }
  $('#fa').onclick = () => { state.fa = !state.fa; pageNo[view] = 0; save(); renderDex() }
  drawSlots()
}

// Condiciones del hueco (sin idioma: una copia en otro idioma sigue contando como mía)
const condOk = c => inSet(c) && inRarity(c) && (!state.fa || isFull(c))
const slotOwned = s => s.cards.some(c => state.owned[c.id] && condOk(c))
const slotOwnedAny = s => s.cards.some(c => state.owned[c.id])
function slotState(s) {
  for (const k of [chosenKey(s), s.key]) {
    const c = BYID.get(state.chosen[k])
    if (c && condOk(c)) return { card: c, picked: true }
  }
  const own = s.cards.filter(c => state.owned[c.id] && condOk(c)).sort(better)[0]
  if (own) return { card: own, picked: false, owned: true }
  const ok = s.cards.filter(c => passes(c) && inSet(c) && !noImg.has(c.id)).sort((a, b) => tier(b) - tier(a) || (!!a.set.asia - !!b.set.asia) || rarer(a, b))
  return { card: ok[0] || s.cards.find(c => passes(c) && inSet(c)) || s.cards.find(condOk), picked: false }
}
const slotCard = s => slotState(s).card
// Con el idioma en japonés o chino, enseñamos la misma carta en ese idioma si existe
// Con un idioma elegido, enseñamos la misma carta en ese idioma si existe (agrupadas por arte en grupos.js)
function variant(c) {
  const l = state.lang
  if (!c || !l || c.langs.includes(l) || c.vs.length < 2) return c
  return c.vs.find(x => x.langs.includes(l) && !noImg.has(x.id)) || c
}
function toggleSlotOwned(s) {
  const c = slotCard(s)
  if (!c) return
  if (qty(c.id)) { const was = qty(c.id); delete state.owned[c.id]; delete state.trade[c.id]; save(); redraw(); toast(`${c.name}: quitada de mis cartas.`, 'Deshacer', () => { state.owned[c.id] = was; save(); redraw() }) }
  else {
    state.owned[c.id] = 1
    if (!state.olang[c.id]) state.olang[c.id] = c.langs.includes(state.lang) ? state.lang : c.langs.length === 1 ? c.langs[0] : ''
    if (!slotState(s).picked) state.chosen[chosenKey(s)] = c.id
    save(); redraw(); toast(`${c.name}: marcada como obtenida.`, 'Deshacer', () => { delete state.owned[c.id]; save(); redraw() })
  }
}
function toggleCardOwned(c) {
  if (qty(c.id)) { const was = qty(c.id); delete state.owned[c.id]; delete state.trade[c.id]; save(); redraw(); toast(`${c.name}: quitada de mis cartas.`, 'Deshacer', () => { state.owned[c.id] = was; save(); redraw() }) }
  else { state.owned[c.id] = 1; if (!state.olang[c.id]) state.olang[c.id] = c.langs.includes(state.lang) ? state.lang : c.langs.length === 1 ? c.langs[0] : ''; save(); redraw(); toast(`${c.name}: marcada como obtenida.`, 'Deshacer', () => { delete state.owned[c.id]; save(); redraw() }) }
}

const dexGen = d => GENS.findIndex(([a, z]) => d >= a && d <= z) + 1
const slotGen = s => s.r ? REG_GEN[s.r] : s.mega ? (ZA_MEGAS.has(s.d) ? 9 : 6) : dexGen(s.d)
const TICKED = '<span class="tkd" title="Marcada en tu checklist">☑</span>'
const OWNED = '<span class="badge" title="La tengo">✓</span>'
// Orden del binder: Pokémon de las gens 1-6 en orden nacional y después un bloque por región (Alola, Galar, Hisui, Paldea).
// Cada bloque lleva los Pokémon nuevos de esa región + las formas regionales de esa región, todo en el orden de su Pokédex regional
// (Alola actualizada, Galar + Isla de la Armadura + Nevada de la Corona, Hisui, Paldea + Kitakami + Arándano).
// Los Pokémon antiguos que salen en una Pokédex regional se quedan en su sitio nacional. Una región nueva solo añade un bloque al final.
const REGDEX = {"1":[722,723,724,725,726,727,728,729,730,731,732,733,734,735,19,20,10,11,12,165,166,167,168,427,428,686,687,570,571,676,172,25,26,736,737,738,438,185,440,113,242,446,143,79,80,199,278,279,63,64,65,52,53,81,82,462,88,89,439,122,23,24,206,58,59,96,97,296,297,235,739,740,92,93,94,425,426,198,430,41,42,169,714,715,50,51,21,22,627,628,629,630,56,57,225,701,741,742,743,669,670,671,548,549,546,547,54,55,238,124,129,130,339,340,86,87,66,67,68,524,525,526,703,302,303,744,745,327,72,73,456,457,746,370,222,747,748,90,91,366,367,368,223,224,458,226,371,372,373,506,507,508,133,134,135,136,196,197,470,471,700,179,180,181,749,750,174,39,40,128,241,283,284,751,752,753,754,755,756,46,47,60,61,62,186,118,119,550,349,350,594,661,662,663,757,758,104,105,115,240,126,467,636,637,759,760,761,762,763,764,127,163,164,352,765,766,704,705,706,351,767,768,120,121,769,770,138,139,140,141,345,346,347,348,408,409,410,411,566,567,564,565,696,697,698,699,246,247,248,708,709,177,178,299,476,771,170,171,772,773,803,804,718,568,569,572,573,204,205,227,132,173,35,36,605,606,774,374,375,376,137,233,474,674,675,775,324,776,228,229,702,777,309,310,239,125,466,74,75,76,551,552,553,328,329,330,443,444,445,343,344,622,623,707,778,353,354,592,593,779,780,359,361,362,478,215,461,27,28,37,38,582,583,584,559,560,624,625,209,210,422,423,369,781,318,319,690,691,692,693,320,321,131,357,102,103,341,342,619,620,782,783,784,587,123,212,214,190,424,667,668,200,429,621,108,463,447,448,147,148,149,142,785,786,787,788,789,790,791,792,793,805,806,794,795,796,797,798,799,800,801,802,807],"2":[810,811,812,813,814,815,816,817,818,824,825,826,10,11,12,736,737,738,163,164,821,822,823,819,820,519,520,521,827,828,263,264,862,831,832,270,271,272,273,274,275,833,834,509,510,835,836,659,660,572,573,761,762,763,43,44,45,182,406,315,407,278,279,595,596,309,310,37,38,58,59,582,583,584,220,221,473,225,361,362,478,343,344,749,750,557,558,622,623,517,518,177,178,759,760,459,460,98,99,194,195,341,342,290,291,292,236,106,107,237,674,675,599,600,601,415,416,436,437,280,281,282,475,425,426,829,830,420,421,434,435,535,536,537,355,356,477,66,67,68,92,93,94,129,130,118,119,223,224,90,91,349,350,550,746,771,568,569,850,851,837,838,839,50,51,529,530,524,525,526,532,533,534,527,528,714,715,95,208,846,847,52,863,53,868,869,742,743,597,598,710,711,172,25,26,133,134,135,136,196,197,470,471,700,840,841,842,677,678,684,685,682,683,751,752,360,202,83,865,170,171,453,454,559,560,618,213,339,340,422,423,767,768,688,689,222,864,859,860,861,856,857,858,757,758,624,625,538,539,109,110,438,185,173,35,36,175,176,468,446,143,546,547,111,112,464,574,575,576,577,578,579,588,589,616,617,605,606,613,614,627,628,629,630,451,452,607,608,609,686,687,215,461,302,303,556,561,447,448,324,778,878,879,211,592,593,747,748,845,848,849,843,844,449,450,632,631,694,695,701,328,329,330,610,611,612,562,867,563,679,680,681,77,78,854,855,876,708,709,755,756,765,766,877,870,780,776,777,872,873,852,853,871,458,226,320,321,712,713,781,131,337,338,439,122,866,554,555,874,875,884,479,132,880,881,882,883,4,5,6,772,773,246,247,248,633,634,635,704,705,706,782,783,784,885,886,887,888,889,890,79,80,199,427,428,440,113,242,174,39,40,753,754,661,662,663,403,404,405,707,63,64,65,72,73,206,626,108,463,621,1,2,3,7,8,9,543,544,545,590,591,764,114,465,570,571,120,121,891,892,587,702,81,82,462,318,319,506,507,508,128,241,123,212,127,214,769,770,298,183,184,60,61,62,186,54,55,293,294,295,227,744,745,619,620,27,28,104,105,115,551,552,553,636,637,690,691,692,693,116,117,230,548,549,102,103,137,233,474,893,238,124,239,125,466,240,126,467,531,615,333,334,442,29,30,31,32,33,34,696,697,698,699,359,371,372,373,443,444,445,138,139,140,141,142,703,374,375,376,41,42,169,564,565,566,567,363,364,365,345,346,347,348,369,304,305,306,147,148,149,377,378,379,894,895,144,145,146,638,639,640,896,897,898],"3":[722,723,724,155,156,157,501,502,503,399,400,396,397,398,403,404,405,265,266,267,268,269,77,78,133,134,135,136,196,197,470,471,700,41,42,169,425,426,401,402,418,419,412,413,414,74,75,76,234,899,446,143,46,47,172,25,26,63,64,65,390,391,392,427,428,420,421,54,55,415,416,123,900,212,214,439,122,190,424,129,130,422,423,211,904,440,113,242,406,315,407,455,548,549,114,465,339,340,453,454,280,281,282,475,193,469,449,450,417,434,435,216,217,901,704,705,706,95,208,111,112,464,438,185,108,463,175,176,468,387,388,389,137,233,474,92,93,94,442,198,430,201,363,364,365,223,224,451,452,58,59,431,432,66,67,68,441,355,356,477,393,394,395,458,226,550,902,37,38,72,73,456,457,240,126,467,81,82,462,436,437,239,125,466,207,472,443,444,445,299,476,100,101,479,433,358,200,429,173,35,36,215,903,461,361,362,478,408,409,410,411,220,221,473,712,713,459,460,570,571,627,628,447,448,480,481,482,485,486,488,641,642,645,905,483,484,487,493,489,490,492,491],"4":[906,907,908,909,910,911,912,913,914,915,916,917,918,919,920,187,188,189,661,662,663,921,922,923,228,229,734,735,819,820,191,192,401,402,664,665,666,415,416,821,822,823,440,113,242,298,183,184,283,284,418,419,194,980,54,55,833,834,174,39,40,280,281,282,475,96,97,92,93,94,924,925,172,25,26,926,927,287,288,289,761,762,763,928,929,930,438,185,744,745,837,838,839,403,404,405,396,397,398,741,179,180,181,548,549,285,286,840,841,842,325,326,931,200,429,296,297,739,740,757,758,231,232,878,879,443,444,445,932,933,934,278,279,129,130,846,847,550,316,317,52,53,425,426,669,670,671,50,51,324,322,323,436,437,610,611,612,56,57,979,307,308,447,448,935,936,937,339,340,938,939,704,705,706,453,454,940,941,133,134,135,136,196,197,470,471,700,206,982,585,586,203,981,88,89,942,943,848,849,702,417,944,945,234,590,591,100,101,81,82,462,132,58,59,216,217,335,336,333,334,672,673,128,667,668,434,435,570,571,215,461,198,430,574,575,576,854,855,778,707,876,946,947,948,949,357,753,754,950,951,952,331,332,953,954,48,49,204,205,123,212,214,955,956,449,450,551,552,553,843,844,749,750,636,637,371,372,373,957,958,959,856,857,858,859,860,861,960,961,962,963,964,965,966,967,968,302,353,354,870,701,442,714,715,885,886,887,969,970,479,971,972,765,766,775,246,247,248,874,875,871,769,770,79,80,199,422,423,90,91,211,370,456,457,779,594,690,691,692,693,602,603,604,747,748,973,147,148,149,872,873,459,460,225,613,614,361,362,478,615,974,975,712,713,627,628,624,625,983,633,634,635,976,977,978,984,985,986,987,988,989,990,991,992,993,994,995,996,997,998,999,1000,1001,1002,1003,1004,1005,1006,1007,1008,167,168,193,469,195,261,262,313,314,341,342,540,541,542,742,743,23,24,69,70,71,161,162,1011,37,38,60,61,62,186,163,164,190,424,220,221,473,273,274,275,708,709,1012,1013,74,75,76,532,533,534,877,446,143,270,271,272,299,476,736,737,738,27,28,207,472,629,630,782,783,784,109,110,619,620,355,356,477,433,358,218,219,607,608,609,173,35,36,349,350,703,580,581,845,902,901,1014,1015,1016,1017,84,85,102,103,111,112,464,239,125,466,240,126,467,900,522,523,235,868,869,328,329,330,731,732,733,72,73,116,117,230,546,547,764,43,44,45,182,170,171,686,687,751,752,236,106,107,237,529,530,677,678,774,408,409,410,411,572,573,227,311,312,559,560,622,623,137,233,474,595,596,374,375,376,86,87,131,904,577,578,579,209,210,884,1018,1019,1,2,3,4,5,6,7,8,9,152,153,154,155,156,157,158,159,160,252,253,254,255,256,257,258,259,260,387,388,389,390,391,392,393,394,395,495,496,497,498,499,500,501,502,503,650,651,652,653,654,655,656,657,658,722,723,724,725,726,727,728,729,730,810,811,812,813,814,815,816,817,818,1020,1021,1023,1022,1024,1009,1010,1025]}
const SECS = [[0, 'Todo'], [5, 'Base'], [1, 'Alola'], [2, 'Galar'], [3, 'Hisui'], [4, 'Paldea']]
const blockOf = d => d <= 721 ? 0 : d <= 809 ? 1 : d <= 898 ? 2 : d <= 905 ? 3 : 4
let secCache = {}, secSrc = null
const secSlots = () => {
  if (view !== 'dex') return SLOTS[view]
  if (secSrc !== SLOTS.dex) { secCache = {}; secSrc = SLOTS.dex }
  const sec = state.sec || 0
  if (!secCache[sec]) {
    // Alola, Galar y Hisui siguen el orden de su Pokédex regional (así está montado el binder).
    // Paldea: los Pokémon nuevos van en orden de número nacional y cada forma regional se coloca justo después del
    // último Pokémon del bloque que la precede en la Pokédex de Paldea.
    const regional = r => {
      const pos = new Map(REGDEX[r].map((d, i) => [d, i]))
      const key = s => pos.get(s.d) ?? 9e3 + s.d
      return SLOTS.dex.filter(s => s.r === r || (!s.r && blockOf(s.d) === r)).sort((a, b) => key(a) - key(b) || a.r - b.r || a.d - b.d)
    }
    const block = r => r < 4 ? regional(r) : national(r)
    const national = r => {
      const pos = new Map(REGDEX[r].map((d, i) => [d, i]))
      const mons = SLOTS.dex.filter(s => !s.r && blockOf(s.d) === r).sort((a, b) => a.d - b.d)
      const forms = SLOTS.dex.filter(s => s.r === r).sort((a, b) => (pos.get(a.d) ?? 9e3 + a.d) - (pos.get(b.d) ?? 9e3 + b.d))
      const anchor = new Map()
      for (const f of forms) {
        const p = pos.get(f.d) ?? 9e3
        let best = null
        for (const m of mons) if (pos.has(m.d) && pos.get(m.d) < p && (!best || pos.get(m.d) > pos.get(best.d))) best = m
        const k = best ? best.key : ''
        anchor.set(k, [...(anchor.get(k) || []), f])
      }
      return [...(anchor.get('') || []), ...mons.flatMap(m => [m, ...(anchor.get(m.key) || [])])]
    }
    const base = SLOTS.dex.filter(s => !s.r && blockOf(s.d) === 0)
    secCache[sec] = sec === 5 ? base : sec ? block(sec) : [...base, ...[1, 2, 3, 4].flatMap(block)]
  }
  return secCache[sec]
}
function drawSlots() {
  const q = query.trim().toLowerCase()
  const all = secSlots().filter(s => (!state.fa && !state.rar.length && !setCount(mset)) || s.cards.some(c => inSet(c) && inRarity(c) && (!state.fa || isFull(c))))
  const list = all.filter(s => {
    if (gen && slotGen(s) !== gen) return false
    if (q && !(slotName(s).toLowerCase().includes(q) || String(s.d) === q)) return false
    if (ptype && !s.cards.some(c => c.type === ptype)) return false
    if (picked && slotState(s).picked !== (picked === 'yes')) return false
    return !have || (state.chk ? !!state.chkd?.[s.key] : slotOwned(s)) === (have === 'yes')
  })
  const isOn = state.chk ? s => !!state.chkd?.[s.key] : slotOwned
  setProgress(all.filter(isOn).length, all.length)
  lastSlots = list
  const size = sizeOf(view)
  const bar = size && list.length ? pageBar(view, list.length, size) : ''
  const slotTile = s => {
    const st = slotState(s), c = st.card, assigned = st.picked || st.owned
    if (state.chk) { const ok = !!state.chkd?.[s.key]; return `<button class="tile ck ${ok ? 'own' : 'miss'}" data-slot="${s.key}"><div class="pic">${spriteImg(s.d)}<b>${num(s.d)}</b><span>${esc(slotName(s))}</span><i>${ok ? '✓' : ''}</i></div></button>` }
    return `<button class="tile ${assigned ? 'set' : 'miss'}" data-slot="${s.key}"><div class="pic">${c ? img(variant(c, s), null, size > 0) : 'Sin cartas'}</div>${c && state.owned[c.id] ? OWNED : state.chkd?.[s.key] ? TICKED : ''}<small>${num(s.d)} ${esc(slotName(s))}</small></button>`
  }
  const sheets = size ? pageSpan(pageNo[view], Math.ceil(list.length / size)).map(q => list.slice(q * size, (q + 1) * size)) : [list]
  const grids = sheets.map(a => `<div class="grid ${size ? 'page p' + size : ''}">${a.map(slotTile).join('')}</div>`).join('')
  $('#main').innerHTML = list.length ? `${size && sheets.length > 1 ? `<div class="spread">${grids}</div>` : grids}${bar}` : '<p class="empty">No hay nada con esos filtros.</p>'
}

/* ---------- ficha con la lista de cartas ---------- */
let sheet = null // { title, cards, slot, shown }
function openSheet(data) {
  filters = noFilters(); if (data.slot) { filters.sets = [...mset.sets]; filters.regions = [...mset.regions] } panelOpen = false; menuOpen = false; lockScroll(); spOpen = false; spQ = ''
  sheet = { shown: 60, ...data }
  updateSheet()
  if (!$('#sheet').open) { $('#sheet').showModal(); history.pushState({ sheet: 1 }, '') }
  $('#sheet').scrollTop = 0
}

const noFilters = () => ({ serie: '', have: '', sets: [], regions: [], illu: '', dex: '', kind: '', max: '', type: '', year: '', mark: '', q: '' })
const MARKS = { fav: c => state.fav[c.id], wish: c => c.id in state.wish, trade: c => state.trade[c.id], dupes: c => qty(c.id) > 1 }
let filters = noFilters(), pickLists = {}
const kind = c => c.name.match(/(VMAX|VSTAR|V-UNION|GX|ex|EX)$/)?.[1] || (/[^A-Za-z]V$/.test(c.name) ? 'V' : 'normal')
const applyFilters = (list, ignorePrice) => list.filter(c => passes(c) &&
  (!filters.serie || c.set.serie === filters.serie) &&
  setHit(c, filters) &&
  (!filters.type || c.type === filters.type) &&
  (!filters.year || c.set.date.slice(0, 4) === filters.year) &&
  (!filters.mark || MARKS[filters.mark](c)) &&
  (!filters.q || fold(filters.q).split(/[\s/]+/).filter(Boolean).every(w => hayOf(c).includes(w))) &&
  (!filters.illu || c.illu === filters.illu) &&
  (!filters.dex || c.forms.some(f => f[0] === +filters.dex)) &&
  (!filters.kind || kind(c) === filters.kind) &&
  (!filters.have || (state.chk && view === 'binders' ? !!state.chkd?.[c.id] : !!state.owned[c.id]) === (filters.have === 'yes')) &&
  (ignorePrice || !filters.max || (cheapV(prices[c.id]) || Infinity) <= +filters.max) &&
  (!state.noImgHide || !noImg.has(c.id)))

// Las opciones salen de las propias cartas, así no hay filtros vacíos
function filterParts(all) {
  const select = (key, label, values) => `<select data-f="${key}" aria-label="${label}"><option value="">${label}</option>${values.map(([v, n]) => `<option value="${esc(v)}" ${filters[key] === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`
  const unique = f => [...new Set(all.map(f).filter(v => v && v !== 'None'))]
  const series = new Map()
  all.forEach(c => series.has(c.set.serie) || series.set(c.set.serie, c.set.date.slice(0, 4)))
  const pickBtn = (key, label, cur) => `<button class="pickbtn ${cur ? 'on' : ''}" data-pick="${key}">${esc(cur || label)}</button>`
  const dexSet = new Set(); for (const c of all) for (const f of c.forms) dexSet.add(f[0])
  pickLists = { illu: unique(c => c.illu).sort().map(n => [n, n]), dex: [...dexSet].filter(d => DB.dexNames[d]).sort((a, b) => a - b).map(d => [String(d), `${num(d)} ${DB.dexNames[d]}`]) }
  const sets = new Map(all.map(c => [c.sg, DB.sets[c.sg] || c.set]))
  lastSets = [...sets]
  const active = ['serie', 'have', 'illu', 'dex', 'kind', 'max', 'type', 'year', 'mark', 'q'].filter(k => filters[k]).length + (setCount(filters) ? 1 : 0) + [state.rar.length, state.lang, state.noImgHide, state.fa].filter(Boolean).length
  const parts = { search: `<input type="search" data-f-q placeholder="Buscar en estas cartas" value="${esc(filters.q)}" autocomplete="off">`, btn: fbtn(active) }
  const chips = (key, label, values) => `<div class="fsec"><h4>${label}</h4><div class="cwrap">${values.map(([v, n]) => `<button class="chip ${filters[key] === v ? 'on' : ''}" data-fc="${key}" data-v="${esc(v)}">${esc(n)}</button>`).join('')}</div></div>`
  const langs = `<div class="fsec"><h4>Idioma de la carta</h4><div class="cwrap">${[['', 'Cualquiera'], ...Object.entries(LANGS).map(([k, [n]]) => [k, n])].map(([k, n]) => `<button class="chip ${state.lang === k ? 'on' : ''}" data-fl="${k}">${n}</button>`).join('')}</div></div>`
  const inner = `
    ${langs}
    ${chips('have', 'Mi colección', [['yes', 'Las que tengo'], ['no', 'Me faltan']])}
    ${chips('mark', 'Mis marcas', [['fav', 'Favoritas'], ['wish', 'Wishlist'], ['trade', 'Para cambiar'], ['dupes', 'Repetidas']])}
    <div class="fsec">${rarityPicker()}</div>
    <div class="fsec">${setPicker(filters, [...sets])}</div>
    ${chips('kind', 'Versión', unique(kind).map(k => [k, k === 'normal' ? 'Normal' : k]))}
    ${chips('type', 'Tipo', unique(c => c.type).map(k => [k, TYPES[k] || k]))}
    ${chips('max', 'Precio', ['1', '2', '5', '10', '20', '50', '100'].map(n => [n, `≤ ${n} €`]))}
    <div class="fsec"><h4>Época, año e ilustrador</h4><div class="fgrid">
      ${select('serie', 'Época', [...series].map(([k, year]) => [k, `${k} (${year})`]))}
      ${select('year', 'Año', unique(c => c.set.date.slice(0, 4)).sort().reverse().map(y => [y, y]))}
      </div>
      <div class="fgrid">${pickBtn('dex', 'Pokémon', filters.dex ? `${num(filters.dex)} ${DB.dexNames[filters.dex]}` : '')}${pickBtn('illu', 'Ilustrador', filters.illu)}</div></div>
    <div class="fsec"><label class="btn"><input type="checkbox" data-f="img" ${state.noImgHide ? 'checked' : ''}> Ocultar las que no tienen imagen</label></div>`
  const KEYS = { have: v => v === 'yes' ? 'Las que tengo' : 'Me faltan', mark: v => ({ fav: 'Favoritas', wish: 'Wishlist', trade: 'Para cambiar', dupes: 'Repetidas' })[v], kind: v => v === 'normal' ? 'Normal' : v, type: v => TYPES[v] || v, max: v => `≤ ${v} €`, serie: v => v, year: v => v, illu: v => v, dex: v => DB.dexNames[v] || v, q: v => `«${v}»` }
  const act = []
  if (state.lang) act.push(['lang', LANGS[state.lang]?.[0] || state.lang])
  for (const k of Object.keys(KEYS)) if (filters[k]) act.push([k, KEYS[k](filters[k])])
  if (setCount(filters)) act.push(['sets', `Expansiones (${setCount(filters)})`])
  if (state.fa) act.push(['fa', 'Solo full art'])
  if (state.rar.length) act.push(['rar', `Rarezas (${state.rar.length})`])
  if (state.noImgHide) act.push(['img', 'Solo con imagen'])
  parts.act = act.length ? `<div class="actbar">${act.map(([k, n]) => `<button class="chip on" data-xclr="${k}">${esc(n)} ✕</button>`).join('')}</div>` : ''
  parts.drawer = panel(active, inner)
  parts.bar = `<div class="row ctl">${parts.search}${faButton()}${parts.btn}</div>${parts.act}${parts.drawer}`
  return parts
}
function bindFilters(root, redraw) {
  bindPanel(root)
  root.querySelectorAll('[data-pick]').forEach(el => el.onclick = () => { const k = el.dataset.pick; pickDialog(k === 'dex' ? 'Pokémon' : 'Ilustrador', pickLists[k] || [], filters[k], v => { filters[k] = v; redraw() }) })
  bindRarity(root, redraw)
  bindSetPicker(root, filters, lastSets, redraw)
  const q = root.querySelector('[data-f-q]')
  if (q) q.value = filters.q
  if (q) q.oninput = () => {
    filters.q = q.value
    const pos = q.selectionStart
    redraw()
    const again = document.querySelector('[data-f-q]')
    if (again) { again.focus(); again.setSelectionRange(pos, pos) }
  }
  root.querySelectorAll('[data-fc]').forEach(el => el.onclick = () => { const k = el.dataset.fc; filters[k] = filters[k] === el.dataset.v ? '' : el.dataset.v; redraw() })
  root.querySelectorAll('[data-fl]').forEach(el => el.onclick = () => { state.lang = el.dataset.fl; save(); redraw() })
  root.querySelectorAll('[data-xclr]').forEach(el => el.onclick = () => {
    const k = el.dataset.xclr
    if (k === 'lang') state.lang = ''
    else if (k === 'sets') { filters.sets = []; filters.regions = [] }
    else if (k === 'rar') state.rar = []
    else if (k === 'fa') state.fa = false
    else if (k === 'img') state.noImgHide = false
    else filters[k] = ''
    save(); redraw()
  })
  root.querySelectorAll('[data-f]').forEach(el => el.onchange = () => {
    const key = el.dataset.f
    if (key === 'lang') state.lang = el.value
    else if (key === 'img') state.noImgHide = el.checked
    else filters[key] = el.value
    save(); redraw()
  })
  const clear = root.querySelector('[data-f-clear]')
  if (clear) clear.onclick = () => { filters = noFilters(); spQ = ''; state.rar = []; state.lang = ''; state.noImgHide = false; state.fa = false; save(); redraw() }
  const fa = root.querySelector('#fa')
  if (fa) fa.onclick = () => { state.fa = !state.fa; save(); redraw() }
}

const sheetCards = () => {
  const list = collapse(applyFilters(sheet.cards))
  const price = c => cheapV(prices[c.id]) || Infinity
  const sorts = { rare: rarer, price: (a, b) => price(a) - price(b), priceDesc: (a, b) => (cheapV(prices[b.id]) || -1) - (cheapV(prices[a.id]) || -1), new: (a, b) => b.i - a.i, name: (a, b) => a.name.localeCompare(b.name), number: (a, b) => a.localId.localeCompare(b.localId, undefined, { numeric: true }) }
  return sorts[state.sort] ? [...list].sort(sorts[state.sort]) : list
}
const shortPrice = p => !p ? '…' : cheapV(p) ? eur(cheapV(p)) : '—'

function cardCell(c) {
  const mark = (state.chosen[chosenKey(sheet.slot || { key: '' })] === c.id ? '★ ' : '') 
  return `<button class="cell ${state.owned[c.id] ? 'own' : ''}" data-card="${esc(c.id)}"><div class="pic">${img(c)}</div>${state.owned[c.id] ? OWNED : ''}${famBadge(c) ? `<span class="lg">${famBadge(c)}</span>` : ''}<span class="price">${mark}<b>${shortPrice(prices[c.id])}</b></span></button>`
}

function drawSheet() {
  const list = sheetCards()
  $('#sheet').innerHTML = `<div class="row"><h2>${esc(sheet.title)}</h2><button data-act="close">Cerrar</button></div>
    ${filterParts(sheet.cards).bar}
    <div class="row" style="margin-top:8px">
      <select id="sort">${[['rare', 'Más rara primero'], ['date', 'Más antigua primero'], ['new', 'Más reciente primero'], ['price', 'Más barata primero'], ['priceDesc', 'Más cara primero'], ['name', 'Por nombre'], ['number', 'Por número']].map(([v, n]) => `<option value="${v}" ${state.sort === v ? 'selected' : ''}>${n}</option>`).join('')}</select>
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
  if (state.sort === 'price' || state.sort === 'priceDesc' || filters.max) {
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
  Promise.all(card.vs.map(getPrice)).then(() => { if (detail?.card === card && $('#detail').open && document.activeElement?.tagName !== 'TEXTAREA') drawDetail() })
}
function drawDetail() {
  const { card: c, slot: s, binder: b } = detail, p = prices[c.id], id = c.id, n = qty(id)
  const chosen = s && state.chosen[chosenKey(s)] === id
  const flag = (on, text) => (on ? '✓ ' : '') + text
  const copy = !n ? '' : `<div class="box mine"><div class="row"><span style="flex:1">Copias</span><button data-act="minus" aria-label="Una menos">−</button><b>${n}</b><button data-act="plus" aria-label="Una más">+</button></div>
      <div class="row" style="margin-top:8px"><select data-oc="cond" aria-label="Estado">${COND.map(([k, v]) => `<option value="${k}" ${(state.cond[id] || 'NM') === k ? 'selected' : ''}>${k} · ${v}</option>`).join('')}</select>
      <select data-oc="lang" aria-label="Idioma de mi copia"><option value="">Idioma sin indicar</option>${Object.entries(LANGS).map(([k, [name]]) => `<option value="${k}" ${state.olang[id] === k ? 'selected' : ''}>${name}</option>`).join('')}</select></div></div>`
  $('#detail').innerHTML = `<div class="row"><h2>${esc(c.name)}</h2><button data-act="close">Cerrar</button></div>
    ${variantStrip(c)}
    <div class="big pic">${img(c, b?.lang)}</div>
    <div class="mut">${esc(c.set.name)} · ${esc(c.localId)}${c.set.date ? ' · ' + c.set.date.slice(0, 4) : ''}${c.set.asia ? ' · asiática' : ''}<br>${esc([c.rarity, c.illu].filter(Boolean).join(' · '))}</div>
    <div class="box" id="cheapline">${cheapHtml(p)}</div>
    ${copy}
    <div class="actions" data-card="${esc(id)}">
      <button data-act="own" class="${n ? 'on' : ''}">${n ? '✓ La tengo' : 'La tengo'}</button>
      ${s ? `<button data-act="pick" class="${chosen ? 'on' : ''}">${chosen ? '★ En el binder' : 'Elegir'}</button>` : ''}
      <button data-act="add">+ Binder</button>
      <button data-act="fix">Esto está mal</button>
      <button data-act="fa" class="${isFull(c) ? 'on' : ''}">${isFull(c) ? '✓ Es full art' : 'No es full art'}</button>
      <button data-act="fav" class="${state.fav[id] ? 'on' : ''}">${flag(state.fav[id], 'Favorita')}</button>
      <button data-act="wish" class="${id in state.wish ? 'on' : ''}">${flag(id in state.wish, 'Wishlist')}</button>
      ${n ? `<button data-act="trade" class="${state.trade[id] ? 'on' : ''}">${flag(state.trade[id], 'Para cambiar')}</button>` : ''}
      <a class="btn" target="_blank" rel="noopener" href="${cmLink(c)}">Cardmarket<span class="price">${priceText(p)}</span></a>
      ${c.tcg ? `<a class="btn" target="_blank" rel="noopener" href="https://www.tcgplayer.com/product/${c.tcg}">TCGplayer<span class="price">${!p ? '…' : p.tl ? 'desde $' + p.tl.toFixed(2) : p.usd ? '$' + p.usd.toFixed(2) : 'Sin precio'}</span></a>` : ''}
      ${ctButton()}
      ${b ? '<button data-act="remove">Quitar de este binder</button>' : ''}
    </div>
    ${id in state.wish ? `<label class="box mine">Avisarme cuando baje de (€)<input data-wishmax type="number" min="0" step="0.5" inputmode="decimal" value="${state.wish[id] || ''}" placeholder="Sin aviso"></label>` : ''}
    <textarea data-note rows="3" placeholder="Notas de esta carta">${esc(state.notes[id] || '')}</textarea>`
  ctFill(c, b?.lang || state.lang)
}
const closeSheet = () => history.back()
addEventListener('popstate', () => {
  if ($('#detail').open) {
    $('#detail').close()
    if ($('#sheet').open) { const top = $('#sheet').scrollTop; drawSheet(); $('#sheet').scrollTop = top } else render()
  } else if ($('#sheet').open) { $('#sheet').close(); panelOpen = false; menuOpen = false; lockScroll(); render() }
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
    const best = applyFilters(sheet.cards).filter(c => cheapV(prices[c.id])).sort((a, b) => cheapV(prices[a.id]) - cheapV(prices[b.id]))[0]
    if (!best) { e.target.disabled = false; return void ($('#status').textContent = 'No se ha encontrado ningún precio.') }
    state.chosen[chosenKey(sheet.slot)] = best.id
    state.sort = 'price'
    save(); drawSheet(); $('#sheet').scrollTop = 0
  }
})

$('#detail').addEventListener('click', e => {
  const v = e.target.closest('[data-var]')
  if (v) { const c = BYID.get(v.dataset.var); if (!c) return; detail.card = c; drawDetail(); getPrice(c).then(() => { if (detail?.card === c) drawDetail() }); return }
  const el = e.target.closest('[data-act]')
  if (!el) return
  const act = el.dataset.act, c = detail.card, id = c.id, toggle = (map, v = 1) => map[id] === undefined ? map[id] = v : delete map[id]
  if (act === 'close') return closeSheet()
  if (act === 'add') return addToBinder(id, el)
  if (act === 'fix') return openFix(c)
  const first = () => { if (!state.olang[id]) state.olang[id] = c.langs.includes(state.lang) ? state.lang : c.langs.length === 1 ? c.langs[0] : '' }
  if (act === 'own') { if (qty(id)) { delete state.owned[id]; delete state.trade[id] } else { state.owned[id] = 1; first() } }
  if (act === 'plus') { state.owned[id] = qty(id) + 1 }
  if (act === 'minus') { if (qty(id) > 1) state.owned[id]--; else { delete state.owned[id]; delete state.trade[id] } }
  if (act === 'pick') { const k = chosenKey(detail.slot); state.chosen[k] === id ? delete state.chosen[k] : state.chosen[k] = id }
  if (act === 'fa') state.faFix[id] = isFull(c) ? 0 : 1
  if (act === 'fav') toggle(state.fav)
  if (act === 'wish') toggle(state.wish, 0)
  if (act === 'trade') toggle(state.trade)
  if (act === 'remove') { const i = detail.binder.cards.indexOf(id); if (i >= 0) detail.binder.cards[i] = null }
  save()
  if (act === 'remove') return closeSheet()
  drawDetail()
})
$('#detail').addEventListener('change', e => {
  const el = e.target, id = detail.card.id
  if (el.dataset.oc === 'cond') state.cond[id] = el.value
  else if (el.dataset.oc === 'lang') state.olang[id] = el.value
  else if (el.dataset.wishmax !== undefined) state.wish[id] = Math.max(0, +el.value || 0)
  else return
  save()
})
$('#detail').addEventListener('input', e => {
  if (e.target.dataset.note === undefined) return
  const id = detail.card.id, v = e.target.value
  v.trim() ? state.notes[id] = v : delete state.notes[id]
  save()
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
    if (!b.cards.includes(id)) { const hole = b.cards.indexOf(null); hole >= 0 ? b.cards[hole] = id : b.cards.push(id) }
    save()
    sel.replaceWith(Object.assign(document.createElement('span'), { textContent: '✓ Añadida', className: 'mut' }))
  }
  button.replaceWith(sel)
}

/* ---------- binders propios ---------- */
const BINDER_TYPES = { manual: 'A mano', pokemon: 'Por Pokémon', type: 'Por tipo', set: 'Por expansión', illu: 'Por ilustrador', fav: 'Automático', wish: 'Automático', dupes: 'Automático', trade: 'Automático' }
const BUILTIN = [{ id: 'fav', name: 'Favoritas', type: 'fav' }, { id: 'wish', name: 'Wishlist', type: 'wish' },
  { id: 'dupes', name: 'Repetidas', type: 'dupes' }, { id: 'trade', name: 'Para cambiar', type: 'trade' }].map(b => ({ ...b, builtin: true }))
const findBinder = id => state.binders.find(x => x.id === id) || BUILTIN.find(x => x.id === id)
function options(type, lang) {
  if (type === 'pokemon') return Object.entries(DB.dexNames).map(([d, n]) => [d, `${num(d)} ${n}`])
  if (type === 'type') return Object.entries(TYPES)
  if (type === 'set') return setOptions(lang)
  if (type === 'illu') return [...new Set(CARDS.map(c => c.illu).filter(Boolean))].sort().map(n => [n, n])
  return []
}
const byIds = ids => ids.map(id => BYID.get(id)).filter(Boolean).sort((a, b) => a.i - b.i)
function binderCards(b) {
  if (b.type === 'manual') return b.cards.map(id => BYID.get(id)).filter(Boolean)
  if (b.type === 'fav') return byIds(Object.keys(state.fav))
  if (b.type === 'wish') return byIds(Object.keys(state.wish))
  if (b.type === 'trade') return byIds(Object.keys(state.trade))
  if (b.type === 'dupes') return byIds(Object.keys(state.owned).filter(id => qty(id) > 1))
  const test = {
    pokemon: c => c.forms.some(f => f[0] === +b.value),
    type: c => c.type === b.value,
    set: c => c.sg === setGroup(b.value),
    illu: c => c.illu === b.value,
  }[b.type]
  const list = CARDS.filter(c => test(c) && (!b.lang || c.langs.includes(b.lang)))
  // Con «cualquier idioma», el mismo arte en varios idiomas cuenta como una sola carta
  return b.type === 'set' || b.lang ? list : collapse(list)
}

function renderBinders() {
  $('#filters').innerHTML = ''
  const item = b => {
    const cards = binderCards(b), own = cards.filter(c => state.owned[c.id]), pct = cards.length ? Math.round(own.length / cards.length * 100) : 0
    const pv = [...own.sort(better), ...cards.filter(c => !state.owned[c.id]).sort((a, b) => tier(b) - tier(a) || (!!a.set.asia - !!b.set.asia) || rarer(a, b))].slice(0, 3)
    return `<button class="bcard" data-binder="${b.id}" ${b.builtin ? 'data-builtin' : ''}>
      <span class="stack">${pv.length ? pv.map(c => `<span class="pv ${state.owned[c.id] ? 'on' : ''}">${img(c)}</span>`).join('') : '<span class="pv none"></span>'}</span>
      <span class="binfo"><b>${esc(b.name)}</b>
        <span class="tags"><span class="tag">${BINDER_TYPES[b.type]}</span>${b.lang ? `<span class="tag">${LANGS[b.lang][0]}</span>` : ''}</span>
        <span class="track"><i style="width:${pct}%"></i></span>
        <small>${own.length} / ${cards.length} · ${pct} %</small></span></button>`
  }
  $('#main').innerHTML = `<form class="box row" id="new">
      <input name="name" placeholder="Nombre del binder" required>
      <select name="type">${['manual', 'pokemon', 'type', 'set', 'illu'].map(k => `<option value="${k}">${BINDER_TYPES[k]}</option>`).join('')}</select>
      <select name="lang" aria-label="Idioma del binder" hidden><option value="">Cualquier idioma</option>${Object.entries(LANGS).map(([k, [n]]) => `<option value="${k}">${n}</option>`).join('')}</select>
      <select name="value" hidden></select><button type="button" id="pickval" class="pickbtn" hidden></button>
      <select name="size" aria-label="Vista"><option value="9">Hoja 9</option><option value="12">Hoja 12</option><option value="20">Hoja 20 (5×4)</option><option value="0">Lista</option></select>
      <button class="primary">Crear</button></form>
    ${BUILTIN.map(item).join('')}
    ${state.binders.map(item).join('')}`
  const form = $('#new')
  form.elements.type.onchange = form.elements.lang.onchange = () => {
    const type = form.elements.type.value, sel = form.elements.value
    form.elements.lang.hidden = type === 'manual'
    const opts = options(type, form.elements.lang.value)
    sel.hidden = true
    sel.innerHTML = opts.map(([v, n]) => `<option value="${esc(v)}">${esc(n)}</option>`).join('')
    const pb = form.querySelector('#pickval')
    pb.hidden = !opts.length
    pb.textContent = opts.length ? `Elegir: ${BINDER_TYPES[type].replace('Por ', '')}…` : ''
    pb.onclick = () => pickDialog(BINDER_TYPES[type].replace('Por ', ''), opts, sel.value, v => { sel.value = v; pb.textContent = opts.find(o => o[0] === v)?.[1] || v })
  }
  form.onsubmit = e => {
    e.preventDefault()
    const f = form.elements, id = Date.now().toString(36)
    state.binders.push({ id, name: f.name.value, type: f.type.value, value: f.value.value, lang: f.type.value === 'manual' ? '' : f.lang.value, cards: [] })
    state.sizes[id] = +f.size.value
    save(); renderBinders()
  }
}

let reorder = false, selPos = null
function moveCard(i) {
  const a = findBinder(binder).cards
  if (selPos === null) { if (a[i]) selPos = i }
  else if (selPos === i) selPos = null
  else {
    while (a.length <= i) a.push(null)
    ;[a[selPos], a[i]] = [a[i], a[selPos]]
    selPos = null; save()
  }
  renderBinder()
}
function renderBinder() {
  const b = findBinder(binder)
  if (!b) { binder = null; return render() }
  const manual = b.type === 'manual', size = sizeOf(b.id)
  const all = binderCards(b), cards = applyFilters(all)
  const canSort = manual && cards.length === all.length && size > 0
  if (!canSort) { reorder = false; selPos = null }
  const fp = filterParts(all)
  const tools = [canSort ? `<button data-b="reorder">${ICON.move} ${reorder ? 'Terminar de ordenar' : 'Ordenar cartas'}</button><button data-b="page">${ICON.plus} Añadir una hoja</button>` : '',
    manual ? '<input id="find" type="search" placeholder="Buscar carta para añadir (nombre)">' : '',
    b.id === 'wish' || b.id === 'trade' ? '<button data-b="share">Compartir lista</button>' : '',
    size ? '<button data-b="img">Compartir esta hoja como imagen</button>' : '',
    '<button data-b="offline">Guardar imágenes para usar sin conexión</button>',
    b.builtin ? '' : '<button data-b="delete" class="danger">Borrar binder</button>'].join('')
  $('#filters').innerHTML = `<div class="row ctl"><button class="icon" data-b="back" aria-label="Volver">‹</button><b class="bname">${esc(b.name)}</b>${chkButton()}${sizeSelect(b.id)}${fp.btn}${tools ? `<button class="icon" data-fopen="m" aria-label="Más opciones">⋯</button>` : ''}</div>${tickBar(filters.have)}
    ${reorder ? '<div class="notice">Toca una carta y luego su destino. Con ‹ › puedes cambiar de hoja. <button data-b="reorder">Listo</button></div>' : ''}
    ${fp.act}
    ${fp.drawer.replace('<div class="dbody fgrid">', '<div class="dbody fgrid">' + viewsBox('binder') + fp.search)}
    <div class="drawer menu ${menuOpen ? 'open' : ''}" data-drawer="m"><div class="dhead"><b>${esc(b.name)}</b><button data-fclose>Cerrar</button></div><div class="dbody col">${tools}</div></div>`
  bindFilters($('#filters'), () => { limit = 120; pageNo[b.id] = 0; renderBinder() })
  viewsBind('binder', () => ({ filters, rar: state.rar, lang: state.lang, fa: state.fa, noImg: state.noImgHide }), v => {
    filters = { ...noFilters(), ...v.filters }; state.rar = v.rar || []; state.lang = v.lang || ''; state.fa = !!v.fa; state.noImgHide = !!v.noImg
    pageNo[b.id] = 0; save(); renderBinder()
  })
  setProgress(cards.filter(c => state.chk ? state.chkd?.[c.id] : state.owned[c.id]).length, cards.length)
  const colored = c => manual || b.builtin || state.owned[c.id]
  const tile = (c, i) => {
    if (!c) return `<button class="tile hole" ${reorder ? `data-pos="${i}"` : 'disabled'} aria-label="Hueco vacío"></button>`
    const act = reorder ? `data-pos="${i}"` : `data-open="${esc(c.id)}"`
    if (state.chk) { const d = c.forms[0]?.[0], ok = !!state.chkd?.[c.id]; return `<button class="tile ck ${ok ? 'own' : 'miss'} ${selPos === i ? 'sel' : ''}" ${act}><div class="pic">${spriteImg(d)}<b>${d ? num(d) : esc(c.localId)}</b><span>${esc(c.name)}</span><i>${ok ? '✓' : ''}</i></div></button>` }
    return `<button class="tile ${colored(c) ? 'set' : 'miss'} ${selPos === i ? 'sel' : ''}" ${act}><div class="pic">${img(c, b.lang, size > 0)}</div>${state.owned[c.id] ? OWNED : state.chkd?.[c.id] ? TICKED : ''}<small>${esc(c.name)}${b.id === 'dupes' ? ' ×' + qty(c.id) : ''}</small></button>`
  }
  let items = canSort ? b.cards.map(id => BYID.get(id) || null) : cards
  if (size) while (items.length % size || !items.length) items = [...items, null]
  const empty = `<p class="empty">${all.length ? 'No hay cartas con esos filtros.' : b.builtin ? 'Todavía no hay nada aquí. Márcalo desde el detalle de una carta.' : 'Binder vacío. Busca una carta arriba o usa «+ Binder» desde la Pokédex.'}</p>`
  if (size) {
    const bar = pageBar(b.id, items.length, size), p = pageNo[b.id]
    const sheets = pageSpan(p, items.length / size)
      .map(q => `<div class="grid page p${size}">${items.slice(q * size, (q + 1) * size).map((c, j) => tile(c, q * size + j)).join('')}</div>`)
    $('#main').innerHTML = `${sheets.length > 1 ? `<div class="spread">${sheets.join('')}</div>` : sheets[0]}${bar}${all.length && cards.length ? '' : empty}`
  } else {
    $('#main').innerHTML = cards.length ? `<div class="grid">${cards.slice(0, limit).map(tile).join('')}</div>
      ${cards.length > limit ? '<button class="more" data-b="more">Ver más</button>' : ''}` : empty
  }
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
    <div class="box"><b>Sin conexión y salud</b><p class="mut">Guarda en el móvil las imágenes de tus cartas elegidas, o revisa qué cartas están mal o sin imagen.</p>
      <div class="row"><button data-s="offline">Guardar mis elegidas</button><button data-s="health">Salud del catálogo</button></div></div>
    <div class="box"><b>Full art</b><p><label><input id="exfull" type="checkbox" ${state.exFull ? 'checked' : ''}> Contar también las «ex» y «EX»</label></p><p class="mut">Los «Stamp» y los Shiny normales («baby shiny») no cuentan como full art.</p></div>
    <div class="box"><b>Cartas que no tengo</b><p><label><input id="gray" type="checkbox" ${state.gray ? 'checked' : ''}> Verlas en gris (por defecto salen a color y las tuyas llevan ✓)</label></p></div>
    ${extrasSettings()}
    ${cloudSettings()}
    ${syncSettings()}
    ${ctSettings()}
    <div class="box"><b>Copia de seguridad</b><p class="mut">Incluye cartas, elecciones, binders y ajustes. Los datos viven solo en este dispositivo: exporta para pasarlos a otro.</p>
      <div class="row"><button data-s="export">Exportar</button><label class="btn">Importar<input id="import" type="file" accept=".json,application/json" hidden></label></div></div>
    <div class="box"><b>Versión ${VERSION}</b><p class="mut">Catálogo del ${esc(DB.built)} · ${CARDS.length.toLocaleString('es-ES')} cartas · Datos de TCGdex, PokemonTCG, PTCG-database y PTCG-CHS-Datasets</p>
      <div class="row"><button data-s="news">Ver novedades</button><button data-s="update">Buscar actualización</button></div></div>`
  cloudBind()
  syncBind()
  ctBind()
  extrasBind()
  $('#exfull').onchange = e => { state.exFull = e.target.checked; save() }
  $('#gray').onchange = e => { state.gray = e.target.checked; save(); applyTheme() }
  $('#import').onchange = async e => {
    try {
      const data = JSON.parse(await e.target.files[0].text())
      if (data.app !== 'mipokedex' || !data.state?.owned || !Array.isArray(data.state.binders)) throw 0
      if (!confirm('Esto sustituye lo que tienes ahora. ¿Seguir?')) return
      state = { ...emptyState(), ...data.state }; save(); applyTheme(); alert('Copia importada.')
    } catch { alert('Ese archivo no es una copia válida.') }
  }
}
async function total(button) {
  const cards = [...SLOTS.dex, ...SLOTS.mega].filter(s => !slotOwned(s)).map(s => BYID.get(state.chosen[s.key])).filter(Boolean)
  button.disabled = true
  $('#total').textContent = 'Calculando…'
  await getPrices(cards)
  const known = cards.filter(c => cheapV(prices[c.id]))
  if ($('#total')) { $('#total').textContent = `${eur(known.reduce((t, c) => t + cheapV(prices[c.id]), 0))} · ${known.length} cartas` +
    (cards.length > known.length ? ` (${cards.length - known.length} sin precio)` : ''); showCheap(cards) }
  button.disabled = false
}

function download(name, type, text) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
function exportBackup() {
  state.lastExport = Date.now(); save()
  download(`mipokedex-${new Date().toISOString().slice(0, 10)}.json`, 'application/json', JSON.stringify({ app: 'mipokedex', version: VERSION, state }))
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
  if (action) t.querySelector('button').onclick = () => { action(); if (label !== 'Actualizar') t.hidden = true }
  if (!action || label !== 'Actualizar') setTimeout(() => (t.hidden = true), action ? 20000 : 3000)
}

// Cabecera que se esconde al bajar y vuelve al subir un poco
let lastY = 0
addEventListener('scroll', () => {
  const header = document.querySelector('header'), y = Math.max(0, scrollY)
  if (panelOpen || menuOpen) return
  if (y < 60) header.classList.remove('hide')
  else if (Math.abs(y - lastY) < 8) return
  else header.classList.toggle('hide', !document.body.classList.contains('paged') && y > lastY && document.activeElement?.type !== 'search')
  lastY = y
}, { passive: true })

$('#nav').onclick = e => {
  const b = e.target.closest('button')
  if (!b || !DB) return
  if (b.dataset.view === 'search' && view !== 'search') filters = noFilters()
  view = b.dataset.view; binder = null; reorder = false; selPos = null; query = ''; limit = 120; panelOpen = false; menuOpen = false
  document.querySelector('header').classList.remove('hide')
  render(); scrollTo(0, 0)
}
document.querySelector('header').addEventListener('click', e => {
  const act = e.target.closest('[data-b]')?.dataset.b
  if (act) { menuOpen = false; lockScroll() }
  if (act === 'back') { binder = null; reorder = false; selPos = null; render() }
  if (act === 'delete' && confirm('¿Borrar este binder?')) { state.binders = state.binders.filter(b => b.id !== binder); binder = null; save(); render() }
  if (act === 'reorder') { reorder = !reorder; selPos = null; renderBinder() }
  if (act === 'share') shareList(binder)
  if (act === 'page') {
    const b = findBinder(binder), size = sizeOf(b.id)
    while (b.cards.length % size) b.cards.push(null)
    for (let i = 0; i < size; i++) b.cards.push(null)
    save(); pageNo[b.id] = Math.ceil(b.cards.length / size) - 1; renderBinder(); scrollTo(0, 0)
  }
})
$('#main').addEventListener('click', e => {
  const slot = e.target.closest('[data-slot]'), open = e.target.closest('[data-open]'), b = e.target.closest('[data-binder]')
  if (state.chk && (slot || open) && !reorder) return checkTap(slot || open)
  if (quick && (slot || open) && !reorder) return quickTap(slot, open)
  const s = e.target.closest('[data-s]'), more = e.target.closest('[data-b=more]')
  if (slot) {
    const found = SLOTS[view].find(x => x.key === slot.dataset.slot)
    openSheet({ title: `${num(found.d)} ${slotName(found)}`, cards: found.cards, slot: found })
  }
  if (open) {
    const current = findBinder(binder)
    openDetail(BYID.get(open.dataset.open), null, current?.type === 'manual' ? current : null)
  }
  const pos = e.target.closest('[data-pos]'), pg = e.target.closest('[data-pg]'), cell = e.target.closest('[data-card]')
  if (pos) moveCard(+pos.dataset.pos)
  if (pg) turnPage(+pg.dataset.pg)
  if (cell) openDetail(BYID.get(cell.dataset.card), null, null)
  if (b) { binder = b.dataset.binder; limit = 120; filters = noFilters(); reorder = false; selPos = null; render(); scrollTo(0, 0) }
  if (more) { limit += 120; renderBinder() }
  if (s?.dataset.s === 'total') total(s)
  if (s?.dataset.s === 'news') showNews()
  if (s?.dataset.s === 'update') navigator.serviceWorker?.getRegistration().then(r => r?.update()).then(() => toast('Comprobado. Si hay versión nueva, verás el aviso.'))
  if (s?.dataset.s === 'export') exportBackup()
})

if ('serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller
  let reloading = false
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !reloading) { reloading = true; location.reload() } })
  navigator.serviceWorker.register('sw.js').then(reg => {
    // Si hay imágenes cargando, el navegador tarda en activar la versión nueva: las paramos y, si aun así no salta, se reinstala a la fuerza
    const hard = () => {
      if (reloading) return
      reloading = true
      const wipe = () => caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('mpdx-')).map(k => caches.delete(k))))
      reg.unregister().catch(() => {}).then(wipe).catch(() => {}).then(() => location.reload())
    }
    const offer = w => toast('Hay una actualización de la app.', 'Actualizar', () => {
      w.postMessage('skip')
      document.querySelectorAll('img').forEach(i => i.removeAttribute('src'))
      setTimeout(hard, 2500)
    })
    if (reg.waiting && had) offer(reg.waiting)
    reg.addEventListener('updatefound', () => {
      const w = reg.installing
      w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w) })
    })
  }).catch(() => {})
}
init().catch(err => { console.error(err); $('#main').innerHTML = '<p class="empty">No se ha podido cargar el catálogo. Recarga la página.</p>' })

/* ---------- hojas que caben enteras en pantalla ---------- */
function fitPages() {
  const nav = document.querySelector('nav')
  document.body.classList.toggle('paged', !!document.querySelector('.grid.page'))
  document.documentElement.style.setProperty('--nav', nav.offsetHeight + 'px')
}
new MutationObserver(fitPages).observe($('#main'), { childList: true })
addEventListener('resize', fitPages)
