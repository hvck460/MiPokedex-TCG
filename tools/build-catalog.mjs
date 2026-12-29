// Lee los .ts de tcgdex/cards-database SIN ejecutarlos y genera catalog.json
// Uso: node tools/build-catalog.mjs <carpeta cards-database> <carpeta pokemon-tcg-data> [salida]
import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import os from 'node:os'
import { execFileSync } from 'node:child_process'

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
  // Los «Stamp» (Reset Stamp, Unfair Stamp...) y los Shiny normales («baby shiny») no cuentan como full art
  if (/(stamp|スタンプ|印章|圖章|图章)/i.test(name)) return 0
  const rar = extra?.rarity || c.rarity || ''
  if (/^(Shiny rare|Rare Shiny)$/i.test(rar) && !/(GX|VMAX|VSTAR|V-UNION)$|[^A-Za-z]V$/.test(name)) return 0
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
// Formas regionales que existen de verdad (región → especies). Cualquier otra combinación es un error de datos
const REGIONAL = {
  1: [19, 20, 26, 27, 28, 37, 38, 50, 51, 52, 53, 74, 75, 76, 88, 89, 103, 105],
  2: [52, 77, 78, 79, 80, 83, 110, 122, 144, 145, 146, 199, 222, 263, 264, 554, 555, 562, 618],
  3: [58, 59, 100, 101, 157, 211, 215, 503, 549, 550, 570, 571, 628, 705, 706, 713, 724],
  4: [128, 194],
}
const REGION_WORD = /^(alolan |galarian |hisuian |paldean |(アローラ|ガラル|ヒスイ|パルデア|阿羅拉|阿罗拉|伽勒爾|伽勒尔|洗翠|帕底亞|帕底亚|알로라|가라르|히스이|팔데아) ?)/
const plain = p => bare(p).replace(REGION_WORD, '').replace(/^(mega |m |メガ)/, '')
const topVote = v => v && Number(Object.entries(v).sort((x, y) => y[1] - x[1])[0][0])
function formsOf(name, dex, type, setId, localId) {
  const parts = name.split(/\s*[&＆]\s*/)
  // En cartas de varios Pokémon (Rowlet & Alolan Exeggutor) el orden de dexId no siempre es el del nombre
  const partOf = (d, i) => parts.length === dex.length ? (m => m.length === 1 ? m[0] : parts[i])(parts.filter(p => topVote(byName.get(plain(p))) === d)) : dex.length === 1 ? name : ''
  return dex.map((d0, i) => {
    let d = d0
    const part = partOf(d, i)
    const f = classify(part, d)
    if (NATIVE.has(d) || d >= 906) f.region = 0
    if (f.region && !REGIONAL[f.region].includes(d)) {
      // Dato de origen erróneo (p. ej. «阿羅拉 九尾» con el número de Snubbull): lo buscamos por el nombre sin la región
      const alt = topVote(byName.get(plain(part)))
      if (alt && REGIONAL[f.region].includes(alt)) d = alt
      else f.region = 0
    }
    // En la era XY el nombre no dice si es X o Y
    if (f.mega && !f.xy && d === 6) f.xy = type === 'Dragon' ? 1 : 2
    if (f.mega && !f.xy && d === 150 && setId === 'xy8') f.xy = ['63', '159'].includes(localId) ? 1 : ['64', '160'].includes(localId) ? 2 : 0
    return [d, f.region, f.mega, f.xy]
  })
}

// Fuentes en chino. Si no se indican con TC_DIR y CHS_JSON, se descargan solas
function tcFolder() {
  if (process.env.TC_DIR) return process.env.TC_DIR
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tc-'))
  const git = (...a) => execFileSync('git', a, { stdio: 'inherit' })
  git('clone', '-q', '--depth', '1', '--filter=blob:none', '--sparse', 'https://github.com/type-null/PTCG-database', dir)
  git('-C', dir, 'sparse-checkout', 'set', 'data_tc')
  return path.join(dir, 'data_tc')
}
const tc = [...(function* all(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) yield* all(p)
    else if (p.endsWith('.json')) yield json(p)
  }
})(tcFolder())]
const chs = process.env.CHS_JSON ? json(process.env.CHS_JSON)
  : await (await fetch('https://raw.githubusercontent.com/duanxr/PTCG-CHS-Datasets/main/ptcg_chs_infos.json')).json()
