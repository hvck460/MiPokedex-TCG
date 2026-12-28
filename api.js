'use strict'
/* Conexión con tu Worker de Cloudflare: precios de TCGplayer (también Japón), cambio de divisa e imágenes de reserva.
   La dirección del Worker no es secreta, pero se guarda aparte y no entra en la copia de seguridad. */
let cloud = load('mpdx-cloud', { url: '' })
const cloudOn = () => /^https:\/\//.test(cloud.url || '')
const cloudSave = () => store('mpdx-cloud', cloud)

async function cloudGet(path, reload) {
  let r
  try { r = await fetch(cloud.url + path, { signal: AbortSignal.timeout(45000), cache: reload ? 'reload' : 'default' }) } catch (e) {
    throw Object.assign(new Error(navigator.onLine ? 'El Worker no responde (¿dirección bien escrita?)' : 'Sin conexión'), { code: 'net' })
  }
  if (!r.ok) {
    let why = ''
    try { why = (await r.json()).error || '' } catch {}
    throw Object.assign(new Error(why === 'kv' ? 'Falta enlazar el espacio KV con el nombre KV' : `El Worker respondió ${r.status}${why ? ': ' + why : ''}`), { code: r.status })
  }
  return r.json()
}

/* ---- imágenes de reserva ---- */
const cloudImg = u => `${cloud.url}/img?u=${encodeURIComponent(u)}`

/* ---- versión del Worker: uno antiguo escribe mucho en KV, así que no se le piden grupos ni índices ---- */
let cloudOld = false, verPromise = null
function cloudVer() {
  return verPromise ||= cloudGet('/fx', true).then(d => {
    if (!d.v) { cloudOld = true; throw Object.assign(new Error('Tu Worker es antiguo: pega el código nuevo en Cloudflare (Edit code → Deploy)'), { code: 'old' }) }
    return d.v
  }).catch(e => { if (e.code !== 'old') verPromise = null; throw e })
}

/* ---- índice producto → grupo: se construye pidiendo trozos al Worker y se guarda en el móvil (Cache Storage) ---- */
const IDXC = 'mpdx-idx'
let idxMap = null, idxLoad = null, building = null
const idxFrom = parts => { const m = new Map(); for (const part of parts) for (const [gid, pids] of Object.entries(part)) if (pids) for (const p of pids) m.set(p, +gid); return m }
async function cloudIndex() {
  if (!cloudOn()) return null
  if (!idxLoad) idxLoad = (async () => {
    let at = 0
    try { const r = await (await caches.open(IDXC)).match('/idx'); if (r) { const d = await r.json(); idxMap = idxFrom(d.parts); at = d.at } } catch {}
    // Sin índice o de hace más de una semana: se (re)construye en segundo plano, como mucho cada 6 horas
    const last = load('mpdx-build', 0)
    if ((!idxMap || Date.now() - at > 7 * DAY) && !building && Date.now() - last > 6 * 36e5) { store('mpdx-build', Date.now()); cloudBuild(true).catch(() => {}) }
  })()
  await idxLoad
  if (!idxMap && building) await building.catch(() => {})   // la primera vez los precios esperan a que termine el índice
  return idxMap ? { map: idxMap } : null
}
async function cloudBuild(quiet, onStep) {
  if (building) return building
  return building = (async () => {
    await cloudVer()
    const parts = []
    if (!quiet) toast('Preparando los precios del Worker. Tarda un par de minutos.')
    try {
      for (let step = 0; ; step++) {
        const r = await cloudGet('/index?step=' + step, true)
        if (!r.part) throw new Error('Tu Worker es antiguo: pega el código nuevo en Cloudflare (Edit code → Deploy)')
        parts.push(r.part)
        onStep?.(step + 1, r.total)
        if (r.done || step + 1 >= r.total) break
      }
      idxMap = idxFrom(parts); idxLoad = Promise.resolve()
      try { await (await caches.open(IDXC)).put('/idx', new Response(JSON.stringify({ at: Date.now(), parts }))) } catch {}
      if (!quiet) toast(`Precios listos: ${idxMap.size.toLocaleString('es-ES')} productos de TCGplayer.`)
      return { map: idxMap }
    } finally { building = null }
  })()
}

/* ---- precios de un grupo y cambio ---- */
const groups = new Map()
function cloudGroup(gid) {
  if (!groups.has(gid)) groups.set(gid, cloudVer().then(() => cloudGet('/group?g=' + gid)).then(d => d.p).catch(e => { groups.delete(gid); throw e }))
  return groups.get(gid)
}
async function cloudPrice(c) {
  if (!cloudOn() || !c.tcg) return null
  cloudFx()
  if (cloudOld) return null
  const idx = await cloudIndex()
  const gid = idx?.map.get(+c.tcg)
  if (!gid) return null
  let p
  try { p = (await cloudGroup(gid))[c.tcg] } catch (e) { if (e.code === 'old') return null; throw e }
  return p ? { tl: p[0] || null, tm: p[1] || null } : null
}
let fxAsked = false
async function cloudFx() {
  if (fxAsked || Date.now() - FX.at < DAY) return
  fxAsked = true
  try { const d = await cloudGet('/fx'); if (!d.v) cloudOld = true; if (d.usdEur > 0) { FX = { r: d.usdEur, at: Date.now() }; store('mpdx-fx', FX) } } catch {}
}

