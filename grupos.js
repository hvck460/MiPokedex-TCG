'use strict'
/* Cartas con el mismo arte en distintos idiomas (internacional, japonés, chino tradicional y simplificado):
   se agrupan y en las listas sale una sola; el idioma se elige dentro. Cada versión conserva su propio id,
   así que las cartas que ya tienes marcadas no cambian. */
const FAMS = { w: 0, a: 1, t: 2, c: 3 }
const FAM_NAME = ['Internacional', 'Japonés', 'Chino tradicional', 'Chino simplificado']
const FAM_SHORT = ['INT', 'JP', 'TW', 'CN']
const WINDOW = [200, 200, 200, 540] // días máximos de diferencia entre expansiones (la china simplificada llega más tarde)

function buildGroups() {
  const buckets = new Map(), twins = new Map()
  for (const c of CARDS) {
    c.vs = [c]
    c.fam = FAMS[c.sk[0]]
    c.t = Date.parse(c.set.date) || 0
    if (!c.forms.length) continue
    if (c.fam === 1 || c.fam === 2) {
      const k = c.set.id.toLowerCase() + '|' + c.localId
      const l = twins.get(k); l ? l.push(c) : twins.set(k, [c])
    }
    if (!c.illu) continue
    // Los Pokémon «de» un entrenador (Brock's Vulpix) son otra carta que el Pokémon a secas
    const key = c.forms.map(f => f.join('.')).join('+') + '|' + c.illu.toLowerCase().trim() + '|' + (c.fa ? 1 : 0) + '|' + (/'s |’s |の|的/.test(c.name) ? 1 : 0)
    const l = buckets.get(key); l ? l.push(c) : buckets.set(key, [c])
  }
  for (const list of buckets.values()) {
    if (list.length < 2) continue
    list.sort((a, b) => a.t - b.t)
    const clusters = []
    for (const c of list) {
      const home = clusters.find(g => !g.some(x => x.fam === c.fam) && c.t && g[0].t && Math.abs(c.t - g[0].t) <= WINDOW[c.fam] * 864e5)
      home ? home.push(c) : clusters.push([c])
    }
    for (const g of clusters) if (g.length > 1) { g.sort((a, b) => a.fam - b.fam); for (const c of g) c.vs = g }
  }
  // La misma carta japonesa y china tradicional comparten código y número: siempre van juntas
  for (const [, pair] of twins) {
    const a = pair.find(c => c.fam === 1), t = pair.find(c => c.fam === 2)
    if (!a || !t || a.vs === t.vs) continue
    if (t.vs.length === 1) { a.vs.push(t); a.vs.sort((x, y) => x.fam - y.fam); t.vs = a.vs }
    else if (a.vs.length === 1) { t.vs.push(a); t.vs.sort((x, y) => x.fam - y.fam); a.vs = t.vs }
  }
}

// Una sola carta por grupo: la que tienes o has elegido, luego la del idioma del filtro, luego la más barata y, si no, la internacional
function collapse(list) {
  const chosen = new Set(Object.values(state.chosen))
  const L = state.lang
  const weight = c => (chosen.has(c.id) ? 8 : 0) + (qty(c.id) ? 4 : 0) + (L && c.langs.includes(L) ? 2 : 0)
  const better = (a, b) => {
    const wa = weight(a), wb = weight(b)
    if (wa !== wb) return wa > wb
    const pa = cheapV(prices[a.id]), pb = cheapV(prices[b.id])
    if (pa && pb && pa !== pb) return pa < pb
    return a.fam < b.fam
  }
  const at = new Map(), out = []
  for (const c of list) {
    if (c.vs.length < 2) { out.push(c); continue }
    const i = at.get(c.vs)
    if (i === undefined) { at.set(c.vs, out.length); out.push(c) } else if (better(c, out[i])) out[i] = c
  }
  return out
}
// Insignia con los idiomas de la carta: «INT · JP · TW»
const famBadge = c => c.vs.length > 1 ? c.vs.map(x => FAM_SHORT[x.fam]).join(' · ') : ''
