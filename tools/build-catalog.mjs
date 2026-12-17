// Lee los .ts de tcgdex/cards-database SIN ejecutarlos y genera catalog.json
// Uso: node tools/build-catalog.mjs <carpeta cards-database> [salida]
import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'

const db = process.argv[2], out = process.argv[3] || 'catalog.json'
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
    if (NATIVE.has(d)) f.region = 0
    // En la era XY el nombre no dice si es X o Y
    if (f.mega && !f.xy && d === 6) f.xy = type === 'Dragon' ? 1 : 2
    if (f.mega && !f.xy && d === 150 && setId === 'xy8') f.xy = ['63', '159'].includes(localId) ? 1 : ['64', '160'].includes(localId) ? 2 : 0
    return [d, f.region, f.mega, f.xy]
  })
}

const sets = {}, cards = [], names = {}
let errors = 0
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
    sets[sk] ||= { id: set.id, serie, asia, date,
      name: set.name.es || set.name.en || set.name.ja || set.name['zh-tw'] || Object.values(set.name)[0] }

    const name = c.name.en || c.name.es || c.name.ja || Object.values(c.name)[0]
    const dex = c.category === 'Pokemon' ? (c.dexId || []) : []
    const products = list => [...new Set([
      c.thirdParty?.[list],
      ...(Array.isArray(c.variants) ? c.variants.map(v => v.thirdParty?.[list]) : []),
    ].filter(Boolean))]
    const localId = path.basename(file, '.ts'), type = (c.types || [])[0] || ''
    const forms = formsOf(name, dex, type, set.id, localId)
    cards.push([sk, localId, name, forms, Object.keys(c.name), c.illustrator || '', type, c.rarity || '',
      products('cardmarket'), products('tcgplayer')[0] || 0])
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
console.log({ cards: cards.length, sets: Object.keys(sets).length, names: Object.keys(dexNames).length, errors })