/* ---- ajustes ---- */
const cloudSettings = () => `<div class="box"><b>Worker (precios e imágenes)</b>
  <p class="mut">Tu Worker de Cloudflare saca los precios de TCGplayer (también cartas japonesas) y sirve imágenes de reserva. La app muestra el precio más barato entre Cardmarket, TCGplayer y CardTrader.</p>
  <input id="cl-url" type="url" autocomplete="off" placeholder="https://tu-worker.tu-cuenta.workers.dev" value="${esc(cloud.url)}">
  <div class="row"><button id="cl-test">Guardar y probar</button><button id="cl-build">Preparar precios</button><button id="cl-clear">Borrar</button></div>
  <p id="cl-status" role="status"></p></div>`
function cloudBind() {
  const out = html => { const el = document.getElementById('cl-status'); if (el) el.innerHTML = html }
  const readUrl = () => document.getElementById('cl-url').value.trim().replace(/\/+$/, '')
  document.getElementById('cl-clear').onclick = () => { cloud = { url: '' }; cloudSave(); idxMap = idxLoad = verPromise = null; cloudOld = false; groups.clear(); caches.delete(IDXC); document.getElementById('cl-url').value = ''; out('Borrado.') }
  document.getElementById('cl-test').onclick = async () => {
    const url = readUrl()
    if (!/^https:\/\//.test(url)) return out('Pega la dirección completa del Worker, empezando por https://')
    cloud = { url }; cloudSave(); idxMap = idxLoad = verPromise = null; cloudOld = false; groups.clear()
    out('Probando…')
    try {
      const { results } = await cloudGet('/diag')
      const old = !results.some(r => r[0] === 'Versión del Worker')
      if (old) cloudOld = true
      out((old ? '✗ <b>Tu Worker es antiguo</b>: pega el código nuevo en Cloudflare (Edit code → Deploy) y vuelve a probar. Hasta entonces la app no le pide precios.<br>' : '') + results.map(([name, ok, info]) => `${ok === 'ok' ? '✓' : '✗'} ${esc(name)}: ${esc(info)}`).join('<br>'))
    } catch (e) { out('✗ ' + esc(e.message)) }
  }
  document.getElementById('cl-build').onclick = async e => {
    if (!cloudOn()) return out('Primero guarda la dirección del Worker.')
    e.target.disabled = true
    try {
      const idx = await cloudBuild(true, (n, t) => out(`Preparando… ${n} / ${t}`))
      out(`✓ Listo: ${idx.map.size.toLocaleString('es-ES')} productos indexados (guardados en este móvil).`)
    } catch (err) { out('✗ ' + esc(err.message)) }
    e.target.disabled = false
  }
}

/* ---------- sincronización entre dispositivos (código secreto + Worker) ---------- */
let sy = load('mpdx-sync', { code: '', at: 0 })
let syTimer = 0, syBusy = false, syLast = 0
const syStatus = text => { const el = document.getElementById('sy-status'); if (el) el.innerHTML = text }
const syCode = () => (sy.code || '').replace(/[^A-Z2-7]/gi, '').toUpperCase()
const syShow = c => c.match(/.{1,5}/g)?.join('-') || ''
function syNew() {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567', b = crypto.getRandomValues(new Uint8Array(26))
  return [...b].map(x => abc[x % 32]).join('')
}
async function syRemote(prev) {
  return cloudGet(`/sync/get?c=${syCode()}${prev ? '&prev=1' : ''}`, true)
}
async function syPush(force) {
  if (!cloudOn() || !syCode()) return
  const r = await fetch(`${cloud.url}/sync/put?c=${syCode()}&m=${state.mod || Date.now()}${force ? '&force=1' : ''}`, { method: 'POST', body: JSON.stringify(state), headers: { 'Content-Type': 'text/plain' }, signal: AbortSignal.timeout(45000) })
  if (r.status === 409) return syPull()
  if (!r.ok) throw new Error('El Worker respondió ' + r.status)
  sy.at = Date.now(); store('mpdx-sync', sy); syErr = ''
}
function syApply(remote, quiet) {
  try { internalBackup?.() } catch {}
  const seen = state.seen
  state = { ...emptyState(), ...remote.state, seen, mod: remote.mod }
  store('mpdx-state', state); applyTheme?.(); render()
  if (!quiet) toast('Colección actualizada desde otro dispositivo.')
}
function syncSoon() {
  if (!cloudOn() || !syCode()) return
  clearTimeout(syTimer)
  // 90 s: cada subida es una escritura en KV (el plan gratis permite 1.000 al día)
  syTimer = setTimeout(() => syPush().catch(e => { syErr = e.message }), 90000)
}
async function syncPull() {
  if (!cloudOn() || !syCode() || syBusy || Date.now() - syLast < 30000) return
  syBusy = true; syLast = Date.now()
  try {
    const r = await syRemote()
    if (r.mod > (state.mod || 0)) syApply(r)
    else if (r.mod < (state.mod || 0)) await syPush()
    sy.at = Date.now(); store('mpdx-sync', sy); syErr = ''
  } catch (e) { syErr = e.message } finally { syBusy = false }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncPull(); else if (syTimer) { clearTimeout(syTimer); syPush().catch(e => { syErr = e.message }) } })

