// A small, self-contained QR Code generator (byte mode, error-correction
// level M, versions 1–10). It takes a URL and gives back a black-and-white
// grid, which the quotation draws as an <img> so a client can scan it to pay.
//
// There is no QR library in the project and none can be added offline, so the
// standard algorithm (ISO/IEC 18004) is written out here. It runs in the
// browser while the quotation is built, next to the rest of the drawing code.
// Everything is worked out from the text alone: no network, no backend.

import { esc } from './model.js'

// ---- Galois field GF(256), used for the error-correction maths -------------
const GF_EXP = new Array(512)
const GF_LOG = new Array(256)
;(() => {
  let x = 1
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x
    GF_LOG[x] = i
    x <<= 1
    if (x & 0x100) x ^= 0x11d // the QR field's reducing polynomial
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255]
})()
const gmul = (a, b) => (a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]])

// The generator polynomial for n error-correction codewords.
function rsGenerator(n) {
  let g = [1]
  for (let i = 0; i < n; i++) {
    const next = new Array(g.length + 1).fill(0)
    for (let j = 0; j < g.length; j++) {
      next[j] ^= g[j]
      next[j + 1] ^= gmul(g[j], GF_EXP[i])
    }
    g = next
  }
  return g
}
// The n error-correction codewords for one block of data codewords.
export function rsEncode(data, n) {
  const gen = rsGenerator(n)
  const res = data.concat(new Array(n).fill(0))
  for (let i = 0; i < data.length; i++) {
    const coef = res[i]
    if (coef !== 0) for (let j = 0; j < gen.length; j++) res[i + j] ^= gmul(gen[j], coef)
  }
  return res.slice(data.length)
}

// ---- level-M block layout for versions 1–10 -------------------------------
// [blocks, total codewords per block, data codewords per block]
const RS_M = {
  1: [[1, 26, 16]],
  2: [[1, 44, 28]],
  3: [[1, 70, 44]],
  4: [[2, 50, 32]],
  5: [[2, 67, 43]],
  6: [[4, 43, 27]],
  7: [[4, 49, 31]],
  8: [[2, 60, 38], [2, 61, 39]],
  9: [[3, 58, 36], [2, 59, 37]],
  10: [[4, 69, 43], [1, 70, 44]],
}
const ALIGN = {
  1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30],
  6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50],
}
const dataCodewords = (v) => RS_M[v].reduce((s, [c, , d]) => s + c * d, 0)
const ecPerBlock = (v) => RS_M[v][0][1] - RS_M[v][0][2]

// ---- bit buffer ------------------------------------------------------------
class Bits {
  constructor() { this.bytes = []; this.len = 0 }
  put(num, length) { for (let i = length - 1; i >= 0; i--) this.bit((num >>> i) & 1) }
  bit(b) {
    const i = this.len >>> 3
    if (this.bytes.length <= i) this.bytes.push(0)
    if (b) this.bytes[i] |= 0x80 >>> (this.len & 7)
    this.len++
  }
}

// ---- BCH codes for the format and version information ---------------------
const bchDigit = (d) => { let n = 0; while (d !== 0) { n++; d >>>= 1 } return n }
function bch(data, poly, xor) {
  let d = data << (bchDigit(poly) - 1)
  while (bchDigit(d) - bchDigit(poly) >= 0) d ^= poly << (bchDigit(d) - bchDigit(poly))
  return ((data << (bchDigit(poly) - 1)) | d) ^ xor
}
const formatInfo = (mask) => bch((0b00 << 3) | mask, 0b101_0011_0111, 0b101_0100_0001_0010) // EC level M = 00
const versionInfo = (v) => bch(v, 0b1_1111_0010_0101, 0)

// ---- the eight masks -------------------------------------------------------
const MASKS = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (r, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
]

// Build the UTF-8 bytes of the text.
const utf8 = (s) => Array.from(new TextEncoder().encode(s))

