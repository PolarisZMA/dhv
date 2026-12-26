import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { ROOT, DATA_DIR, appendLog } from './config.mjs'
import { matchTemplates, loadTemplates, buildProfile, trimSamplesTime } from './wake-template.mjs'
import { verifyVoiceprint, voiceprintStatus } from './voiceprint.mjs'

const DEFAULTS = {
  modelDir: 'local-lab/wake/kws-zh-en',
  zhKeywords: 'keywords-zh.txt',
  enKeywords: 'keywords-en.txt',
  keywordsScore: 1.5,
  keywordsThreshold: 0.25,
  kwsEnabled: true,
  numThreads: 2,
  cooldownMs: 1200,
  profileFile: 'wake-profile.json',
}

let spZ = null
let spE = null
let stZ = null
let stE = null
let cb = null
let onSegment = null
let asrBusy = false

let leadOnly = false
export function setWakeLeadOnly(v) { leadOnly = !!v }

let extraNames = []

export function setWakeExtraNames(names = []) {
  const out = []
  for (const n of Array.isArray(names) ? names : [names]) {
    const s = String(n || '').trim()
    if (s && !out.includes(s)) out.push(s)
  }
  extraNames = out.slice(0, 4)
}
const escRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
function pickName(hit) {
  const h = String(hit || '').toLowerCase()
  return extraNames.find((n) => n.toLowerCase() === h) || String(hit || '')
}

export function matchWakeText(text) {
  const raw = String(text || '').trim()
  if (!raw) return ''
  const p = raw
    .replace(/[，,。.!！?？、…~～\s]+/g, '')
    .replace(/^(哎|诶|喂|嗯|啊|哦|噢|那个|就是|这|那)+/, '')
  const TASK = '帮我|帮|查|打开|搜|播放|提醒|写|发|买|订|告诉|问|找|切|调|继续|开始|做|弄|改|删|加|设|记得|顺便'
  const AFTER = `${TASK}|你|我|今天|明天|现在|这|那|什么|怎么|为什么|哪|几|能不能|可不可以|有没有|是不是|能|可以|要|想|好|行|嗯|哦|对|来|安|昂|呀|啊|吧|呢|哈|嘛|咯|喽`

  const JING = '小鲸鱼|小京鱼|小静鱼|小鲸魚|鲸鲸|鲸京|京京|晶晶|静静|精精|兢兢'
  const bareJing = new RegExp(`^(${JING})(啊|呀|吧|呢|哦|哈|嘛|咯|喽|我|你|和|安|昂|莱){0,2}$`, 'i').exec(p)
  if (bareJing) return /小鲸鱼|小京鱼|小静鱼|小鲸魚/.test(bareJing[1]) ? '小鲸鱼' : '鲸鲸'

  if (extraNames.length) {
    const alt = extraNames.map(escRe).join('|')
    const bare = new RegExp(`^(${alt})(啊|呀|吧|呢|哦|哈|嘛|咯|喽|我|你){0,2}$`, 'i').exec(p)
    if (bare) return pickName(bare[1])
    const lead = new RegExp(`^(${alt})(?:${AFTER})`, 'i').exec(p)
    if (lead) return pickName(lead[1])
    if (!leadOnly) {
      const any = new RegExp(`(${alt})`, 'i').exec(p)
      if (any) return pickName(any[1])
    }
  }

  const jingLead = new RegExp(`^(${JING})(?:${AFTER})`, 'i').exec(p)
  if (jingLead) return /小鲸鱼|小京鱼|小静鱼|小鲸魚/.test(jingLead[1]) ? '小鲸鱼' : '鲸鲸'
  if (!leadOnly) {
    const anyJ = new RegExp(`(${JING})`, 'i').exec(p)
    if (anyJ) return /小鲸鱼|小京鱼|小静鱼|小鲸魚/.test(anyJ[1]) ? '小鲸鱼' : '鲸鲸'
  }
  return ''
}

function normalizeForAsr(x, target = 0.07) {
  let e = 0
  let peak = 0
  for (let i = 0; i < x.length; i++) {
    e += x[i] * x[i]
    const a = Math.abs(x[i])
    if (a > peak) peak = a
  }
  const rms = Math.sqrt(e / Math.max(1, x.length))
  if (rms < 1e-4) return x
  let gain = Math.min(10, target / rms)
  if (peak > 1e-4) gain = Math.min(gain, 0.95 / peak)
  if (gain <= 1.05) return x
  const out = new Float32Array(x.length)
  for (let i = 0; i < x.length; i++) out[i] = Math.max(-1, Math.min(1, x[i] * gain))
  return out
}
let cooldownUntil = 0
let cooldownMs = 1200
let hits = 0
let lastHit = null
let loaded = false
let profilePath = ''
let profile = null
let templates = []
let threshold = 0

