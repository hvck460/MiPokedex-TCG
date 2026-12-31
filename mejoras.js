/* MiPokédex 2.2 · mejoras de uso: correcciones propias, salud del catálogo, estado de conexiones,
   vistas guardadas, navegación, modo rápido, imágenes sin conexión y hoja como imagen. */

/* ---------- correcciones propias (state.fix) ---------- */
// Se aplican al cargar el catálogo: cambian el Pokémon/forma de una carta o la ocultan
function applyFixes(list) {
  const fx = state.fix || {}
  return list.filter(c => {
    const f = fx[c.id]
    if (!f) return true
    if (f.hide && !state.owned[c.id]) return false
    if (f.forms) c.forms = f.forms
    return true
  })
}
const strip = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
function dexFromText(t) {
  const n = String(t).match(/^#?\s*(\d{1,4})\b/)
  if (n) return +n[1] >= 1 && +n[1] <= 1025 ? +n[1] : 0
  const k = strip(t)
  return +Object.entries(DB.dexNames).find(([, v]) => strip(v) === k)?.[0] || 0
}
function dlg(id) {
  let d = document.getElementById(id)
  if (!d) { d = document.createElement('dialog'); d.id = id; d.className = 'mj'; document.body.append(d) }
  return d
}
// Selector con buscador para listas largas (Pokémon, ilustrador, expansión)
function pickDialog(title, items, cur, cb) {
  const d = dlg('pickdlg')
  d.innerHTML = `<form method="dialog" class="hbox"><h3>${esc(title)}</h3><input type="search" id="pkq" placeholder="Buscar…" autocomplete="off"><div id="pklist" class="pklist"></div><div class="row"><button value="x">Cerrar</button></div></form>`
  const list = d.querySelector('#pklist'), q = d.querySelector('#pkq')
  const draw = () => {
    const w = fold(q.value).split(/\s+/).filter(Boolean)
    const hit = items.filter(([v, n]) => w.every(x => fold(n).includes(x)))
    list.innerHTML = (cur && !q.value ? '<button type="button" class="pkrow" data-v="">Quitar selección ✕</button>' : '') + hit.slice(0, 80).map(([v, n]) => `<button type="button" class="pkrow ${v === cur ? 'on' : ''}" data-v="${esc(v)}">${esc(n)}</button>`).join('') + (hit.length > 80 ? `<p class="mut">${hit.length - 80} más… sigue escribiendo.</p>` : hit.length ? '' : '<p class="mut">Nada con eso.</p>')
  }
  q.oninput = draw; draw()
  list.onclick = e => { const b = e.target.closest('.pkrow'); if (!b) return; d.close(); cb(b.dataset.v) }
  d.showModal(); q.focus()
}
function openFix(c) {
  const f = state.fix?.[c.id], cur = f?.forms?.[0] || c.forms[0] || [0, 0, 0, 0]
  const d = dlg('fixdlg')
  const opt = (v, n, now) => `<option value="${v}" ${now === v ? 'selected' : ''}>${n}</option>`
  d.innerHTML = `<h2>Esto está mal</h2>
    <p class="mut">${esc(c.name)} · ${esc(c.set.en || c.set.name)} ${esc(c.localId)}</p>
    <label class="fx">Pokémon <input id="fx-d" list="fx-list" autocomplete="off" placeholder="Nombre o número" value="${cur[0] ? esc(DB.dexNames[cur[0]]) : ''}"></label>
    <datalist id="fx-list">${Object.entries(DB.dexNames).map(([k, v]) => `<option value="${esc(v)}">#${k}</option>`).join('')}</datalist>
    <label class="fx">Forma <select id="fx-r">${['Normal', 'De Alola', 'De Galar', 'De Hisui', 'De Paldea'].map((n, i) => opt(i, n, cur[1])).join('')}</select></label>
    <label class="fx">Mega <select id="fx-m">${[['0', 'No'], ['1', 'Mega'], ['2', 'Mega X'], ['3', 'Mega Y']].map(([v, n]) => opt(v, n, cur[2] ? String(1 + cur[3]) : '0')).join('')}</select></label>
    <p class="mut">Se guarda en tus datos (y se sincroniza). Solo cambia el Pokémon al que pertenece esta carta.</p>
    <div class="row"><button class="primary" id="fx-save">Guardar</button>${f ? '<button id="fx-undo">Quitar corrección</button>' : ''}
    ${!state.owned[c.id] ? '<button class="danger" id="fx-hide">Ocultar carta</button>' : ''}<button id="fx-x">Cancelar</button></div>`
  const done = () => { save(); d.close(); toast('Guardado. Recargando…'); setTimeout(() => location.reload(), 400) }
  d.querySelector('#fx-x').onclick = () => d.close()
  d.querySelector('#fx-save').onclick = () => {
    const dex = dexFromText(d.querySelector('#fx-d').value)
    if (!dex) return toast('No encuentro ese Pokémon: escribe el nombre o el número.')
    const m = +d.querySelector('#fx-m').value
    ;(state.fix ||= {})[c.id] = { forms: [[dex, +d.querySelector('#fx-r').value, m ? 1 : 0, m ? m - 1 : 0]] }
    done()
  }
  d.querySelector('#fx-undo')?.addEventListener('click', () => { delete state.fix[c.id]; done() })
  d.querySelector('#fx-hide')?.addEventListener('click', () => { if (confirm('Esta carta dejará de aparecer. ¿Seguir?')) { (state.fix ||= {})[c.id] = { hide: 1 }; done() } })
  d.showModal()
}

/* ---------- salud del catálogo ---------- */
const ENERGY = /energy|energ[ií]a|エネルギー|能量|에너지/i
function openHealth() {
  const d = dlg('infodlg')
  const lost = CARDS.filter(c => !c.forms.length && TYPES[c.type] && !ENERGY.test(c.name))
  const fixed = Object.keys(state.fix || {}).map(id => BYID.get(id)).filter(Boolean)
  const broken = [...noImg].map(id => BYID.get(id)).filter(Boolean)
  const row = (c, label) => `<div class="hrow"><span>${esc(c.name)} <small class="mut">${esc(c.set.en || c.set.name)} ${esc(c.localId)}</small></span><button data-hfix="${esc(c.id)}">${label}</button></div>`
  d.innerHTML = `<h2>Salud del catálogo</h2>
    <div class="hbox"><b>Sin Pokémon asignado (${lost.length})</b><p class="mut">Cartas de Pokémon a las que no he sabido ponerles número de Pokédex.</p>${lost.slice(0, 60).map(c => row(c, 'Asignar')).join('') || '<p class="mut">Ninguna 🎉</p>'}${lost.length > 60 ? `<p class="mut">…y ${lost.length - 60} más.</p>` : ''}</div>
    <div class="hbox"><b>Sin imagen en esta sesión (${broken.length})</b><p class="mut">Solo las que han fallado desde que abriste la app.</p>${broken.slice(0, 40).map(c => row(c, 'Abrir')).join('') || '<p class="mut">Ninguna.</p>'}</div>
    <div class="hbox"><b>Tus correcciones (${fixed.length})</b>${fixed.map(c => row(c, 'Editar')).join('') || '<p class="mut">Aún no has corregido nada.</p>'}</div>
    <div class="row"><button id="hx">Cerrar</button></div>`
  d.querySelector('#hx').onclick = () => d.close()
  d.onclick = e => {
    const b = e.target.closest('[data-hfix]'); if (!b) return
    const c = BYID.get(b.dataset.hfix)
    if (b.textContent === 'Abrir') { d.close(); openDetail(c, null, null) } else openFix(c)
  }
  if (!d.open) d.showModal()
}

/* ---------- estado de conexiones ---------- */
let syErr = ''
function connInfo() {
  const lines = []
  const cl = typeof cloudOn === 'function' && cloudOn(), code = cl && typeof syCode === 'function' && syCode()
  lines.push(typeof cloudOld !== 'undefined' && cloudOld ? [3, 'Worker', 'Antiguo: pega el código nuevo en Cloudflare (Edit code → Deploy). Hasta entonces no se piden precios.'] : [cl ? 1 : 0, 'Worker', cl ? 'Configurado' : 'Sin configurar: solo precios de TCGdex y CardTrader'])
  if (code) {
    const pend = (state.mod || 0) > (sy.at || 0)
    if (syErr) lines.push([3, 'Sincronización', `Falló: ${syErr}. Si el Worker responde 5xx o 429, puede que se haya llenado el cupo diario de KV de Cloudflare (se reinicia a la 1:00, hora de Madrid).`])
    else lines.push([pend ? 2 : 1, 'Sincronización', pend ? 'Cambios pendientes de subir (se suben solos en un rato o al salir de la app)' : sy.at ? 'Al día · ' + new Date(sy.at).toLocaleString('es-ES') : 'Activa'])
  } else lines.push([0, 'Sincronización', cl ? 'Sin código (Ajustes → Sincronizar)' : 'Necesita el Worker'])
  lines.push([noImg.size > 8 ? 2 : 1, 'Imágenes', noImg.size ? `${noImg.size} sin cargar en esta sesión` : 'Todo bien'])
  lines.push([navigator.onLine ? 1 : 3, 'Conexión', navigator.onLine ? 'En línea' : 'Sin conexión: verás lo guardado'])
  return { level: Math.max(...lines.map(l => l[0] === 0 ? 0 : l[0])), lines }
}
const DOT = ['gray', 'ok', 'warn', 'bad']
function updateConn() {
  const el = document.getElementById('conn'); if (!el || !DB) return
  const { level, lines } = connInfo()
  const worst = lines.some(l => l[0] === 3) ? 3 : lines.some(l => l[0] === 2) ? 2 : lines.some(l => l[0] === 1) ? 1 : 0
  el.className = 'dot ' + DOT[worst]
  el.title = lines.map(l => `${l[1]}: ${l[2]}`).join('\n')
}
function openConn() {
  const d = dlg('infodlg'), { lines } = connInfo()
  d.innerHTML = `<h2>Estado de conexiones</h2>${lines.map(([l, n, t]) => `<div class="crow"><i class="dot ${DOT[l]}"></i><span><b>${n}</b><br><small class="mut">${esc(t)}</small></span></div>`).join('')}
    <div class="row"><button id="hh">Salud del catálogo</button><button id="hx">Cerrar</button></div>`
  d.querySelector('#hx').onclick = () => d.close()
  d.querySelector('#hh').onclick = openHealth
  d.onclick = null
  d.showModal()
}
setInterval(() => typeof updateConn === 'function' && updateConn(), 4000)
document.addEventListener('click', e => { if (e.target.closest('#conn')) openConn() })
addEventListener('online', () => updateConn()); addEventListener('offline', () => updateConn())

/* ---------- vistas guardadas de filtros ---------- */
function viewsBox(kind) {
  const list = (state.views || []).filter(v => v.kind === kind)
  return `<div class="fsec" data-views="${kind}"><b>Vistas guardadas</b><div class="row">
    ${list.length ? `<select id="vw-sel">${list.map(v => `<option value="${esc(v.name)}">${esc(v.name)}</option>`).join('')}</select><button id="vw-go">Aplicar</button><button id="vw-del">Borrar</button>` : '<span class="mut" style="flex:1">Aún no tienes ninguna.</span>'}
    <button id="vw-save">Guardar esta</button></div></div>`
}
function viewsBind(kind, capture, apply) {
  const root = document.querySelector(`[data-views="${kind}"]`); if (!root) return
  const q = s => root.querySelector(s)
  q('#vw-save').onclick = () => {
    const name = (prompt('Nombre de la vista (por ejemplo: «Me faltan Gen 1»)') || '').trim().slice(0, 40)
    if (!name) return
    state.views = (state.views || []).filter(v => !(v.kind === kind && v.name === name)).concat({ kind, name, v: JSON.parse(JSON.stringify(capture())) })
    save(); toast(`Vista «${esc(name)}» guardada.`); render()
  }
  q('#vw-go')?.addEventListener('click', () => { const v = state.views.find(x => x.kind === kind && x.name === q('#vw-sel').value); if (v) apply(JSON.parse(JSON.stringify(v.v))) })
  q('#vw-del')?.addEventListener('click', () => { state.views = state.views.filter(x => !(x.kind === kind && x.name === q('#vw-sel').value)); save(); render() })
}

/* ---------- navegación: recordar dónde estabas, ir a un Pokémon ---------- */
const navLoad = () => { try { return JSON.parse(localStorage.getItem('mpdx-nav')) || {} } catch { return {} } }
function navSave() { try { localStorage.setItem('mpdx-nav', JSON.stringify({ view, binder, pg: pageNo })) } catch {} }
function navRestore() {
  const n = navLoad()
  if (n.pg) Object.assign(pageNo, n.pg)
  if (n.view && ['dex', 'mega', 'binders'].includes(n.view)) { view = n.view; binder = n.view === 'binders' ? n.binder || null : null }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') navSave() })
addEventListener('pagehide', navSave)
let lastSlots = null
const pageLabel = (key, i, size) => {
  if ((key === 'dex' || key === 'mega') && lastSlots?.[i * size]) return ' · ' + num(lastSlots[i * size].d)
  return ''
}
document.addEventListener('click', e => {
  if (!e.target.closest('[data-goto]')) return
  const q = (prompt('Número o nombre del Pokémon') || '').trim(); if (!q || !lastSlots) return
  const d = dexFromText(q), k = strip(q)
  let i = d ? lastSlots.findIndex(s => s.d === d) : lastSlots.findIndex(s => strip(slotName(s)).startsWith(k))
  if (i < 0 && !d) i = lastSlots.findIndex(s => strip(slotName(s)).includes(k))
  if (i < 0) return toast('No lo veo en esta lista (¿hay algún filtro puesto?).')
  const size = sizeOf(view)
  if (size > 0) { pageNo[view] = Math.floor(i / size); redraw(); scrollTo(0, 0) }
})

/* ---------- modo rápido: un toque marca la carta como tenida ---------- */
let quick = false
function updateFab() {
  let f = document.getElementById('fab')
  if (!f) { f = document.createElement('button'); f.id = 'fab'; f.setAttribute('aria-label', 'Modo rápido'); f.textContent = '⚡'; document.body.append(f); f.onclick = () => { quick = !quick; navigator.vibrate?.(15); updateFab(); toast(quick ? 'Modo rápido: un toque marca o quita la carta.' : 'Modo rápido desactivado.') } }
  const show = (view === 'dex' || view === 'mega' || (view === 'binders' && binder)) && !reorder
  f.hidden = !show
  f.classList.toggle('on', quick)
  document.body.classList.toggle('quick', quick && show)
}
// Checklist propia: marcar aquí no cambia las cartas que tienes, es solo una lista para ir tachando
function checkTap(el) {
  const k = el.dataset.slot || el.dataset.open
  state.chkd ||= {}
  if (state.chkd[k]) delete state.chkd[k]; else state.chkd[k] = 1
  const on = !!state.chkd[k]
  el.classList.toggle('own', on); el.classList.toggle('miss', !on)
  el.querySelector('i').textContent = on ? '✓' : ''
  navigator.vibrate?.(15)
  save()
  if (binder) { const cs = binderCards(findBinder(binder)); setProgress(cs.filter(c => state.chkd[c.id]).length, cs.length) }
  else { const ss = secSlots(); setProgress(ss.filter(s => state.chkd[s.key]).length, ss.length) }
}
function quickTap(slot, open) {
  navigator.vibrate?.(20)
  if (slot) toggleSlotOwned(SLOTS[view].find(s => s.key === slot.dataset.slot))
  else toggleCardOwned(BYID.get(open.dataset.open))
}

/* ---------- imágenes sin conexión ---------- */
async function precache(cards, label) {
  const urls = [...new Set(cards.map(c => images(c)[0]).filter(Boolean))]
  if (!urls.length) return toast('No hay cartas que guardar.')
  let n = 0
  for (let i = 0; i < urls.length; i += 6) {
    await Promise.all(urls.slice(i, i + 6).map(u => new Promise(r => { const im = new Image(); im.onload = im.onerror = r; im.src = u })))
    n = Math.min(urls.length, i + 6)
    if (i % 60 === 0) toast(`Guardando imágenes… ${n} / ${urls.length}`)
  }
  toast(`${label}: ${urls.length} imágenes guardadas para usar sin conexión.`)
}

/* ---------- hoja como imagen ---------- */
async function loadBlob(c) {
  for (const u of images(c, undefined)) {
    try { const r = await fetch(u, { mode: 'cors' }); if (r.ok) return await createImageBitmap(await r.blob()) } catch {}
  }
  return null
}
async function sheetImage() {
  const b = findBinder(binder), tiles = [...document.querySelectorAll('.grid.page .tile')]
  if (!b || !tiles.length) return toast('Abre un binder en vista de hoja (9 o 12).')
  toast('Preparando imagen…')
  const size = sizeOf(b.id), cols = size === 20 ? 5 : size === 12 ? 4 : 3, W = 300, H = 420, G = 14, T = 60
  const rows = Math.ceil(tiles.length / cols)
  const cv = document.createElement('canvas'); cv.width = G + cols * (W + G); cv.height = T + G + rows * (H + G)
  const x = cv.getContext('2d')
  x.fillStyle = '#14151c'; x.fillRect(0, 0, cv.width, cv.height)
  x.fillStyle = '#fff'; x.font = 'bold 30px sans-serif'; x.fillText(`${b.name} · hoja ${(pageNo[b.id] || 0) + 1}`, G, 40)
  let failed = 0
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i], id = t.dataset.open || t.querySelector('img')?.dataset.id, c = id && BYID.get(id)
    const px = G + (i % cols) * (W + G), py = T + G + Math.floor(i / cols) * (H + G)
    x.fillStyle = '#23242e'; x.fillRect(px, py, W, H)
    if (!c) continue
    const bm = await loadBlob(c)
    if (bm) { x.drawImage(bm, px, py, W, H) } else { failed++; x.fillStyle = '#aaa'; x.font = '20px sans-serif'; x.fillText(c.name.slice(0, 22), px + 10, py + H / 2) }
    if (state.owned[c.id]) { x.fillStyle = '#2ecc71'; x.beginPath(); x.arc(px + W - 28, py + 28, 20, 0, 7); x.fill(); x.fillStyle = '#fff'; x.font = 'bold 26px sans-serif'; x.fillText('✓', px + W - 39, py + 37) }
  }
  const blob = await new Promise(r => cv.toBlob(r, 'image/png'))
  const file = new File([blob], `${b.name.replace(/[^\w\- ]/g, '')}-hoja.png`, { type: 'image/png' })
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }) } catch {} }
  else download(file.name, 'image/png', blob)
  if (failed) toast(`${failed} cartas no se han podido cargar con CORS (se ha puesto su nombre). Con tu Worker configurado suelen cargar.`)
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-b]')?.dataset.b
  if (b === 'img') sheetImage()
  if (b === 'offline') { const x = findBinder(binder); if (x) precache(binderCards(x), x.name) }
  if (e.target.closest('[data-s=offline]')) precache([...SLOTS.dex, ...SLOTS.mega].map(s => BYID.get(state.chosen[s.key])).filter(Boolean), 'Tus elegidas')
  if (e.target.closest('[data-s=health]')) openHealth()
})

/* ---------- las elegidas más baratas que me faltan ---------- */
function showCheap(cards) {
  const rows = cards.filter(c => cheapV(prices[c.id])).sort((a, b) => cheapV(prices[a.id]) - cheapV(prices[b.id])).slice(0, 30)
  let box = document.getElementById('cheaplist')
  if (!box) { box = document.createElement('div'); box.id = 'cheaplist'; document.getElementById('total')?.closest('.box')?.append(box) }
  box.innerHTML = rows.length ? `<p class="mut">Las 30 más baratas de las que has elegido y te faltan:</p>${rows.map(c => `<button class="hrow" data-card="${esc(c.id)}"><span>${esc(c.name)} <small class="mut">${esc(c.set.en || c.set.name)}</small></span><b>${eur(cheapV(prices[c.id]))}</b></button>`).join('')}` : ''
}

document.addEventListener('click', e => {
  if (!e.target.closest('#chk')) return
  state.chk = !state.chk; save(); render()
})

document.addEventListener('click', e => {
  const b = e.target.closest('[data-sec]'); if (!b) return
  state.sec = +b.dataset.sec; pageNo.dex = 0; save(); renderDex(); scrollTo(0, 0)
})

document.addEventListener('click', e => {
  const b = e.target.closest('[data-ckhave]'); if (!b) return
  if (view === 'binders') filters.have = b.dataset.ckhave; else have = b.dataset.ckhave
  pageNo[view] = 0; render()
})