// Pick the smallest version 1–10 that fits, and lay out the data codewords.
function makeData(bytes) {
  let version = 0
  for (let v = 1; v <= 10; v++) {
    const countBits = v < 10 ? 8 : 16
    const need = Math.ceil((4 + countBits + bytes.length * 8) / 8)
    if (need <= dataCodewords(v)) { version = v; break }
  }
  if (!version) throw new Error('too long for a QR code')

  const countBits = version < 10 ? 8 : 16
  const cap = dataCodewords(version)
  const buf = new Bits()
  buf.put(0b0100, 4) // byte mode
  buf.put(bytes.length, countBits)
  bytes.forEach((b) => buf.put(b, 8))
  // terminator, then pad to whole bytes, then alternating pad codewords
  const totalBits = cap * 8
  for (let i = 0; i < 4 && buf.len < totalBits; i++) buf.bit(0)
  while (buf.len % 8 !== 0) buf.bit(0)
  const data = buf.bytes.slice()
  for (let pad = 0xec; data.length < cap; pad ^= 0xec ^ 0x11) data.push(pad)
  return { version, data }
}

// Split into blocks, add error correction, and interleave as the spec says.
function interleave(version, data) {
  const ecLen = ecPerBlock(version)
  const blocks = []
  let at = 0
  RS_M[version].forEach(([count, , dataLen]) => {
    for (let i = 0; i < count; i++) {
      const d = data.slice(at, at + dataLen)
      at += dataLen
      blocks.push({ d, ec: rsEncode(d, ecLen) })
    }
  })
  const out = []
  const maxData = Math.max(...blocks.map((b) => b.d.length))
  for (let i = 0; i < maxData; i++) blocks.forEach((b) => { if (i < b.d.length) out.push(b.d[i]) })
  for (let i = 0; i < ecLen; i++) blocks.forEach((b) => out.push(b.ec[i]))
  return out
}

// ---- drawing the modules into the grid -------------------------------------
function build(version, codewords, mask) {
  const size = version * 4 + 17
  const m = Array.from({ length: size }, () => new Array(size).fill(null))
  const fn = Array.from({ length: size }, () => new Array(size).fill(false)) // function pattern?
  const set = (r, c, v) => { m[r][c] = v; fn[r][c] = true }

  // finder patterns and their separators
  const finder = (r0, c0) => {
    for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) {
      const rr = r0 + r, cc = c0 + c
      if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue
      const on = r >= 0 && r <= 6 && c >= 0 && c <= 6 &&
        (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4))
      set(rr, cc, on)
    }
  }
  finder(0, 0); finder(0, size - 7); finder(size - 7, 0)

  // timing patterns
  for (let i = 8; i < size - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0) }

  // alignment patterns (skip where they would touch a finder)
  const pos = ALIGN[version]
  pos.forEach((r) => pos.forEach((c) => {
    if (fn[r][c]) return
    for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) {
      const on = Math.max(Math.abs(dr), Math.abs(dc)) !== 1
      set(r + dr, c + dc, on)
    }
  }))

  // dark module
  set(size - 8, 8, true)

  // format information: written now, with the chosen mask, so the data step
  // skips these cells. Placement follows ISO/IEC 18004 exactly.
  const fmt = formatInfo(mask)
  for (let i = 0; i < 15; i++) {
    const b = ((fmt >> i) & 1) === 1
    if (i < 6) set(i, 8, b)
    else if (i < 8) set(i + 1, 8, b)
    else set(size - 15 + i, 8, b)
    if (i < 8) set(8, size - 1 - i, b)
    else if (i < 9) set(8, 15 - i - 1 + 1, b)
    else set(8, 15 - i - 1, b)
  }

  // version information (version 7 and up)
  if (version >= 7) {
    const bitsV = versionInfo(version)
    for (let i = 0; i < 18; i++) {
      const b = ((bitsV >> i) & 1) === 1
      const a = Math.floor(i / 3), bb = i % 3
      set(a, size - 11 + bb, b)
      set(size - 11 + bb, a, b)
    }
  }

  // place the data+EC bits, applying the mask as we go
  let bitIndex = 0
  const total = codewords.length * 8
  const getBit = (i) => i < total && ((codewords[i >> 3] >> (7 - (i & 7))) & 1) === 1
  let up = true
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col-- // skip the timing column
    for (let row = 0; row < size; row++) {
      const r = up ? size - 1 - row : row
      for (let k = 0; k < 2; k++) {
        const c = col - k
        if (fn[r][c]) continue
        let dark = getBit(bitIndex++)
        if (MASKS[mask](r, c)) dark = !dark
        m[r][c] = dark
      }
    }
    up = !up
  }

  return { size, m }
}

