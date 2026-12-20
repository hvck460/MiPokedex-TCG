'use strict'
/* Precios de CardTrader. El token se guarda aparte: no entra en la copia de seguridad. */
const CT_API = 'https://api.cardtrader.com/api/v2'
let ctCfg = load('mpdx-ct', { token: '', worker: '', useWorker: false })
const ctSave = () => store('mpdx-ct', ctCfg)
const ctFail = code => Object.assign(new Error(code), { code })
const CT_ERRORS = { blocked: 'Conexión bloqueada: mira Ajustes', token: 'Token no válido', busy: 'CardTrader ocupado, prueba en un minuto', offline: 'Sin conexión', error: 'CardTrader no responde' }

async function ctRequest(base, path) {
  let r
  try {
    r = await fetch(base + path, { headers: { Authorization: `Bearer ${ctCfg.token}` }, signal: AbortSignal.timeout(60000) })
  } catch (e) {
    throw ctFail(!navigator.onLine ? 'offline' : e.name === 'TimeoutError' ? 'busy' : 'blocked')
  }
  if (r.status === 401 || r.status === 403) throw ctFail('token')
  if (r.status === 429 || r.status === 503) throw ctFail('busy')
  if (!r.ok) throw ctFail('error')
  return r.json()
}
async function ctGet(path) {
  if (ctCfg.useWorker && ctCfg.worker) return ctRequest(ctCfg.worker, path)
  try { return await ctRequest(CT_API, path) } catch (e) {
    if (e.code !== 'blocked' || !ctCfg.worker) throw e
    const data = await ctRequest(ctCfg.worker, path)
    ctCfg.useWorker = true; ctSave()
    return data
  }
}
const ctList = data => Array.isArray(data) ? data : data.array || []

const flat = s => String(s || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '')
const number = s => String(s || '').split('/')[0].trim().toUpperCase().replace(/^([A-Z]*)0+(?=\d)/, '$1')

async function ctExpansions() {
  const hit = load('mpdx-ct-exp', null)
  if (hit && Date.now() - hit.at < 7 * DAY) return hit.list
  const game = ctList(await ctGet('/games')).find(g => /pok/i.test(g.name))
  if (!game) throw ctFail('error')
  const exps = ctList(await ctGet('/expansions')).filter(e => e.game_id === game.id).map(({ id, code, name }) => ({ id, code, name }))
  store('mpdx-ct-exp', { at: Date.now(), list: exps })
  return exps
}
// Expansiones de CardTrader que pueden ser la de la carta: por código o por nombre en inglés
function ctCandidates(exps, c) {
  const id = flat(c.set.id), codes = new Set([id])
  if (c.sk.startsWith('c:')) codes.add(id.replace(/c$/, ''))
  const name = flat(c.set.en)
  return exps.filter(e => {
    const [, prefix, rest] = String(e.name).match(/^([\w.]+):\s*(.*)$/) || []
    return codes.has(flat(e.code)) || codes.has(flat(prefix)) || (name && [flat(e.name), flat(rest)].includes(name))
  }).slice(0, 4)
}
const blueprints = new Map()
async function ctBlueprints(exp) {
  if (!blueprints.has(exp)) blueprints.set(exp, ctList(await ctGet(`/blueprints/export?expansion_id=${exp}`)))
  return blueprints.get(exp)
}
async function ctFind(c) {
  const species = c.forms.length ? flat(DB.dexNames[c.forms[0][0]]) : ''
  for (const e of ctCandidates(await ctExpansions(), c)) {
    const all = await ctBlueprints(e.id)
    const byId = all.filter(b => (b.card_market_ids || []).some(i => c.cm.includes(i)) || (c.tcg && String(b.tcg_player_id) === String(c.tcg)))
    if (byId.length) return byId.map(b => b.id)
    // Sin identificadores comunes (cartas en chino): número de carta y nombre del Pokémon
    const sameName = name => !species || flat(name).includes(species)
    let ids = all.filter(b => number(b.fixed_properties?.collector_number) === number(c.localId) && sameName(b.name)).map(b => b.id)
    if (!ids.length && all.length && !all.some(b => b.fixed_properties?.collector_number)) {
      const market = await ctGet(`/marketplace/products?expansion_id=${e.id}`)
      ids = Object.entries(market).filter(([, p]) => number(p[0]?.properties_hash?.collector_number) === number(c.localId) && sameName(p[0].name_en)).map(([id]) => Number(id))
    }
    if (ids.length) return ids
  }
  return []
}

