// Lee los .ts de tcgdex/cards-database SIN ejecutarlos y genera catalog.json
// Uso: node tools/build-catalog.mjs <carpeta cards-database> <carpeta pokemon-tcg-data> [salida]
import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'

const db = process.argv[2], ptdir = process.argv[3], out = process.argv[4] || 'catalog.json'

// Segunda fuente (pokemontcg.io): imágenes y rarezas de las cartas en inglés
const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[^a-z0-9]|[\u0300-\u036f]/g, m => m === '&' ? 'and' : '')
const num = s => String(s).toUpperCase().replace(/^([A-Z]*)0+(?=\d)/, '$1')
const pt = new Map()
const json = f => JSON.parse(fs.readFileSync(f, 'utf8'))
for (const s of json(path.join(ptdir, 'sets/en.json'))) {
  const file = path.join(ptdir, 'cards/en', s.id + '.json')
  if (!fs.existsSync(file)) continue
  for (const c of json(file)) {
    const img = c.images?.small?.match(/pokemontcg\.io\/([\w.]+\/\w+)\.png/)?.[1]
    pt.set(norm(s.name) + '|' + num(c.number), { name: norm(c.name), img: img || '', rarity: c.rarity || '' })
  }
}

// «Full art» = el arte ocupa toda la carta. Es una estimación: en la app se puede corregir carta a carta.
const FA_RARITY = /^(Illustration rare|Special illustration rare|Ultra Rare|Hyper rare|Mega Hyper Rare|Mega Attack Rare|Black White Rare|RGB Rare|Futuristic Rare|Holo Rare (V|VMAX|VSTAR)|Shiny Ultra Rare|Shiny rare (V|VMAX)|Character( Super)? Rare|Amazing Rare|LEGEND)$/i
const PT_FULL = /^(Rare Ultra|Rare Rainbow|Trainer Gallery Rare Holo|Rare Holo (GX|V|VMAX|VSTAR)|Rare Shiny GX|Illustration Rare|Special Illustration Rare|Hyper Rare)$/
const PT_FRAMED = /^(Common|Uncommon|Rare|Rare Holo|Rare Holo EX|Double Rare)$/
// Promos Black Star de las Elite Trainer Box: cuentan como full art (añade aquí las nuevas)
const ETB = { xyp: [148], smp: [70, 125, 210], swshp: [50, 76, 77, 87, 144, 229, 291],
  svp: [13, 14, 27, 44, 51, 65, 66, 75, 97, 98, 123, 129, 141, 159, 173, 189, 203, 209, 210],
  mep: [9, 10, 22, 31, 70, 80, 88, 101, 127] }
// First Partner Illustration Collection: MEP 037-063 y sus japonesas, M-P 101-127
const FIRST_PARTNER = { mep: [37, 63], 'M-P': [101, 127] }
function fullArt(c, name, localId, date, extra) {
  const fp = FIRST_PARTNER[c.set.id], n = Number(localId.replace(/\D/g, ''))
  if (fp && n >= fp[0] && n <= fp[1]) return 1
  if (ETB[c.set.id]?.includes(Number(localId.replace(/\D/g, '')))) return 1
  if (/(GX|VMAX|VSTAR|V-UNION)$|[^A-Za-z]V$/.test(name) || /^(TG|GG)\d/.test(localId)) return 1
  if (PT_FULL.test(extra?.rarity)) return 1
  if (PT_FRAMED.test(extra?.rarity)) return 0
  if (FA_RARITY.test(c.rarity || '')) return 1
  // Desde Negro y Blanco, las que pasan del número oficial de la expansión suelen ser full art
  const official = c.set.cardCount?.official
  return date >= '2011-03' && official && parseInt(localId, 10) > official && !/^(Common|Uncommon|Shiny rare)$/i.test(c.rarity || '') ? 1 : 0
}
const cache = new Map()