const PREROLL_N = Math.floor(16000 * 0.35)
const preBuf = new Float32Array(PREROLL_N)
let prePos = 0
let preFilled = 0
let tplSpeech = false
let tplSeg = []
let tplSegLen = 0
let tplSilence = 0
let tplNoise = 0.004

function resetTpl() {
  tplSpeech = false
  tplSeg = []
  tplSegLen = 0
  tplSilence = 0
  prePos = 0
  preFilled = 0
}
function prePush(arr) {
  for (let i = 0; i < arr.length; i++) {
    preBuf[prePos] = arr[i]
    prePos = (prePos + 1) % PREROLL_N
    if (preFilled < PREROLL_N) preFilled++
  }
}
function preCopy() {
  const out = new Float32Array(preFilled)
  for (let i = 0; i < preFilled; i++) out[i] = preBuf[(prePos - preFilled + i + PREROLL_N) % PREROLL_N]
  return out
}

export function wakeOpts(cfg = {}) {
  const o = { ...DEFAULTS, ...(cfg.wake || {}) }
  if (cfg.wakeKwsEnabled === false) o.kwsEnabled = false
  return o
}

function modelFiles(dir) {
  const pick = (re) => {
    const hits = fs.readdirSync(dir).filter((f) => re.test(f))
    hits.sort()
    return hits.length ? path.join(dir, hits[0]) : ''
  }
  return {
    encoder: pick(/^encoder.*\.int8\.onnx$/i) || pick(/^encoder.*\.onnx$/i),
    decoder: pick(/^decoder.*\.onnx$/i),
    joiner: pick(/^joiner.*\.int8\.onnx$/i) || pick(/^joiner.*\.onnx$/i),
    tokens: path.join(dir, 'tokens.txt'),
  }
}

export function reloadProfile() {
  try {
    if (!profilePath) {
      const o = wakeOpts({})
      profilePath = path.isAbsolute(o.profileFile) ? o.profileFile : path.join(DATA_DIR, o.profileFile)
    }
    if (!fs.existsSync(profilePath)) {
      profile = null
      templates = []
      threshold = 0
      return { ok: false, empty: true }
    }
    const json = JSON.parse(fs.readFileSync(profilePath, 'utf8'))
    if (!json || !Array.isArray(json.templates) || !json.templates.length) {
      profile = null
      templates = []
      threshold = 0
      return { ok: false, empty: true }
    }
    profile = json
    templates = loadTemplates(json)
    threshold = Number(json.threshold) || 0.3
    appendLog(`个人唤醒模板已载入：${templates.length} 个（阈值 ${threshold}）`)
    return { ok: true, templates: templates.length, threshold }
  } catch (e) {
    appendLog('载入个人唤醒模板失败：' + String(e?.message || e))
    profile = null
    templates = []
    threshold = 0
    return { ok: false, error: String(e?.message || e) }
  }
}

export function profileInfo() {
  return { path: profilePath, loaded: !!profile, templates: templates.length, threshold, stats: profile?.stats || null }
}

export function buildProfileFromTakes(takes, opts = {}) {
  return buildProfile(takes, opts)
}

