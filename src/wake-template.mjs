export const SR = 16000
export const N_MFCC = 13
const FRAME = 400
const HOP = 160
const FFT_N = 512
const NMEL = 26

let MEL = null
function melFilterbank() {
  if (MEL) return MEL
  const hz2mel = (f) => 2595 * Math.log10(1 + f / 700)
  const mel2hz = (m) => 700 * (10 ** (m / 2595) - 1)
  const mels = []
  for (let i = 0; i < NMEL + 2; i++) mels.push(hz2mel(20) + ((hz2mel(7800) - hz2mel(20)) * i) / (NMEL + 1))
  const hz = mels.map(mel2hz)
  const bins = hz.map((f) => Math.floor(((FFT_N + 1) * f) / SR))
  const fb = []
  for (let i = 0; i < NMEL; i++) {
    const row = new Float32Array(FFT_N / 2 + 1)
    const a = bins[i]
    const b = bins[i + 1]
    const c = bins[i + 2]
    if (b > a) for (let k = a; k < b; k++) row[k] = (k - a) / (b - a + 1e-9)
    if (c > b) for (let k = b; k < c; k++) row[k] = (c - k) / (c - b + 1e-9)
    fb.push(row)
  }
  MEL = fb
  return MEL
}

function fft(re, im) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      let t = re[i]
      re[i] = re[j]
      re[j] = t
      t = im[i]
      im[i] = im[j]
      im[j] = t
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len
    const wr = Math.cos(ang)
    const wi = Math.sin(ang)
    for (let i = 0; i < n; i += len) {
      let cr = 1
      let ci = 0
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k]
        const ui = im[i + k]
        const vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci
        const vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr
        re[i + k] = ur + vr
        im[i + k] = ui + vi
        re[i + k + len / 2] = ur - vr
        im[i + k + len / 2] = ui - vi
        const ncr = cr * wr - ci * wi
        ci = cr * wi + ci * wr
        cr = ncr
      }
    }
  }
}

const HAMMING = (() => {
  const w = new Float32Array(FRAME)
  for (let i = 0; i < FRAME; i++) w[i] = 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (FRAME - 1))
  return w
})()

export function rawMfcc(samples) {
  const x = new Float32Array(samples.length + 1)
  x[0] = samples[0] || 0
  for (let i = 1; i < samples.length; i++) x[i] = samples[i] - 0.97 * samples[i - 1]
  const n = Math.max(1, 1 + Math.floor(Math.max(0, x.length - FRAME) / HOP))
  const fb = melFilterbank()
  const raw = []
  const re = new Float32Array(FFT_N)
  const im = new Float32Array(FFT_N)
  for (let fi = 0; fi < n; fi++) {
    const off = fi * HOP
    re.fill(0)
    im.fill(0)
    for (let i = 0; i < FRAME; i++) {
      const v = x[off + i]
      re[i] = (v === undefined ? 0 : v) * HAMMING[i]
    }
    fft(re, im)

    const pows = new Float32Array(FFT_N / 2 + 1)
    for (let k = 0; k <= FFT_N / 2; k++) pows[k] = re[k] * re[k] + im[k] * im[k]
    const logmel = new Float32Array(NMEL)
    for (let m = 0; m < NMEL; m++) {
      let s = 1e-10
      const row = fb[m]
      for (let k = 0; k <= FFT_N / 2; k++) s += pows[k] * row[k]
      logmel[m] = Math.log(s)
    }
    const c = new Float32Array(N_MFCC)
    for (let k = 0; k < N_MFCC; k++) {
      let s = 0
      for (let m = 0; m < NMEL; m++) s += logmel[m] * Math.cos((Math.PI * (m + 0.5) * k) / NMEL)
      c[k] = s * (k === 0 ? Math.sqrt(1 / NMEL) : Math.sqrt(2 / NMEL))
    }
    raw.push(c)
  }

  const out = []
  for (let t = 0; t < raw.length; t++) {
    const row = new Float32Array(N_MFCC * 2)
    row.set(raw[t], 0)
    if (t >= 2 && t < raw.length - 2) {
      for (let k = 0; k < N_MFCC; k++) row[N_MFCC + k] = (2 * (raw[t + 1][k] - raw[t - 1][k]) + (raw[t + 2][k] - raw[t - 2][k])) / 10
    }
    out.push(row)
  }
  return out
}