function read(file) {
  if (cache.has(file)) return cache.get(file)
  const sf = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true)
  const imports = {}, vars = {}
  let def
  for (const s of sf.statements) {
    if (ts.isImportDeclaration(s) && s.importClause?.name)
      imports[s.importClause.name.text] = s.moduleSpecifier.text
    if (ts.isVariableStatement(s))
      for (const d of s.declarationList.declarations) vars[d.name.text] = d.initializer
    if (ts.isExportAssignment(s)) def = s.expression
  }
  const ev = n => {
    if (!n) return undefined
    if (ts.isStringLiteralLike(n)) return n.text
    if (ts.isNumericLiteral(n)) return Number(n.text)
    if (ts.isArrayLiteralExpression(n)) return n.elements.map(ev)
    if (ts.isObjectLiteralExpression(n))
      return Object.fromEntries(n.properties.map(p => ts.isShorthandPropertyAssignment(p)
        ? [p.name.text, ev(p.name)]
        : ts.isPropertyAssignment(p) ? [p.name.text, ev(p.initializer)] : []).filter(e => e.length))
    if (ts.isAsExpression(n) || ts.isParenthesizedExpression(n)) return ev(n.expression)
    if (ts.isIdentifier(n)) {
      if (vars[n.text]) return ev(vars[n.text])
      if (imports[n.text]?.startsWith('.') && !imports[n.text].endsWith('interfaces'))
        return read(path.resolve(path.dirname(file), imports[n.text]) + '.ts')
    }
    return undefined
  }
  const value = ev(def)
  cache.set(file, value)
  return value
}

function* walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) yield* walk(p)
    else if (p.endsWith('.ts')) yield p
  }
}

const REGIONS = [
  [1, /^Alolan |\bAlolan |アローラ|阿羅拉|阿罗拉|알로라/],
  [2, /\bGalarian |ガラル|伽勒爾|伽勒尔|가라르/],
  [3, /\bHisuian |ヒスイ|洗翠|히스이/],
  [4, /\bPaldean |パルデア|帕底亞|帕底亚|팔데아/],
]
function classify(name, dex) {
  const region = REGIONS.find(([, re]) => re.test(name))?.[0] || 0
  let mega = false
  if (/^M[ -](?=[A-Z])|\bMega |^M(?=[ァ-ヶ])|\bPrimal |ゲンシ/.test(name)) mega = true
  else if (dex === 154) mega = /メガメガ|超級大竺葵|超级大竺葵/.test(name)
  else if (dex !== 469) mega = /メガ|超級|超级|메가(?!니움)/.test(name)
  const xy = mega ? (/[ XＸ]X(?![a-zA-Z])|[ァ-ヶー]X/.test(name) ? 1 : /[ YＹ]Y(?![a-zA-Z])|[ァ-ヶー]Y/.test(name) ? 2 : 0) : 0
  return { region, mega: mega ? 1 : 0, xy }
}

// Especies propias de una región (Obstagoon, Clodsire...): aunque la carta diga "de Galar", son su forma base
const NATIVE = new Set([862, 863, 864, 865, 866, 867, 899, 900, 901, 902, 903, 904, 980])
function formsOf(name, dex, type, setId, localId) {
  const parts = name.split(/\s*[&＆]\s*/)
  return dex.map((d, i) => {
    const f = classify(parts.length === dex.length ? parts[i] : dex.length === 1 ? name : '', d)
    if (NATIVE.has(d) || d >= 906) f.region = 0
    // En la era XY el nombre no dice si es X o Y
    if (f.mega && !f.xy && d === 6) f.xy = type === 'Dragon' ? 1 : 2
    if (f.mega && !f.xy && d === 150 && setId === 'xy8') f.xy = ['63', '159'].includes(localId) ? 1 : ['64', '160'].includes(localId) ? 2 : 0
    return [d, f.region, f.mega, f.xy]
  })
}

const sets = {}, cards = [], names = {}
let errors = 0
// Muchas cartas secretas (sobre todo asiáticas) vienen sin dexId: se identifican por el nombre
const bare = n => String(n).replace(/\s*(VMAX|VSTAR|V-UNION|GX|EX|ex|V)$|[-\s]+(GX|EX|ex)$/g, '').replace(/[\s-]+$/, '').trim().toLowerCase()
const byName = new Map()
for (const root of ['data', 'data-asia'])
  for (const file of walk(path.join(db, root))) {
    let c
    try { c = read(file) } catch { continue }
    if (c?.category !== 'Pokemon' || c.dexId?.length !== 1) continue
    for (const n of Object.values(c.name || {})) {
      const votes = byName.get(bare(n)) || {}
      votes[c.dexId[0]] = (votes[c.dexId[0]] || 0) + 1
      byName.set(bare(n), votes)
    }
  }