export function initWake(cfg, onWake, extra = {}) {
  if (loaded) {
    cb = onWake
    onSegment = typeof extra?.onSegment === 'function' ? extra.onSegment : onSegment
    return { ok: true, already: true }
  }
  try {
    const o = wakeOpts(cfg)
    leadOnly = cfg && cfg.wakeRequireLead === true
    cooldownMs = Number(o.cooldownMs) || 1200
    profilePath = path.isAbsolute(o.profileFile) ? o.profileFile : path.join(DATA_DIR, o.profileFile)
    if (o.kwsEnabled === false) {
      spZ = null
      spE = null
      stZ = null
      stE = null
      cb = onWake
      onSegment = typeof extra?.onSegment === 'function' ? extra.onSegment : null
      loaded = true
      reloadProfile()
      appendLog('唤醒词就绪：模板唤醒（未启用固定 KWS 唤醒词）' + (profile ? ` + 个人模板 ${templates.length} 个（阈值 ${threshold}）` : '（暂无个人模板）')); { const vs = voiceprintStatus(); appendLog('声纹门：' + (vs.enrolled ? `已录入 ${vs.count} 个参考向量（阈值 ${vs.threshold}）` : '未录入（暂不启用）')) }
      return { ok: true }
    }
    const dir = path.isAbsolute(o.modelDir) ? o.modelDir : path.join(ROOT, o.modelDir)
    if (!fs.existsSync(dir)) return { ok: false, error: '唤醒模型目录不存在：' + dir }
    const mf = modelFiles(dir)
    for (const [k, f] of Object.entries(mf)) if (!f || !fs.existsSync(f)) return { ok: false, error: `唤醒模型缺文件：${k}（${dir}）` }
    const require = createRequire(import.meta.url)
    const sherpa = require(path.join(ROOT, 'local-lab', 'asr', 'sherpa', 'node_modules', 'sherpa-onnx-node'))
    const mk = (kwFile, thresholdOverride) => {
      const kf = path.join(dir, kwFile)
      if (!fs.existsSync(kf)) throw new Error('关键词文件不存在：' + kf)
      return new sherpa.KeywordSpotter({
        featConfig: { sampleRate: 16000, featureDim: 80 },
        modelConfig: {
          transducer: { encoder: mf.encoder, decoder: mf.decoder, joiner: mf.joiner },
          tokens: mf.tokens,
          numThreads: Number(o.numThreads) || 2,
          provider: 'cpu',
          debug: 0,
        },
        keywordsFile: kf,
        keywordsScore: Number(o.keywordsScore) || 1.5,
        keywordsThreshold: Number(thresholdOverride ?? o.keywordsThreshold) || 0.25,
        numTrailingBlanks: 1,
        maxActivePaths: 4,
      })
    }
    spZ = mk(o.zhKeywords)
    stZ = spZ.createStream()
    const enKw = path.join(dir, o.enKeywords)
    const enHas = fs.existsSync(enKw) && fs.readFileSync(enKw, 'utf8').split(/\r?\n/).some((l) => l.trim() && !l.trim().startsWith('#'))
    if (enHas) {
      spE = mk(o.enKeywords, 0.15)
      stE = spE.createStream()
    } else {
      spE = null
      stE = null
    }
    cb = onWake
    onSegment = typeof extra?.onSegment === 'function' ? extra.onSegment : null
    loaded = true
    reloadProfile()
    appendLog(`唤醒词就绪：KWS 中文=${o.zhKeywords}${spE ? ' 英文=' + o.enKeywords : ''}（${path.basename(dir)}）` + (profile ? ` + 个人模板 ${templates.length} 个（阈值 ${threshold}）` : '（暂无个人模板）')); { const vs = voiceprintStatus(); appendLog('声纹门：' + (vs.enrolled ? `已录入 ${vs.count} 个参考向量（阈值 ${vs.threshold}）` : '未录入（暂不启用）')) }
    return { ok: true }
  } catch (e) {
    appendLog('唤醒词初始化失败：' + String(e?.stack || e?.message || e).slice(0, 400))
    return { ok: false, error: String(e?.message || e) }
  }
}

export function wakeStatus() {
  return { loaded, hits, lastHit, profile: profileInfo() }
}

function resetKws() {
  try {
    spZ && stZ && spZ.reset(stZ)
  } catch {}
  try {
    spE && stE && spE.reset(stE)
  } catch {}
}

export function triggerWake(keyword = '助手', source = 'asr') {
  if (!loaded) return false
  if (Date.now() < cooldownUntil) return false
  fire(keyword, source)
  return true
}

function fire(keyword, source) {
  const now = Date.now()
  cooldownUntil = now + cooldownMs
  resetKws()
  resetTpl()
  hits++
  lastHit = { keyword, at: now, source }
  appendLog(`唤醒词命中："${keyword}"（${source === 'personal' ? '个人模板' : source === 'asr' ? '云端复核' : 'KWS'}）`)
  if (cb) {
    try {
      cb({ keyword, at: now, source })
    } catch (e) {
      appendLog('唤醒回调失败：' + String(e?.message || e))
    }
  }
}

let suppressed = false

function kwsRecent(sec = 1.4) {
  const n = Math.min(kwsRingFilled, Math.round(16000 * sec))
  if (n < 1600) return new Float32Array(0)
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) out[i] = kwsRing[(kwsRingPos - n + i + KWS_RING_N * 2) % KWS_RING_N]
  return out
}

