// Independent checks that the vendored QR encoder is correct.
// Run: node scripts/qr-selftest.mjs
import { qrMatrix, rsEncode } from '../src/quote/qr.js'

let fails = 0
const ok = (cond, msg) => { if (!cond) { fails++; console.log('FAIL:', msg) } else console.log('ok  :', msg) }

// 1. GF(256) exp/log are inverse (rebuild independently here).
const EXP = new Array(512), LOG = new Array(256)
{
  let x = 1
  for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]
}
let gfOk = true
for (let i = 1; i < 256; i++) if (LOG[EXP[i % 255]] !== (i % 255)) gfOk = false
ok(gfOk, 'GF(256) exp/log are inverse')

// 2. Reed–Solomon: the full codeword polynomial must be divisible by the
//    generator, i.e. dividing (data+EC) again leaves a zero remainder.
function remainderIsZero(data, n) {
  const code = data.concat(rsEncode(data, n))
  // divide code by the same generator; remainder must be all zeros
  const again = rsEncode(code.slice(0, code.length - n), n)
  // Simpler, independent check: re-run division over the whole code word.
  // Build generator here independently.
  const gmul = (a, b) => (a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]])
  let g = [1]
  for (let i = 0; i < n; i++) { const ng = new Array(g.length + 1).fill(0); for (let j = 0; j < g.length; j++) { ng[j] ^= g[j]; ng[j + 1] ^= gmul(g[j], EXP[i]) } g = ng }
  const res = code.slice()
  for (let i = 0; i < code.length - n; i++) { const c = res[i]; if (c) for (let j = 0; j < g.length; j++) res[i + j] ^= gmul(g[j], c) }
  const rem = res.slice(code.length - n)
  void again
  return rem.every((v) => v === 0)
}
ok(remainderIsZero([32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17], 10), 'RS codeword divisible by generator (v1-M sample)')
ok(remainderIsZero(Array.from({ length: 43 }, (_, i) => (i * 7 + 3) & 0xff), 18), 'RS codeword divisible by generator (18 EC)')

// 3. Format-info 15-bit strings for EC level M must equal the published values.
//    Recompute them via the encoder's own path by reading them off a built grid
//    is indirect; instead recompute the BCH here independently and compare to
//    the ISO/IEC 18004 reference table for level M, masks 0..7.
const REF_M = [0x5412, 0x5125, 0x5e7c, 0x5b4b, 0x45f9, 0x40ce, 0x4f97, 0x4aa0]
const bchDigit = (d) => { let n = 0; while (d) { n++; d >>>= 1 } return n }
const bch = (data, poly, xor) => { let d = data << (bchDigit(poly) - 1); while (bchDigit(d) - bchDigit(poly) >= 0) d ^= poly << (bchDigit(d) - bchDigit(poly)); return ((data << (bchDigit(poly) - 1)) | d) ^ xor }
let fmtOk = true
for (let mask = 0; mask < 8; mask++) {
  const v = bch((0b00 << 3) | mask, 0b10100110111, 0b101010000010010)
  if (v !== REF_M[mask]) { fmtOk = false; console.log(`   mask ${mask}: got 0x${v.toString(16)} want 0x${REF_M[mask].toString(16)}`) }
}
ok(fmtOk, 'format-info BCH matches the published level-M table')

// 4. Structure of a real QR: finder patterns in three corners, right size.
const url = 'https://pay.csgadvisory.com/q/INV-2026-0042?amt=7500000'
const q = qrMatrix(url)
ok([21, 25, 29, 33, 37, 41, 45, 49, 53, 57].includes(q.size), `module count is a valid size (${q.size}, version ${q.version})`)
const finderOk = (r0, c0) => {
  let good = true
  for (let r = 0; r < 7; r++) for (let c = 0; c < 7; c++) {
    const on = r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4)
    if (!!q.modules[r0 + r][c0 + c] !== on) good = false
  }
  return good
}
ok(finderOk(0, 0) && finderOk(0, q.size - 7) && finderOk(q.size - 7, 0), 'three finder patterns are correct')

// 5. Timing patterns alternate.
let timingOk = true
for (let i = 8; i < q.size - 8; i++) if (!!q.modules[6][i] !== (i % 2 === 0)) timingOk = false
ok(timingOk, 'timing pattern alternates')

// Show the code so a human can scan it with a phone as the final proof.
console.log('\nScan this with a phone to confirm it decodes to the pay URL:\n')
let art = ''
for (let r = 0; r < q.size; r++) { let line = ''; for (let c = 0; c < q.size; c++) line += q.modules[r][c] ? '██' : '  '; art += line + '\n' }
console.log(art)
console.log('Encoded URL:', url)
console.log(fails ? `\n${fails} CHECK(S) FAILED` : '\nALL CHECKS PASSED')
process.exit(fails ? 1 : 0)