const CT_LANG = { ja: 'jp', ko: 'kr' }
const offerLang = p => String(Object.entries(p.properties_hash || {}).find(([k]) => k.endsWith('_language'))?.[1] || '').toLowerCase()
const ctCache = new Map()
async function ctPrice(c, lang) {
  const key = c.id + '|' + lang, hit = ctCache.get(key)
  if (hit && Date.now() - hit.at < 36e5) return hit
  const ids = await ctFind(c)
  let best = null
  for (const id of ids.slice(0, 4)) {
    const offers = (await ctGet(`/marketplace/products?blueprint_id=${id}`))[id] || []
    for (const p of offers) {
      const h = p.properties_hash || {}
      if (p.graded || p.bundle_size > 1 || h.altered || h.signed || !p.price) continue
      if (lang && offerLang(p) !== (CT_LANG[lang] || lang).toLowerCase()) continue
      if (!best || p.price.cents < best.cents) best = { cents: p.price.cents, currency: p.price.currency, lang: offerLang(p), condition: h.condition || '', id }
    }
  }
  const value = { best, id: best?.id || ids[0] || 0, at: Date.now() }
  ctCache.set(key, value)
  return value
}

// Botón del detalle: se pinta vacío y se rellena cuando llega el precio
const ctButton = () => ctCfg.token ? '<a class="btn" id="ct" target="_blank" rel="noopener">CardTrader<span class="price">…</span></a>' : ''
async function ctFill(c, lang) {
  const el = document.getElementById('ct')
  if (!el) return
  const text = el.querySelector('.price')
  // Las cartas en chino tienen un solo idioma; en el resto, el del filtro o el más barato
  const want = c.langs.length === 1 && /^[tc]:/.test(c.sk) ? c.langs[0] : c.langs.includes(lang) ? lang : ''
  try {
    const { best, id } = await ctPrice(c, want)
    if (id) el.href = `https://www.cardtrader.com/cards/${id}`
    if (!best) text.textContent = id ? 'Sin ofertas' : 'No encontrada'
    else {
      const money = (best.cents / 100).toLocaleString('es-ES', { style: 'currency', currency: best.currency || 'EUR' })
      const cents = best.cents / 100, inEur = best.currency === 'USD' ? cents * FX.r : best.currency === 'EUR' ? cents : 0
      if (inEur) { const pr = prices[c.id] || (prices[c.id] = { at: Date.now() }); pr.ct = inEur; const line = document.getElementById('cheapline'); if (line) line.innerHTML = cheapHtml(pr) }
      text.textContent = `desde ${money}`
      text.insertAdjacentHTML('beforeend', `<span class="mut"> ${esc([best.lang.toUpperCase(), best.condition].filter(Boolean).join(' · '))}</span>`)
    }
  } catch (e) { text.textContent = CT_ERRORS[e.code] || CT_ERRORS.error }
}

/* ---------- ajustes ---------- */
const ctSettings = () => `<div class="box"><b>CardTrader</b>
  <p class="mut">El token se guarda solo en este dispositivo y no entra en la copia de seguridad.</p>
  <input id="ct-token" type="password" autocomplete="off" placeholder="Token de la API" value="${esc(ctCfg.token)}">
  <input id="ct-worker" type="url" autocomplete="off" placeholder="URL del Worker (vacío si no hace falta)" value="${esc(ctCfg.worker)}">
  <div class="row"><button id="ct-test">Guardar y probar</button><button id="ct-clear">Borrar</button></div>
  <p id="ct-status" role="status"></p></div>`
function ctBind() {
  const status = text => { const el = document.getElementById('ct-status'); if (el) el.textContent = text }
  document.getElementById('ct-clear').onclick = () => {
    ctCfg = { token: '', worker: '', useWorker: false }; ctSave(); ctCache.clear()
    document.getElementById('ct-token').value = document.getElementById('ct-worker').value = ''
    status('Borrado.')
  }
  document.getElementById('ct-test').onclick = async () => {
    const worker = document.getElementById('ct-worker').value.trim().replace(/\/+$/, '')
    ctCfg = { token: document.getElementById('ct-token').value.trim(), worker: /^https:\/\//.test(worker) ? worker : '', useWorker: false }
    ctSave(); ctCache.clear(); blueprints.clear()
    if (!ctCfg.token) return status('Pega primero el token.')
    status('Probando…')
    try {
      await ctRequest(CT_API, '/info')
      return status('✓ Conexión directa correcta: no necesitas Worker.')
    } catch (e) {
      if (e.code !== 'blocked') return status(CT_ERRORS[e.code])
    }
    if (!ctCfg.worker) return status('✗ El navegador bloquea la conexión directa: necesitas el Worker (o el token está mal). Pon su URL y vuelve a probar.')
    try {
      await ctRequest(ctCfg.worker, '/info')
      ctCfg.useWorker = true; ctSave()
      status('✓ Funciona a través del Worker (la conexión directa está bloqueada).')
    } catch (e) { status('El Worker no responde bien: ' + CT_ERRORS[e.code]) }
  }
}