function medianF0(samples) {
  try {
    const sr = 16000
    const N = 1024
    const f0s = []
    for (let s = 0; s + N <= samples.length; s += 512) {
      const x = new Float32Array(N)
      let mean = 0
      for (let i = 0; i < N; i++) {
        x[i] = samples[s + i]
        mean += x[i]
      }
      mean /= N
      let en = 0
      for (let i = 0; i < N; i++) {
        x[i] -= mean
        en += x[i] * x[i]
      }
      if (Math.sqrt(en / N) < 0.012) continue
      let best = 0
      let bl = 0
      const lagMin = Math.floor(sr / 350)
      const lagMax = Math.floor(sr / 70)
      for (let lag = lagMin; lag <= lagMax; lag++) {
        let sc = 0
        let e1 = 0
        for (let i = 0; i < N - lag; i++) {
          sc += x[i] * x[i + lag]
          e1 += x[i + lag] * x[i + lag]
        }
        if (e1 <= 0) continue
        const r = sc / Math.sqrt(en * e1 + 1e-9)
        if (r > best) {
          best = r
          bl = lag
        }
      }
      if (best > 0.45 && bl) f0s.push(sr / bl)
    }
    if (f0s.length < 2) return null
    f0s.sort((a, b) => a - b)
    return f0s[Math.floor(f0s.length / 2)]
  } catch {
    return null
  }
}
function isMalePitch(samples) {
  const f = medianF0(samples)
  return f != null && f >= 75 && f <= 190
}

const KWS_RING_N = 16000 * 3
const kwsRing = new Float32Array(KWS_RING_N)
let kwsRingPos = 0
let kwsRingFilled = 0

function verifyHit(keyword, tag = 'KWS') {
  const kw = String(keyword || '')
  if (!kw) return
  const fallbackSource = tag === '个人模板' ? 'personal' : 'kws'
  if (!onSegment) {
    fire(kw, fallbackSource)
    return
  }
  if (asrBusy) {
    appendLog(`${tag}命中「${kw}」→ 复核忙，稍后重试`)
    setTimeout(() => { if (Date.now() >= cooldownUntil) verifyHit(kw, tag) }, 350)
    return
  }
  const n = Math.min(kwsRingFilled, Math.round(16000 * 1.6))
  if (n < 16000 * 0.3) {
    fire(kw, fallbackSource)
    return
  }
  const raw = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const idx = (kwsRingPos - n + i + KWS_RING_N * 2) % KWS_RING_N
    raw[i] = kwsRing[idx]
  }
  const seg = normalizeForAsr(trimSamplesTime(raw, 0.004, 0.06))
  try {
    const vp = verifyVoiceprint(seg)
    if (vp.enrolled && !vp.skipped) {
      if (!vp.ok) {
        appendLog(`${tag}声纹未通过（cos=${vp.score} < ${vp.threshold}）→ 不唤醒`)
        return
      }
      appendLog(`${tag}声纹通过（cos=${vp.score} ≥ ${vp.threshold}）`)
    }
  } catch (e) {
    appendLog('声纹检查失败（放行）：' + String(e?.message || e))
  }
  const dur = seg.length / 16000
  asrBusy = true
  appendLog(`${tag}命中「${kw}」→ ASR 复核（${dur.toFixed(2)}s）`)
  Promise.resolve()
    .then(() => onSegment(seg, { dur, dist: null }))
    .then((text) => {
      const t = String(text || '').trim()
      const stripped = t.replace(/[，,。.!！?？、…~～\s]+/g, '').replace(/^(哎|诶|喂|嗯|啊|哦|噢|那个|就是|这|那)+/, '')
      const tailHit = kw ? (leadOnly ? (stripped.toLowerCase().startsWith(kw.toLowerCase()) ? kw : '') : (t.toLowerCase().includes(kw.toLowerCase()) ? kw : '')) : ''
      const hit = matchWakeText(t) || tailHit
      if (hit) {
        appendLog(`${tag}复核命中原文："${t.slice(0, 30)}" → ${hit}`)
        if (Date.now() >= cooldownUntil) fire(hit, 'asr')
      } else {
        appendLog(`${tag}复核未命中：${t ? '"' + t.slice(0, 40) + '"' : '（空）'}（${tag}以为=${kw}）`)
      }
    })
    .catch((e) => appendLog(`${tag}复核失败：` + String(e?.message || e)))
    .finally(() => {
      asrBusy = false
    })
}

export function setWakeSuppressed(v, why = '') {
  suppressed = !!v
  if (suppressed) appendLog('唤醒监听暂停（' + (why || '前台不是桌面/浏览器') + '）')
  else appendLog('唤醒监听恢复')
}