const syncSettings = () => `<div class="box"><b>Sincronizar entre dispositivos</b>
  <p class="mut">Usa tu Worker. Con el mismo código, el móvil y otros aparatos comparten cartas, elecciones y binders. Los precios y el token de CardTrader no se sincronizan.</p>
  ${!cloudOn() ? '<p>Primero configura tu Worker (arriba).</p>' : syCode() ? `
    <p>Tu código: <b id="sy-code" style="letter-spacing:1px">${syShow(syCode())}</b></p>
    <p class="mut">Es la llave de tus datos: no lo compartas. Escríbelo en tus otros dispositivos.</p>
    <div class="row"><button id="sy-now">Sincronizar ahora</button><button id="sy-copy">Copiar código</button></div>
    <div class="row"><button id="sy-prev">Recuperar copia anterior de la nube</button><button id="sy-off">Dejar de sincronizar</button></div>
    <p class="mut">${sy.at ? 'Última sincronización: ' + new Date(sy.at).toLocaleString('es-ES') : ''}</p>` : `
    <div class="row"><button id="sy-new">Crear un código nuevo</button></div>
    <input id="sy-input" autocomplete="off" autocapitalize="characters" placeholder="O escribe el código de otro dispositivo">
    <div class="row"><button id="sy-use">Usar este código</button></div>`}
  <p id="sy-status" role="status"></p></div>`
function syncBind() {
  const on = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn }
  const run = (btn, fn) => async e => { btn = e.target; btn.disabled = true; try { await fn() } catch (err) { syStatus('✗ ' + esc(err.message)) } btn.disabled = false }
  on('sy-new', run(0, async () => { sy = { code: syNew(), at: 0 }; store('mpdx-sync', sy); syStatus('Subiendo tu colección…'); await syPush(true); renderSettings(); syStatus('✓ Listo. Apunta el código y escríbelo en el otro dispositivo.') }))
  on('sy-use', run(0, async () => {
    const code = document.getElementById('sy-input').value.replace(/[^A-Za-z2-7]/g, '').toUpperCase()
    if (code.length < 20) return syStatus('El código es más largo: copia todo, con o sin guiones.')
    sy = { code, at: 0 }
    const r = await syRemote()
    if (!r.state) { sy = { code: '', at: 0 }; return syStatus('✗ Ese código no tiene datos en la nube. Comprueba que lo has copiado bien.') }
    if (!confirm('Se sustituirán los datos de este dispositivo por los de la nube (se guarda antes una copia interna). ¿Continuar?')) { sy = { code: '', at: 0 }; return }
    store('mpdx-sync', sy); syApply(r, true); renderSettings(); syStatus('✓ Colección descargada.')
  }))
  on('sy-now', run(0, async () => {
    syStatus('Sincronizando…'); syLast = 0
    const r = await syRemote()
    if (r.mod > (state.mod || 0)) { syApply(r, true); renderSettings() } else if (r.mod < (state.mod || 0)) await syPush()
    sy.at = Date.now(); store('mpdx-sync', sy); syStatus('✓ Todo al día.')
  }))
  on('sy-copy', () => navigator.clipboard?.writeText(syCode()).then(() => syStatus('Código copiado.'), () => syStatus('No he podido copiarlo: escríbelo a mano.')))
  on('sy-prev', run(0, async () => {
    const r = await syRemote(true)
    if (!r.state) return syStatus('Aún no hay copia anterior (se crea como mucho una por hora).')
    if (!confirm('Se sustituirán los datos de este dispositivo y de la nube por la copia anterior. ¿Continuar?')) return
    syApply(r, true); state.mod = Date.now(); store('mpdx-state', state); await syPush(true); renderSettings(); syStatus('✓ Copia anterior recuperada.')
  }))
  on('sy-off', () => { if (confirm('Este dispositivo dejará de sincronizar. Tus datos locales y los de la nube se quedan como están.')) { sy = { code: '', at: 0 }; store('mpdx-sync', sy); renderSettings() } })
}
