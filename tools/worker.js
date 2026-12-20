// MiPokédex TCG · Worker de Cloudflare
// - /img?u=…        proxy de imágenes (solo de una lista de sitios), para cuando el navegador no las carga
// - /index.json     índice producto→grupo de TCGplayer (se construye por pasos con /index?step=n)
// - /group?g=…      precios (USD) de un grupo de TCGplayer, vía tcgcsv.com (incluye "Pokémon Japan")
// - /fx             cambio USD→EUR
// - /sync/get y /sync/put   sincronización de tu colección entre dispositivos con un código secreto
// - /diag           comprueba cada fuente y dice qué falla
// Hace falta UN espacio KV enlazado con el nombre KV (Workers → Settings → Bindings → KV namespace).
// No guarda ningún dato personal ni tokens.

const ORIGIN = 'https://hvck460.github.io'
const TCGCSV = 'https://tcgcsv.com/tcgplayer'
const CATEGORIES = [3, 85] // 3 = Pokémon, 85 = Pokémon Japan
const STEP = 10 // grupos que se indexan por llamada (el plan gratis tiene poco tiempo de CPU)
const GROUP_TTL = 20 * 3600 // los precios de tcgcsv se actualizan una vez al día
const IMG_HOSTS = new Set([
  'assets.tcgdex.net', 'images.pokemontcg.io', 'product-images.tcgplayer.com', 'tcgplayer-cdn.tcgplayer.com',
  'asia.pokemon-card.com', 'raw.githubusercontent.com',
])
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; MiPokedexTCG/2.0)', Accept: 'application/json' }

const allowedOrigin = o => o === ORIGIN || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o || '')
const json = (data, status, cors, extra = {}) => new Response(typeof data === 'string' ? data : JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...cors, ...extra },
})

async function tcg(path) {
  const r = await fetch(`${TCGCSV}/${path}`, { headers: UA, cf: { cacheTtl: 3600, cacheEverything: true } })
  if (!r.ok) throw new Error(`tcgcsv ${path} → ${r.status}`)
  return (await r.json()).results || []
}

// Lista de grupos (≈ sets) de las dos categorías, guardada en KV
async function groupList(env, refresh) {
  let list = refresh ? null : await env.KV.get('groups', 'json')
  if (list) return list
  list = []
  for (const cat of CATEGORIES) for (const g of await tcg(`${cat}/groups`)) list.push([g.groupId, cat])
  list.sort((a, b) => a[0] - b[0])
  await env.KV.put('groups', JSON.stringify(list), { expirationTtl: 7 * 86400 })
  return list
}

// Precios de un grupo: por producto [más barato, de mercado] en USD
async function fetchGroup(cat, gid) {
  const rows = await tcg(`${cat}/${gid}/prices`)
  const p = {}
  for (const r of rows) {
    const low = r.lowPrice > 0 ? r.lowPrice : 0, mk = r.marketPrice > 0 ? r.marketPrice : 0
    if (!low && !mk) continue
    const old = p[r.productId]
    p[r.productId] = old ? [min(old[0], low), min(old[1], mk)] : [low, mk]
  }
  return p
}
const min = (a, b) => (a && b ? Math.min(a, b) : a || b)