function guessDex(c) {
  if (c.category && c.category !== 'Pokemon') return []
  for (const n of Object.values(c.name)) {
    // Quitamos prefijos de forma, mega o dueño hasta dar con un nombre conocido
    const b = bare(n)
    // Primero sin el nombre de la región: es lo más fiable
    const local = b.replace(/^(alolan |galarian |hisuian |paldean |(アローラ|ガラル|ヒスイ|パルデア|阿羅拉|阿罗拉|伽勒爾|伽勒尔|洗翠|帕底亞|帕底亚|알로라|가라르|히스이|팔데아) ?)/, '')
    const tries = [local, b.replace(/^(mega |m )/, ''), b.replace(/^(メガ|m)/, ''), b.replace(/^.+の/, ''), b.replace(/ [xy]$/, ''), b.replace(/^(mega |メガ)|( [xy]|[xy])$/gi, '')]
    for (const t of tries) {
      const votes = byName.get(t)
      if (votes) return [Number(Object.entries(votes).sort((x, y) => y[1] - x[1])[0][0])]
    }
  }
  return []
}

let guessed = 0
for (const root of ['data', 'data-asia']) {
  for (const file of walk(path.join(db, root))) {
    if (path.relative(path.join(db, root), file).split(path.sep).length < 3) continue
    let c
    try { c = read(file) } catch { errors++; continue }
    if (!c?.name || !c.set?.serie) { errors++; continue }
    const set = c.set, serie = set.serie.id
    if (serie === 'tcgp') continue // Pocket es digital
    const asia = root === 'data-asia' ? 1 : 0
    const sk = (asia ? 'a:' : 'w:') + set.id
    const date = typeof set.releaseDate === 'string' ? set.releaseDate
      : Object.values(set.releaseDate || {}).sort()[0] || ''
    sets[sk] ||= { id: set.id, serie, asia, date, cm: set.thirdParty?.cardmarket || 0,
      name: set.name.es || set.name.en || set.name.ja || set.name['zh-tw'] || Object.values(set.name)[0] }

    const name = c.name.en || c.name.es || c.name.ja || Object.values(c.name)[0]
    let dex = c.category === 'Pokemon' ? (c.dexId || []) : []
    if (!dex.length) { dex = guessDex(c); if (dex.length) guessed++ }
    const products = list => [...new Set([
      c.thirdParty?.[list],
      ...(Array.isArray(c.variants) ? c.variants.map(v => v.thirdParty?.[list]) : []),
    ].filter(Boolean))]
    const localId = path.basename(file, '.ts'), type = (c.types || [])[0] || ''
    const forms = formsOf(name, dex, type, set.id, localId)
    cards.push([sk, localId, name, forms, Object.keys(c.name), c.illustrator || '', type, c.rarity || '',
      products('cardmarket'), products('tcgplayer')[0] || 0])
    let extra = !asia && set.name.en ? pt.get(norm(set.name.en) + '|' + num(localId)) : null
    // Comprobamos el nombre para no coger la imagen de otra carta
    if (extra && extra.name.slice(0, 4) !== norm(name).slice(0, 4)) extra = null
    cards.at(-1).push(fullArt(c, name, localId, date, extra), extra?.img || '')
    if (!asia && forms.length === 1 && !forms[0][1] && !forms[0][2] && c.name.en) {
      const m = (names[dex[0]] ||= {})
      const n = c.name.en.replace(/^(Galarian|Paldean|Hisuian|Alolan) /, '')
      m[n] = (m[n] || 0) + 1
    }
  }
}
const dexNames = Object.fromEntries(Object.entries(names).map(([d, m]) =>
  [d, Object.entries(m).sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0][0]]))
if (cards.length < 20000) throw new Error(`Solo ${cards.length} cartas: algo ha cambiado en la base`)
fs.writeFileSync(out, JSON.stringify({ built: new Date().toISOString().slice(0, 10), sets, dexNames, cards }))
console.log({ guessed, cards: cards.length, sets: Object.keys(sets).length, names: Object.keys(dexNames).length, errors })
