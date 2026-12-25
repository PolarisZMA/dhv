import fs from 'node:fs'
import path from 'node:path'
import { rawMfcc, trimSamplesTime } from './wake-template.mjs'

const SR = 16000

function readWav16(file) {
  try {
    const b = fs.readFileSync(file)
    if (b.toString('ascii', 0, 4) !== 'RIFF') return null
    let off = 12
    let fmt = null
    let data = null
    while (off + 8 <= b.length) {
      const id = b.toString('ascii', off, off + 4)
      const size = b.readUInt32LE(off + 4)
      if (id === 'fmt ') fmt = { ch: b.readUInt16LE(off + 10), sr: b.readUInt32LE(off + 12), bits: b.readUInt16LE(off + 22) }
      if (id === 'data') {
        data = b.subarray(off + 8, off + 8 + size)
        break
      }
      off += 8 + size + (size % 2)
    }
    if (!fmt || !data || fmt.sr !== SR || fmt.bits !== 16) return null
    const n = Math.floor(data.length / 2)
    if (fmt.ch > 1) {
      const m = Math.floor(n / fmt.ch)
      const y = new Float32Array(m)
      for (let i = 0; i < m; i++) y[i] = data.readInt16LE(i * fmt.ch * 2) / 32768
      return y
    }
    const x = new Float32Array(n)
    for (let i = 0; i < n; i++) x[i] = data.readInt16LE(i * 2) / 32768
    return x
  } catch {
    return null
  }
}

export function speakerVector(samples) {
  try {
    if (!samples || samples.length < 0.25 * SR) return null
    const s = trimSamplesTime(samples)
    const fr = rawMfcc(s)
    if (fr.length < 6) return null
    const m = new Float32Array(13)
    for (const f of fr) for (let k = 1; k < 13; k++) m[k] += f[k]
    for (let k = 1; k < 13; k++) m[k] /= fr.length
    let n = 0
    for (let k = 1; k < 13; k++) n += m[k] * m[k]
    n = Math.sqrt(n) + 1e-9
    for (let k = 1; k < 13; k++) m[k] /= n
    return m
  } catch {
    return null
  }
}

function cosine(a, b) {
  let s = 0
  for (let k = 1; k < 13; k++) s += a[k] * b[k]
  return s
}

function meanVec(vecs) {
  const m = new Float32Array(13)
  for (const v of vecs) for (let k = 1; k < 13; k++) m[k] += v[k]
  for (let k = 1; k < 13; k++) m[k] /= vecs.length
  let n = 0
  for (let k = 1; k < 13; k++) n += m[k] * m[k]
  n = Math.sqrt(n) + 1e-9
  for (let k = 1; k < 13; k++) m[k] /= n
  return m
}

export function buildSpeakerProfile(enrollRoot) {
  try {
    if (!enrollRoot || !fs.existsSync(enrollRoot)) return { ok: false, vec: null, count: 0, dir: '' }
    const dirs = fs
      .readdirSync(enrollRoot)
      .filter((d) => {
        try {
          return fs.statSync(path.join(enrollRoot, d)).isDirectory()
        } catch {
          return false
        }
      })
      .sort()
      .reverse()
    for (const d of dirs.slice(0, 4)) {
      const dd = path.join(enrollRoot, d)
      const vecs = []
      for (const f of fs.readdirSync(dd)) {
        if (!/\.wav$/i.test(f)) continue
        const x = readWav16(path.join(dd, f))
        if (!x || x.length < 0.35 * SR) continue
        const v = speakerVector(x)
        if (v) vecs.push(v)
      }
      if (vecs.length < 3) continue

      let keep = vecs.slice()
      for (let it = 0; it < 3; it++) {
        const p = meanVec(keep)
        const nk = keep.filter((v) => cosine(p, v) >= 0.35)
        if (nk.length < 3 || nk.length === keep.length) break
        keep = nk
      }
      const p = meanVec(keep)
      return { ok: true, vec: p, count: keep.length, total: vecs.length, dir: d }
    }
    return { ok: false, vec: null, count: 0, dir: '' }
  } catch (e) {
    return { ok: false, vec: null, count: 0, dir: '', error: String(e?.message || e) }
  }
}

export function scoreSpeaker(profile, samples) {
  try {
    if (!profile || !profile.ok || !profile.vec) return null
    const v = speakerVector(samples)
    if (!v) return null
    return cosine(profile.vec, v)
  } catch {
    return null
  }
}