// Penalty score for one mask: the lower, the easier to scan.
function penalty(m, size) {
  let score = 0
  const at = (r, c) => (m[r][c] ? 1 : 0)
  // rule 1: runs of five or more of the same colour, in rows and columns
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
    for (const [dr, dc] of [[0, 1], [1, 0]]) {
      if (c + dr * 0 >= 0) { /* noop to keep lints calm */ }
      let run = 1
      while (true) {
        const nr = r + dr * run, nc = c + dc * run
        if (nr >= size || nc >= size || at(nr, nc) !== at(r, c)) break
        run++
      }
      const pr = r - dr, pc = c - dc
      const prevSame = pr >= 0 && pc >= 0 && at(pr, pc) === at(r, c)
      if (!prevSame && run >= 5) score += 3 + (run - 5)
    }
  }
  // rule 2: 2x2 blocks of one colour
  for (let r = 0; r < size - 1; r++) for (let c = 0; c < size - 1; c++) {
    const v = at(r, c)
    if (v === at(r, c + 1) && v === at(r + 1, c) && v === at(r + 1, c + 1)) score += 3
  }
  // rule 3: finder-like 1:1:3:1:1 patterns
  const pat1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0]
  const pat2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1]
  const match = (vals, pat) => pat.every((p, i) => (vals[i] ? 1 : 0) === p)
  for (let r = 0; r < size; r++) for (let c = 0; c <= size - 11; c++) {
    const rowv = [], colv = []
    for (let i = 0; i < 11; i++) { rowv.push(m[r][c + i]); colv.push(m[c + i][r]) }
    if (match(rowv, pat1) || match(rowv, pat2)) score += 40
    if (match(colv, pat1) || match(colv, pat2)) score += 40
  }
  // rule 4: overall balance of dark and light
  let dark = 0
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (m[r][c]) dark++
  const ratio = (dark * 100) / (size * size)
  score += Math.floor(Math.abs(ratio - 50) / 5) * 10
  return score
}

// Build the grid for some text, choosing the mask that scans best.
export function qrMatrix(text) {
  const { version, data } = makeData(utf8(text))
  const codewords = interleave(version, data)
  let best = null
  for (let mask = 0; mask < 8; mask++) {
    const g = build(version, codewords, mask)
    const p = penalty(g.m, g.size)
    if (!best || p < best.p) best = { ...g, p, mask }
  }
  return { size: best.size, modules: best.m, version, mask: best.mask }
}

// ---- turning the grid into a picture the quotation can show ----------------
// A crisp SVG: one black rectangle per run of dark modules in a row, plus a
// white "quiet zone" border so readers can find the edges.
export function qrSvg(text, { scale = 4, margin = 4, dark = '#111827' } = {}) {
  const { size, modules } = qrMatrix(text)
  const dim = (size + margin * 2) * scale
  let rects = ''
  for (let r = 0; r < size; r++) {
    let c = 0
    while (c < size) {
      if (!modules[r][c]) { c++; continue }
      let run = 1
      while (c + run < size && modules[r][c + run]) run++
      rects += `<rect x="${(c + margin) * scale}" y="${(r + margin) * scale}" width="${run * scale}" height="${scale}"/>`
      c += run
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${dim}" height="${dim}" viewBox="0 0 ${dim} ${dim}" shape-rendering="crispEdges"><rect width="${dim}" height="${dim}" fill="#ffffff"/><g fill="${dark}">${rects}</g></svg>`
}

// The SVG as a data URI, ready to drop into an <img src="…">.
export function qrDataUri(text, opts) {
  const svg = qrSvg(text, opts)
  // encodeURIComponent keeps it readable and avoids base64 size blow-up.
  return 'data:image/svg+xml,' + encodeURIComponent(svg).replace(/'/g, '%27').replace(/\(/g, '%28').replace(/\)/g, '%29')
}

// A ready-made <img> for the quotation. alt text is escaped for safety.
export function qrImg(text, { px = 120, alt = 'Scan to pay', dark = '#111827' } = {}) {
  const src = qrDataUri(text, { scale: 4, margin: 4, dark })
  return `<img src="${src}" width="${px}" height="${px}" alt="${esc(alt)}" style="display:block;width:${px}px;height:${px}px;border:0;image-rendering:pixelated">`
}