function trimFrames(frames, thr = 0.15) {
  if (frames.length < 8) return frames
  const e = frames.map((f) => Math.sqrt(f.reduce((a, v) => a + v * v, 0)))
  const mx = Math.max(...e) || 1
  let a = -1
  let b = -1
  for (let i = 0; i < e.length; i++) {
    if (e[i] / mx > thr) {
      if (a < 0) a = i
      b = i
    }
  }
  if (a < 0) return frames
  return frames.slice(Math.max(0, a - 2), Math.min(frames.length, b + 3))
}

export function trimSamplesTime(x, absThr = 0.004, ratio = 0.08) {
  const hop = 160
  const win = 160
  const n = Math.floor(x.length / hop)
  if (n < 4) return x
  const rms = new Float32Array(n)
  let mx = 0
  for (let i = 0; i < n; i++) {
    let s = 0
    for (let j = 0; j < win; j++) {
      const v = x[i * hop + j] || 0
      s += v * v
    }
    rms[i] = Math.sqrt(s / win)
    if (rms[i] > mx) mx = rms[i]
  }
  if (mx < absThr) return x
  const thr = Math.max(absThr, mx * ratio)
  let a = 0
  let b = n - 1
  while (a < n && rms[a] < thr) a++
  while (b > a && rms[b] < thr) b--
  const s0 = Math.max(0, a * hop - 480)
  const s1 = Math.min(x.length, (b + 1) * hop + 480)
  return x.slice(s0, s1)
}

export function normFeatures(samples) {
  const dim = N_MFCC * 2
  samples = trimSamplesTime(samples)
  let frames = trimFrames(rawMfcc(samples))
  const rows = frames.length
  const mat = []
  if (!rows) return { mat, rows: 0, dim }
  const mean = new Float32Array(dim)
  const std = new Float32Array(dim)
  for (let r = 0; r < rows; r++) for (let k = 0; k < dim; k++) mean[k] += frames[r][k]
  for (let k = 0; k < dim; k++) mean[k] /= rows
  for (let r = 0; r < rows; r++) for (let k = 0; k < dim; k++) std[k] += (frames[r][k] - mean[k]) ** 2
  for (let k = 0; k < dim; k++) std[k] = Math.sqrt(std[k] / rows) + 1e-6
  for (let r = 0; r < rows; r++) {
    const row = new Float32Array(dim)
    for (let k = 0; k < dim; k++) row[k] = (frames[r][k] - mean[k]) / std[k]
    mat.push(row)
  }
  return { mat, rows, dim }
}

export function dtwCos(a, b) {
  const n = a.mat.length
  const m = b.mat.length
  if (!n || !m) return 9
  const dim = a.dim
  const an = a.mat.map((r) => {
    let s = 0
    for (let k = 0; k < dim; k++) s += r[k] * r[k]
    s = Math.sqrt(s) + 1e-6
    const o = new Float32Array(dim)
    for (let k = 0; k < dim; k++) o[k] = r[k] / s
    return o
  })
  const bn = b.mat.map((r) => {
    let s = 0
    for (let k = 0; k < dim; k++) s += r[k] * r[k]
    s = Math.sqrt(s) + 1e-6
    const o = new Float32Array(dim)
    for (let k = 0; k < dim; k++) o[k] = r[k] / s
    return o
  })
  const INF = 1e9
  let prev = new Float32Array(m + 1).fill(INF)
  let cur = new Float32Array(m + 1).fill(INF)
  prev[0] = 0
  for (let i = 1; i <= n; i++) {
    cur[0] = INF
    for (let j = 1; j <= m; j++) {
      let dot = 0
      const x = an[i - 1]
      const y = bn[j - 1]
      for (let k = 0; k < dim; k++) dot += x[k] * y[k]
      const c = 1 - dot
      cur[j] = c + Math.min(prev[j - 1], prev[j], cur[j - 1])
    }
    const t = prev
    prev = cur
    cur = t
  }
  return prev[m] / (n + m)
}

export function segmentSpeech(x, { thrAbs = 0.012, gapS = 0.28, minS = 0.25, maxS = 1.9 } = {}) {
  const hop = 160
  const win = 320
  const n = Math.max(1, Math.floor((x.length - win) / hop) + 1)
  const rms = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    let s = 0
    for (let j = 0; j < win; j++) {
      const v = x[i * hop + j] || 0
      s += v * v
    }
    rms[i] = Math.sqrt(s / win + 1e-12)
  }
  const sorted = Array.from(rms).sort((a, b) => a - b)
  const noise = sorted[Math.floor(sorted.length * 0.2)] || 0
  const thr = Math.max(thrAbs, noise * 3)
  const segs = []
  let i = 0
  while (i < n) {
    if (rms[i] > thr) {
      let j = i
      while (j < n) {
        if (rms[j] <= thr) {
          let k = j
          while (k < n && rms[k] <= thr && (k - j) * 0.01 < gapS) k++
          if (k < n && rms[k] > thr) {
            j = k
            continue
          }
          break
        }
        j++
      }
      const a = Math.max(0, i * hop - Math.floor(0.05 * SR))
      const b = Math.min(x.length, j * hop + Math.floor(0.12 * SR))
      const dur = (b - a) / SR
      if (dur >= minS && dur <= maxS) segs.push(x.slice(a, b))
      i = j + 1
    } else i++
  }
  return segs
}