export default {
  async fetch(request, env) {
    const url = new URL(request.url), origin = request.headers.get('Origin')
    const cors = { 'Access-Control-Allow-Origin': ORIGIN, 'Vary': 'Origin' }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' } })
    if (request.method !== 'GET' && !(request.method === 'POST' && url.pathname === '/sync/put')) return new Response('No permitido', { status: 405 })

    try {
      if (url.pathname === '/img') {
        const ref = request.headers.get('Referer') || ''
        if (ref && !ref.startsWith(ORIGIN) && !/^http:\/\/(localhost|127\.0\.0\.1)/.test(ref)) return new Response('No permitido', { status: 403 })
        let target
        try { target = new URL(url.searchParams.get('u') || '') } catch { return new Response('URL no válida', { status: 400 }) }
        if (target.protocol !== 'https:' || !IMG_HOSTS.has(target.hostname)) return new Response('Sitio no permitido', { status: 400 })
        const r = await fetch(target, { headers: { 'User-Agent': UA['User-Agent'], Accept: 'image/*' }, cf: { cacheTtl: 2592000, cacheEverything: true } })
        if (!r.ok || !/^image\//.test(r.headers.get('Content-Type') || '')) return new Response('Sin imagen', { status: 404, headers: cors })
        return new Response(r.body, { headers: { 'Content-Type': r.headers.get('Content-Type'), 'Cache-Control': 'public, max-age=2592000', 'Cross-Origin-Resource-Policy': 'cross-origin', ...cors } })
      }

      if (!allowedOrigin(origin)) return new Response('No permitido', { status: 403 })
      if (!env.KV && url.pathname !== '/diag' && url.pathname !== '/fx') return json({ error: 'kv' }, 500, cors)

      if (url.pathname === '/fx') {
        const r = await fetch('https://api.frankfurter.dev/v2/rate/usd/eur', { headers: UA, cf: { cacheTtl: 21600, cacheEverything: true } })
        if (!r.ok) return json({ error: 'fx' }, 502, cors)
        const { rate } = await r.json()
        return json({ usdEur: rate }, 200, cors, { 'Cache-Control': 'public, max-age=21600' })
      }

      // Construye el índice por pasos: step=0 refresca la lista de grupos; cada paso guarda STEP grupos
      if (url.pathname === '/index') {
        const step = Math.max(0, parseInt(url.searchParams.get('step')) || 0)
        const list = await groupList(env, step === 0)
        const total = Math.ceil(list.length / STEP)
        if (step >= total) return json({ step, total, done: true }, 200, cors)
        const part = {}
        await Promise.all(list.slice(step * STEP, step * STEP + STEP).map(async ([gid, cat]) => {
          try {
            const p = await fetchGroup(cat, gid)
            part[gid] = Object.keys(p).map(Number)
            await env.KV.put(`g:${gid}`, JSON.stringify({ at: Date.now(), cat, p }), { expirationTtl: 3 * 86400 })
          } catch { part[gid] = null } // el grupo falla: se reintentará en la próxima ronda
        }))
        await env.KV.put(`i:${step}`, JSON.stringify(part), { expirationTtl: 30 * 86400 })
        if (step + 1 >= total) await env.KV.put('index-at', String(Date.now()), { expirationTtl: 30 * 86400 })
        return json({ step, total, done: step + 1 >= total }, 200, cors)
      }

      if (url.pathname === '/index.json') {
        const list = await env.KV.get('groups', 'json')
        if (!list) return json({ total: 0, parts: [] }, 200, cors, { 'Cache-Control': 'no-store' })
        const total = Math.ceil(list.length / STEP)
        const parts = await Promise.all(Array.from({ length: total }, (_, k) => env.KV.get(`i:${k}`)))
        const ready = parts.filter(Boolean).length
        // Se concatena el texto tal cual para no gastar CPU en reconstruir el JSON
        const body = `{"total":${total},"ready":${ready},"at":${Number(await env.KV.get('index-at')) || 0},"parts":[${parts.map(p => p || 'null').join(',')}]}`
        return json(body, 200, cors, { 'Cache-Control': ready === total ? 'public, max-age=43200' : 'no-store' })
      }

      if (url.pathname === '/group') {
        const gid = parseInt(url.searchParams.get('g'))
        if (!gid) return json({ error: 'g' }, 400, cors)
        const hit = await env.KV.get(`g:${gid}`, 'json')
        if (hit && Date.now() - hit.at < GROUP_TTL * 1000) return json({ p: hit.p, at: hit.at }, 200, cors, { 'Cache-Control': 'public, max-age=3600' })
        const list = await groupList(env)
        const cat = (list.find(g => g[0] === gid) || [])[1] || (hit && hit.cat)
        if (!cat) return json({ error: 'grupo desconocido' }, 404, cors)
        try {
          const p = await fetchGroup(cat, gid), at = Date.now()
          await env.KV.put(`g:${gid}`, JSON.stringify({ at, cat, p }), { expirationTtl: 3 * 86400 })
          return json({ p, at }, 200, cors, { 'Cache-Control': 'public, max-age=3600' })
        } catch (e) {
          if (hit) return json({ p: hit.p, at: hit.at, old: true }, 200, cors) // mejor un precio de ayer que ninguno
          throw e
        }
      }

      if (url.pathname === '/sync/get' || url.pathname === '/sync/put') {
        const code = String(url.searchParams.get('c') || '').toUpperCase()
        if (!/^[A-Z2-7]{20,40}$/.test(code)) return json({ error: 'código no válido' }, 400, cors)
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('mpdx:' + code))
        const key = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('')
        if (url.pathname === '/sync/get') {
          const { value, metadata } = await env.KV.getWithMetadata(url.searchParams.get('prev') ? `p:${key}` : `s:${key}`)
          // El texto se devuelve tal cual, sin volver a construir el JSON
          return json(value ? `{"mod":${Number(metadata?.mod) || 0},"state":${value}}` : '{"mod":0,"state":null}', 200, cors, { 'Cache-Control': 'no-store' })
        }
        const mod = Number(url.searchParams.get('m')), body = await request.text()
        if (!mod || body.length < 2 || body.length > 4e6) return json({ error: 'datos no válidos' }, 400, cors)
        const old = await env.KV.getWithMetadata(`s:${key}`)
        if (old.value && Number(old.metadata?.mod) > mod && !url.searchParams.get('force')) return json({ error: 'más nuevo en la nube', mod: Number(old.metadata.mod) }, 409, cors)
        // Una copia anterior como máximo cada hora, por si una sincronización pisa algo por error
        if (old.value && Date.now() - (Number(old.metadata?.at) || 0) > 3600e3) await env.KV.put(`p:${key}`, old.value, { metadata: old.metadata })
        await env.KV.put(`s:${key}`, body, { metadata: { mod, at: Date.now() } })
        return json({ ok: true, mod }, 200, cors)
      }

      if (url.pathname === '/diag') {
        const test = async (name, fn) => { try { return [name, 'ok', await fn()] } catch (e) { return [name, 'fallo', String(e.message || e)] } }
        const head = async u => { const r = await fetch(u, { headers: UA, method: 'GET' }); if (!r.ok) throw new Error('HTTP ' + r.status); return 'HTTP ' + r.status }
        const results = await Promise.all([
          test('KV (guardado)', async () => { if (!env.KV) throw new Error('falta enlazar el espacio KV con el nombre KV'); await env.KV.put('diag', '1', { expirationTtl: 60 }); return (await env.KV.get('diag')) === '1' ? 'lee y escribe' : 'no lee' }),
          test('tcgcsv · Pokémon', async () => (await tcg('3/groups')).length + ' grupos'),
          test('tcgcsv · Pokémon Japan', async () => (await tcg('85/groups')).length + ' grupos'),
          test('Cambio USD→EUR', () => head('https://api.frankfurter.dev/v2/rate/usd/eur')),
          test('TCGdex', () => head('https://api.tcgdex.net/v2/en/cards/swsh3-136')),
          test('Imágenes TCGdex', () => head('https://assets.tcgdex.net/en/swsh/swsh3/136/low.webp')),
          test('Imágenes PokemonTCG', () => head('https://images.pokemontcg.io/swsh3/136.png')),
          test('Imágenes TCGplayer', () => head('https://product-images.tcgplayer.com/fit-in/437x437/42382.jpg')),
          test('Imágenes Pokémon Asia', () => head('https://asia.pokemon-card.com/tw/card-img/tw00000001.png')),
        ])
        return json({ version: 1, results }, 200, cors, { 'Cache-Control': 'no-store' })
      }

      return json({ error: 'No existe' }, 404, cors)
    } catch (e) {
      return json({ error: String(e.message || e) }, 502, cors)
    }
  },
}
