// Intermediario para CardTrader (Cloudflare Workers). Solo deja leer precios y no guarda el token.
const ORIGIN = 'https://hvck460.github.io'
const ALLOWED = /^\/(info|games|expansions|blueprints\/export|marketplace\/products)$/
const cors = {
  'Access-Control-Allow-Origin': ORIGIN,
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization',
}

export default {
  async fetch(request) {
    if (request.headers.get('Origin') !== ORIGIN) return new Response('No permitido', { status: 403 })
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
    const url = new URL(request.url)
    if (request.method !== 'GET' || !ALLOWED.test(url.pathname)) return new Response('No permitido', { status: 404, headers: cors })
    const r = await fetch('https://api.cardtrader.com/api/v2' + url.pathname + url.search, {
      headers: { Authorization: request.headers.get('Authorization') || '' },
    })
    return new Response(r.body, { status: r.status, headers: { ...cors, 'Content-Type': r.headers.get('Content-Type') || 'application/json' } })
  },
}