export function feedWake(samples) {
  if (suppressed) return
  if (!loaded || !samples || !samples.length) return
  const now = Date.now()
  if (now < cooldownUntil) return
  try {

    for (let i = 0; i < samples.length; i++) {
      kwsRing[kwsRingPos] = samples[i]
      kwsRingPos = (kwsRingPos + 1) % KWS_RING_N
      if (kwsRingFilled < KWS_RING_N) kwsRingFilled++
    }

    for (const [sp, st] of [[spZ, stZ], [spE, stE]].filter(([a, b]) => a && b)) {
      st.acceptWaveform({ sampleRate: 16000, samples })
      while (sp.isReady(st)) {
        sp.decode(st)
        const r = sp.getResult(st)
        if (r && r.keyword) {

          const k = String(r.keyword || '')
          verifyHit(k, 'KWS')
          return
        }
      }
    }
    if (!templates.length) return
    let e = 0
    for (let i = 0; i < samples.length; i++) e += samples[i] * samples[i]
    const rms = Math.sqrt(e / samples.length + 1e-12)
    const dur = samples.length / 16000
    if (!tplSpeech) {
      tplNoise = tplNoise * 0.97 + rms * 0.03

      if (rms > Math.max(0.007, tplNoise * 2.4)) {
        tplSpeech = true
        tplSeg = [preCopy(), samples]
        tplSegLen = tplSeg[0].length + samples.length
        tplSilence = 0
      } else prePush(samples)
    } else {
      tplSeg.push(samples)
      tplSegLen += samples.length
      if (rms < Math.max(0.005, tplNoise * 2.0)) tplSilence += dur
      else tplSilence = 0

      if (tplSilence >= 0.4 || tplSegLen >= 2.8 * 16000) {
        const parts = tplSeg
        const seg = new Float32Array(tplSegLen)
        let off = 0
        for (const p of parts) {
          seg.set(p, off)
          off += p.length
        }
        resetTpl()
        if (seg.length >= 0.3 * 16000 && seg.length <= 2.8 * 16000) {
          const segS = seg.length / 16000

          const m = matchTemplates(templates, seg)
          if (process.env.DHV_WAKE_TPL_DEBUG === '1') appendLog(`模板段：${segS.toFixed(2)}s 匹配=${JSON.stringify(m)} 阈值=${threshold}`)

          const effThr = 0.42
          const male = isMalePitch(seg)
          const f0 = medianF0(seg)

          const kwsMode = !!(spZ && spE)
          const pass = m && m.dist <= (kwsMode ? 0.30 : 0.55) && (male || f0 == null)
          if (pass) {
            try {
              const vp = verifyVoiceprint(seg)
              if (vp.enrolled && !vp.skipped && !vp.ok) {
                appendLog(`个人模板声纹未通过（cos=${vp.score} < ${vp.threshold}）→ 不唤醒`)
                return
              }
            } catch (e) {
              appendLog('声纹检查失败（放行）：' + String(e?.message || e))
            }
            if (m.dist > 0.30) {
              appendLog(`个人模板候选：dist=${m.dist.toFixed(2)}（${f0 == null ? '?' : f0.toFixed(0)}Hz）→ ASR 复核${leadOnly ? '（要求名字在句首）' : ''}`)
              verifyHit(m.label, '个人模板')
              return
            }
            if (m.dist <= 0.30) appendLog(`个人模板强匹配：dist=${m.dist.toFixed(2)}（${f0 == null ? '?' : f0.toFixed(0)}Hz）→ 直接唤醒`)
            if (m.dist > threshold) appendLog(`个人模板放宽命中：dist=${m.dist.toFixed(2)} ≤ ${effThr}（${f0 == null ? '?' : f0.toFixed(0)}Hz）→ ${m.label}`)
            fire(m.label, 'personal')
            return
          }
          if (m && m.dist <= 0.72) appendLog(`模板未命中：${m.label} dist=${m.dist.toFixed(2)}（${f0 == null ? '?' : f0.toFixed(0)}Hz${male ? ' 男声' : ''}）→ 不唤醒`)
        } else if (process.env.DHV_WAKE_TPL_DEBUG === '1') {
          appendLog(`模板段长度不合适：${(seg.length / 16000).toFixed(2)}s`)
        }
      }
    }
  } catch (e) {
    appendLog('唤醒解码异常：' + String(e?.message || e))
  }
}
