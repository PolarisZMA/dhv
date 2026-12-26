import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { DATA_DIR, ROOT, appendLog } from './config.mjs'

const MODEL_REL = 'local-lab/voiceprint/models/3dspeaker_speech_campplus_sv_zh_en_16k-common_advanced.onnx'
const PROFILE_FILE = path.join(DATA_DIR, 'voiceprint.json')
const DEFAULT_THRESHOLD = 0.32
const MIN_SAMPLES = Math.round(0.35 * 16000)
const MAX_SAMPLES = Math.round(8 * 16000)

let extractor = null
let profile = null
let profileLoaded = false

function loadExtractor() {
  if (extractor) return extractor
  const require = createRequire(import.meta.url)
  const sherpa = require(path.join(ROOT, 'local-lab', 'asr', 'sherpa', 'node_modules', 'sherpa-onnx-node'))
  extractor = new sherpa.SpeakerEmbeddingExtractor({
    model: path.join(ROOT, MODEL_REL),
    numThreads: 2,
    debug: 0,
    provider: 'cpu',
  })
  return extractor
}

function loadProfile() {
  if (profileLoaded) return profile
  profileLoaded = true
  try {
    const j = JSON.parse(fs.readFileSync(PROFILE_FILE, 'utf8'))
    if (j && Array.isArray(j.embeddings) && j.embeddings.length) profile = j
  } catch {}
  return profile
}

function reloadProfile() {
  profileLoaded = false
  profile = null
  return loadProfile()
}

function normalize(v) {
  let n = 0
  for (let i = 0; i < v.length; i++) n += v[i] * v[i]
  n = Math.sqrt(n) || 1
  const out = new Array(v.length)
  for (let i = 0; i < v.length; i++) out[i] = v[i] / n
  return out
}

function cosine(a, b) {
  if (!a || !b || a.length !== b.length) return -1
  let d = 0
  for (let i = 0; i < a.length; i++) d += a[i] * b[i]
  return d
}

export function voiceprintStatus() {
  const p = loadProfile()
  return {
    enrolled: !!(p && p.embeddings && p.embeddings.length),
    count: p?.embeddings?.length || 0,
    threshold: Number(p?.threshold) || DEFAULT_THRESHOLD,
    model: MODEL_REL,
    dim: p?.dim || 192,
    updatedAt: p?.updatedAt || '',
  }
}

export function embedSamples(samples) {
  if (!samples || !samples.length) return null
  let x = samples
  if (x.length > MAX_SAMPLES) x = x.subarray(x.length - MAX_SAMPLES)
  if (x.length < MIN_SAMPLES) return null
  const ex = loadExtractor()
  const st = ex.createStream()
  st.acceptWaveform({ sampleRate: 16000, samples: x })
  if (!ex.isReady(st)) return null
  return normalize(ex.compute(st, false))
}

export function verifyVoiceprint(samples) {
  const p = loadProfile()
  if (!p || !p.embeddings || !p.embeddings.length) return { enrolled: false, ok: true, skipped: true }
  let e = null
  try {
    e = embedSamples(samples)
  } catch (err) {
    return { enrolled: true, ok: true, skipped: true, error: String(err?.message || err) }
  }
  if (!e) return { enrolled: true, ok: true, skipped: true, error: 'audio too short' }
  let best = -1
  for (const ref of p.embeddings) {
    const c = cosine(e, ref)
    if (c > best) best = c
  }
  const threshold = Number(p.threshold) || DEFAULT_THRESHOLD
  return { enrolled: true, ok: best >= threshold, score: Number(best.toFixed(3)), threshold }
}

export function saveVoiceprint(embeddings, { threshold = DEFAULT_THRESHOLD } = {}) {
  const refs = embeddings.filter(Boolean)
  if (!refs.length) throw new Error('没有可用的声纹样本')
  const data = {
    version: 1,
    model: MODEL_REL,
    dim: refs[0].length,
    threshold: Number(threshold) || DEFAULT_THRESHOLD,
    embeddings: refs,
    updatedAt: new Date().toISOString(),
  }
  fs.mkdirSync(DATA_DIR, { recursive: true })
  fs.writeFileSync(PROFILE_FILE, JSON.stringify(data), 'utf8')
  profile = data
  profileLoaded = true
  appendLog(`声纹已保存：${refs.length} 个参考向量（阈值 ${data.threshold}）`)
  return voiceprintStatus()
}

function readWav16k(file) {
  const w = fs.readFileSync(file)
  let off = 12
  let fmt = null
  let data = null
  while (off + 8 <= w.length) {
    const id = w.toString('ascii', off, off + 4)
    const sz = w.readUInt32LE(off + 4)
    if (id === 'fmt ') {
      fmt = { format: w.readUInt16LE(off + 8), ch: w.readUInt16LE(off + 10), sr: w.readUInt32LE(off + 12) }
    } else if (id === 'data') {
      data = w.subarray(off + 8, Math.min(w.length, off + 8 + sz))
      break
    }
    off += 8 + sz + (sz % 2)
  }
  if (!fmt || !data) throw new Error('不是有效的 wav：' + file)
  if (fmt.format !== 1 || fmt.ch !== 1 || fmt.sr !== 16000) throw new Error('需要 16k 单声道 s16le wav：' + file)
  const n = Math.floor(data.length / 2)
  const x = new Float32Array(n)
  for (let i = 0; i < n; i++) x[i] = data.readInt16LE(i * 2) / 32768
  return x
}

function rms(x) {
  let e = 0
  for (let i = 0; i < x.length; i++) e += x[i] * x[i]
  return Math.sqrt(e / Math.max(1, x.length))
}

export function enrollVoiceprintFiles(files, { chunked = true, threshold = DEFAULT_THRESHOLD } = {}) {
  const refs = []
  for (const f of files) {
    const x = readWav16k(f)
    if (!chunked) {
      const e = embedSamples(x)
      if (e) refs.push(e)
      continue
    }
    const win = Math.round(1.8 * 16000)
    const hop = Math.round(0.8 * 16000)
    for (let s = 0; s + win <= x.length; s += hop) {
      const seg = x.subarray(s, s + win)
      if (rms(seg) < 0.012) continue
      const e = embedSamples(seg)
      if (e) refs.push(e)
    }
    if (x.length < win) {
      const e = embedSamples(x)
      if (e) refs.push(e)
    }
  }
  return saveVoiceprint(refs, { threshold })
}

export function enrollVoiceprintFromSamples(list, { threshold = DEFAULT_THRESHOLD } = {}) {
  const refs = []
  for (const s of list) {
    const e = embedSamples(s)
    if (e) refs.push(e)
  }
  return saveVoiceprint(refs, { threshold })
}

export { PROFILE_FILE }