if (tc.length < 10000 || chs.collections.length < 100) throw new Error('Las fuentes en chino han cambiado')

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
const addName = (n, d) => { const v = byName.get(bare(n)) || {}; v[d] = (v[d] || 0) + 1; byName.set(bare(n), v) }
for (const c of tc) if (/^\d+$/.test(c.pokedex_number || '') && !/[&＆]/.test(c.name)) addName(c.name, Number(c.pokedex_number))
for (const col of chs.collections) for (const c of col.cards)
  if (/^\d+$/.test(c.details.pokedexCode || '') && !/[&＆]/.test(c.name)) addName(c.name, Number(c.details.pokedexCode))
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
  // Segunda vuelta con nombres más raros: dueños («火箭队的»), formas («起源»), paréntesis, LV.X/BREAK y otros alfabetos
  for (const n of Object.values(c.name)) {
    let b = bare(n).replace(/[<＜\[（(].*?[>＞\]）)]/g, ' ').replace(/\s*(lv\.x|break|prime|legend|star|☆|◇|δ)$/i, '').replace(/\s+/g, ' ').trim()
    b = bare(b)
    const tries = [b, b.replace(/^.+的/, ''), b.replace(/^(起源|origin |邪恶|邪惡|光辉|光輝|暗黑|dark |light |rocket's )/, ''), b.replace(/^.+の/, '')]
    for (const t of tries) { const v = t && byName.get(t); if (v) return [Number(Object.entries(v).sort((x, y) => y[1] - x[1])[0][0])] }
    if (/[\u3040-\u30ff\u4e00-\u9fff]/.test(b)) {
      for (let i = 1; i < b.length - 1; i++) { const v = byName.get(b.slice(i)); if (v) return [Number(Object.entries(v).sort((x, y) => y[1] - x[1])[0][0])] }
    } else {
      const w = b.split(' ')
      for (let k = w.length - 1; k >= 1; k--) { const v = byName.get(w.slice(0, k).join(' ')); if (v) return [Number(Object.entries(v).sort((x, y) => y[1] - x[1])[0][0])] }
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
    sets[sk] ||= { id: set.id, serie, asia, date, cm: set.thirdParty?.cardmarket || 0, en: set.name.en || '', alt: [...new Set(Object.values(set.name).filter(Boolean))],
      name: set.name.es || set.name.en || set.name.ja || set.name['zh-tw'] || Object.values(set.name)[0] }

    const name = c.name.en || c.name.es || c.name.ja || Object.values(c.name)[0]
    let dex = c.category === 'Pokemon' ? (c.dexId || []) : []
    if (!dex.length) { dex = guessDex(c); if (dex.length) guessed++ }
    const products = list => [...new Set([
      c.thirdParty?.[list],
      ...(Array.isArray(c.variants) ? c.variants.map(v => v.thirdParty?.[list]) : []),
    ].filter(Boolean))]
    const localId = path.basename(file, '.ts'), type = (c.types || [])[0] || ''
    dex = [...new Set(dex.map(Math.floor))].filter(d => d >= 1 && d <= 1025) // el origen marca las especies delta como 384.1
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
// ---------- chino ----------
const asiaSets = new Map(Object.entries(sets).filter(([k]) => k.startsWith('a:')).map(([, s]) => [s.id.toLowerCase(), s]))
const asiaCards = new Map(cards.filter(c => c[0].startsWith('a:')).map(c => [c[0].slice(2).toLowerCase() + '|' + num(c[1]), c]))
const zhSeen = new Set()
// Fechas de las expansiones que la base aún no tiene con cartas (p. ej. las chinas de Sol y Luna)
const setDates = new Map()
for (const serie of fs.readdirSync(path.join(db, 'data-asia'), { withFileTypes: true })) {
  if (!serie.isDirectory()) continue
  for (const f of fs.readdirSync(path.join(db, 'data-asia', serie.name))) {
    if (!f.endsWith('.ts')) continue
    let s
    try { s = read(path.join(db, 'data-asia', serie.name, f)) } catch { continue }
    const d = typeof s?.releaseDate === 'string' ? s.releaseDate : Object.values(s?.releaseDate || {}).sort()[0]
    if (s?.id && d) setDates.set(s.id.toLowerCase(), d)
  }
}
// La fuente en chino añade a veces «F» u «out» al código de la expansión
function tcSet(name) {
  const id = name.trim(), short = id.replace(/\s*(F|out)$/, '')
  return !setDates.has(id.toLowerCase()) && setDates.has(short.toLowerCase()) ? short : id
}
function addZh({ lang, setId, setName, date, serie, localId, total, name, pokemon, dex, type, rarity, illu, image }) {
  const key = setId.toLowerCase() + '|' + num(localId)
  if (zhSeen.has(lang + key)) return
  zhSeen.add(lang + key)
  const base = asiaCards.get(key)
  if (base && !base[4].includes('ja')) { // solo existía en chino: se conserva su ficha y se le pone la imagen
    base[11] = image
    if (!base[4].includes(lang)) base[4].push(lang)
    return
  }
  if (base) base[4] = base[4].filter(l => l !== lang)
  const sk = (lang === 'zh-tw' ? 't:' : 'c:') + setId
  sets[sk] ||= { id: setId, serie, asia: 1, date, cm: 0, name: `${setName} [${setId}]` }
  if (pokemon && !dex.length)
    dex = name.split(/[&＆]/).flatMap(part => guessDex({ name: { x: part } }))
  dex = pokemon ? [...new Set(dex.filter(d => d >= 1 && d <= 1025))] : []
  if (pokemon && !dex.length) dex = guessDex({ name: { x: name } })
  rarity ||= base?.[7] || ''
  const official = Number(total) || 0
  const fa = base?.[10] || fullArt({ set: { id: setId, cardCount: { official } }, rarity }, name, localId, date, null)
  dex = dex.filter(d => d >= 1 && d <= 1025)
  cards.push([sk, localId, name, formsOf(name, dex, type, setId, localId), [lang], illu, type, rarity, [], 0, fa, image])
}
const serieOf = id => asiaSets.get(id.toLowerCase())?.serie ||
  (/^(AC|AS|SM)/.test(id) ? 'SM' : /^(SV|CSV|CBB|151)/.test(id) ? 'SV' : /^(S|CS)/.test(id) ? 'S' : 'M')
for (const c of tc) {
  const image = c.img?.match(/card-img\/(tw\w+)\.png/)?.[1]
  if (!c.name || !c.set_name || !c.number) continue
  const setId = tcSet(c.set_name)
  addZh({ lang: 'zh-tw', setId, setName: c.set_full_name || c.set_name,
    date: asiaSets.get(setId.toLowerCase())?.date || setDates.get(setId.toLowerCase()) || '', serie: serieOf(setId),
    localId: String(c.number), total: c.set_total, name: c.name.trim(), pokemon: c.card_type === 'Pokémon',
    dex: (String(c.pokedex_number || '').match(/\d+/g) || []).map(Number), type: c.types?.[0] || '',
    rarity: '', illu: c.author?.[0] || '', image: image ? 'tc:' + image : '' })
}
const SC_TYPE = { 草: 'Grass', 火: 'Fire', 水: 'Water', 雷: 'Lightning', 超: 'Psychic', 斗: 'Fighting', 恶: 'Darkness', 钢: 'Metal', 龙: 'Dragon', 妖: 'Fairy', 无色: 'Colorless' }
const SC_RARITY = { C: 'Common', U: 'Uncommon', R: 'Rare', RR: 'Double rare', RRR: 'Triple Rare', AR: 'Illustration rare',
  SAR: 'Special illustration rare', SR: 'Ultra Rare', UR: 'Hyper rare', HR: 'Hyper rare', S: 'Shiny rare', SSR: 'Shiny Ultra Rare',
  ACE: 'ACE SPEC Rare', CHR: 'Character Rare', CSR: 'Character Super Rare', A: 'Amazing Rare', K: 'Radiant Rare', PR: 'Promo',
  BWR: 'Black White Rare', FUR: 'Futuristic Rare' }
const attr = Object.fromEntries(chs.dict.attribute.map(a => [a.dictCode, SC_TYPE[a.dictValue] || '']))
const marks = c => (String(c.details.rarityText).match(/[★●◆✦✧◇]/g) || []).length
for (const col of chs.collections) {
  if (/Coin$/i.test(col.commodityCode) && chs.collections.some(o => o.commodityCode === col.commodityCode.replace(/_?Coin$/i, 'C'))) continue
  for (const c of [...col.cards].sort((a, b) => marks(a) - marks(b))) { // sin patrón especial primero
    const t = c.details, [number, total] = String(t.collectionNumber || '').split('/')
    if (!number) continue
    const setId = col.commodityCode.trim().replace(/^151C\d$/, '151C') // los sobres de 151 repiten la misma lista
    addZh({ lang: 'zh-cn', setId, setName: col.name.trim(), date: col.salesDate || '', serie: serieOf(setId),
      localId: number.trim(), total, name: c.name.trim(), pokemon: t.cardTypeText === '宝可梦',
      dex: (String(t.pokedexCode || '').match(/\d+/g) || []).map(Number).filter(Boolean), type: attr[t.attribute] || '',
      rarity: SC_RARITY[String(t.rarityText).replace(/[★●◆✦✧◇\s]/g, '')] || '',
      illu: t.illustratorName?.[0] || '', image: 'sc:' + c.image.replace(/^img\/|\.png$/g, '') })
  }
}

// El chino simplificado tiene expansiones propias: se quita la etiqueta de las fichas japonesas
for (const c of cards) if (c[0].startsWith('a:') && c[4].includes('ja')) c[4] = c[4].filter(l => l !== 'zh-cn')

// Duplicados con el mismo código y número (p. ej. Arceus AR1 en dos idiomas): una sola ficha con todos los idiomas
{
  const seen = new Map()
  for (let i = cards.length - 1; i >= 0; i--) {
    const c = cards[i], k = c[0] + '|' + c[1], first = seen.get(k)
    if (!first) { seen.set(k, c); continue }
    // se queda la ficha más antigua de la lista (la última que visitamos al ir hacia atrás)
    for (const l of first[4]) if (!c[4].includes(l)) c[4].push(l)
    for (const x of first[8]) if (!c[8].includes(x)) c[8].push(x)
    c[9] ||= first[9]; c[10] ||= first[10]; c[11] ||= first[11]
    cards.splice(cards.indexOf(first), 1)
    seen.set(k, c)
  }
}
// Pokédex dudoso: si el nombre de una carta casi siempre va con otro número, se corrige (errores de la base, p. ej. un Lapras con el número de Magikarp)
{
  const bareName = n => String(n).replace(/\s*(VMAX|VSTAR|V-UNION|GX|EX|ex|V|BREAK|LV\.X|☆|◇)$/, '').trim().toLowerCase()
  const votes = new Map()
  for (const c of cards) if (c[3].length === 1) { const v = votes.get(bareName(c[2])) || {}; v[c[3][0][0]] = (v[c[3][0][0]] || 0) + 1; votes.set(bareName(c[2]), v) }
  let fixed = 0
  for (const c of cards) {
    if (c[3].length !== 1 || !c[0].startsWith('w:')) continue
    const v = votes.get(bareName(c[2])), tot = Object.values(v).reduce((a, b) => a + b, 0)
    const [top, n] = Object.entries(v).sort((a, b) => b[1] - a[1])[0]
    if (Number(top) !== c[3][0][0] && tot >= 3 && n / tot >= 0.8) { c[3] = formsOf(c[2], [Number(top)], c[6], c[0].slice(2), c[1]); fixed++ }
  }
  console.log('Pokédex corregido en', fixed, 'cartas')
}

const dexNames = Object.fromEntries(Object.entries(names).map(([d, m]) =>
  [d, Object.entries(m).sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0][0]]))
if (cards.length < 20000) throw new Error(`Solo ${cards.length} cartas: algo ha cambiado en la base`)
// Nombres alternativos (otros idiomas, también en letras latinas) para poder buscar expansiones por «cómo se dicen».
// tools/set-aliases.json añade a mano nombres en inglés de expansiones japonesas que no los traen.
const aliasFile = path.join(path.dirname(new URL(import.meta.url).pathname), 'set-aliases.json')
const manual = fs.existsSync(aliasFile) ? json(aliasFile) : {}
const alts = {}
for (const [sk, s] of Object.entries(sets)) alts[sk] = [...(s.alt || []), ...(manual[sk] ? [manual[sk]] : [])]
const twin = sk => (sk[0] === 't' || sk[0] === 'c') && (sets['a:' + sets[sk].id] ? 'a:' + sets[sk].id : sets['w:' + sets[sk].id.toLowerCase()] ? 'w:' + sets[sk].id.toLowerCase() : '')
for (const [sk, s] of Object.entries(sets)) {
  let alt = alts[sk]
  const t = twin(sk) // las chinas comparten código con la japonesa
  if (t) alt = [...alt, sets[t].name, ...alts[t]]
  s.alt = [...new Set(alt)].filter(a => a && a !== s.name).join(' | ')
  if (!s.alt) delete s.alt
}
fs.writeFileSync(out, JSON.stringify({ built: new Date().toISOString().slice(0, 10), sets, dexNames, cards }))
console.log({ guessed, cards: cards.length, sets: Object.keys(sets).length, names: Object.keys(dexNames).length, errors })