export function feat(samples) {
  return normFeatures(samples)
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const round3 = (v) => Math.round(v * 1000) / 1000

export function buildProfile(takes, opts = {}) {
  const items = []
  for (const t of takes) {
    if (!t || !t.samples || t.samples.length < SR * 0.2) continue
    const f = feat(t.samples)
    if (f.rows < 6) continue
    items.push({ kind: t.kind || 'la', f, dur: +(t.samples.length / SR).toFixed(2) })
  }
  const targets = items.filter((x) => x.kind !== 'neg')
  const negs = items.filter((x) => x.kind === 'neg')
  if (targets.length < 2) return { ok: false, error: '目标唤醒词样本不足（至少 2 遍）' }

  const loo = []
  for (let i = 0; i < targets.length; i++) {
    let cand = []
    for (let j = 0; j < targets.length; j++) if (j !== i && targets[j].kind === targets[i].kind) cand.push(j)
    if (!cand.length) for (let j = 0; j < targets.length; j++) if (j !== i) cand.push(j)
    let best = 9
    for (const j of cand) best = Math.min(best, dtwCos(targets[i].f, targets[j].f))
    loo.push(round3(best))
  }
  const maxTarget = Math.max(...loo)
  const negD = []

  const maxT = round3(maxTarget)
  if (!opts.force && maxTarget > 0.42) {
    return {
      ok: false,
      error: `这几遍读得差别太大（最不像的一遍 ${maxT}）；每遍 0.6–1.1 秒、短促清楚、同一个词保持同一读法，再读几遍`,
      stats: { targets: targets.length, negs: negs.length, loo, maxTarget: maxT },
    }
  }
  for (const n of negs) {
    let best = 9
    for (const t of targets) best = Math.min(best, dtwCos(n.f, t.f))
    negD.push(round3(best))
  }
  const minNeg = negD.length ? Math.min(...negD) : null
  let threshold
  let warn = ''
  if (minNeg == null) threshold = clamp(maxTarget + 0.09, 0.24, 0.32)
  else if (maxTarget >= minNeg && !opts.force) {

    return {
      ok: false,
      error: `目标样本和日常话分不开（最不像的一遍 ${maxT}，日常话 ${round3(minNeg)}）；读短一点、清楚一点再试，别拖长音`,
      stats: { targets: targets.length, negs: negs.length, loo, negD, maxTarget: maxT, minNeg: round3(minNeg) },
    }
  } else threshold = clamp((maxTarget + minNeg) / 2, 0.24, 0.34)
  threshold = round3(threshold)
  return {
    ok: true,
    version: 1,
    createdAt: new Date().toISOString(),
    threshold,
    stats: {
      targets: targets.length,
      negs: negs.length,
      loo,
      negD,
      maxTarget: round3(maxTarget),
      minNeg: minNeg == null ? null : round3(minNeg),
      warn,
    },
    templates: targets.map((t, i) => ({
      kind: t.kind,
      label: opts.nameLabel || '助手',
      dur: t.dur,
      rows: t.f.rows,
      dim: t.f.dim,
      mfcc: t.f.mat.map((r) => Array.from(r, (v) => Math.round(v * 1000) / 1000)),
    })),
  }
}

export function loadTemplates(profile) {
  if (!profile || !Array.isArray(profile.templates)) return []
  return profile.templates.map((t) => ({
    kind: t.kind || 'la',
    label: t.label || '助手',
    f: { mat: t.mfcc.map((r) => Float32Array.from(r)), rows: t.rows, dim: t.dim || N_MFCC * 2 },
  }))
}

export function matchTemplates(templates, samples) {
  if (!templates || !templates.length) return null
  if (!samples || samples.length < SR * 0.25) return null
  const f = feat(samples)
  if (f.rows < 6) return null
  let best = null
  for (const t of templates) {
    const d = dtwCos(f, t.f)
    if (!best || d < best.dist) best = { dist: +d.toFixed(3), label: t.label, kind: t.kind }
  }
  return best
}
