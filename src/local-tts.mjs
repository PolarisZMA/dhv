import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { TMP_DIR, LOG_DIR, ROOT, appendLog } from './config.mjs'

const DEFAULTS = {
  engine: 'index-tts',
  url: 'http://127.0.0.1:7788',
  speed: 0.82,
  timeoutSec: 120,
  autoStart: true,
  startTimeoutMs: 80000,
  python: path.join(ROOT, 'local-lab', 'tts', '.venv', 'Scripts', 'python.exe'),
  server: path.join(ROOT, 'local-lab', 'tts', 'say-server.py'),
  cwd: path.join(ROOT, 'local-lab', 'tts'),
  args: ['--port', '7788', '--speed', '0.82'],
  env: { USE_MODELSCOPE: 'true' },
  log: '',
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export function localTtsOpts(cfg = {}) {
  const o = { ...DEFAULTS, ...(cfg.localTts || {}) }
  o.url = String(o.url || DEFAULTS.url).replace(/\/$/, '')
  return o
}

export async function ttsHealth(cfg) {
  const o = localTtsOpts(cfg)
  const r = await fetch(`${o.url}/health`, { signal: AbortSignal.timeout(2000) })
  if (!r.ok) throw new Error('health HTTP ' + r.status)
  return await r.json()
}

export async function ensureLocalTts(cfg, { log = true } = {}) {
  const o = localTtsOpts(cfg)
  try {
    const h = await ttsHealth(cfg)
    if (h?.ready) return { ok: true, ready: true, already: true }
  } catch {

  }
  if (!o.autoStart) return { ok: false, error: '本地 TTS 没在跑，且 localTts.autoStart=false' }
  if (!fs.existsSync(o.python) || !fs.existsSync(o.server)) return { ok: false, error: '本地 TTS 的 python/server 路径不对：' + o.python }
  fs.mkdirSync(LOG_DIR, { recursive: true })
  const logFile = o.log || path.join(LOG_DIR, 'local-tts.log')
  let fd = 'ignore'
  try {
    fd = fs.openSync(logFile, 'a')
  } catch {}

  const spawnArgs = [o.server, ...(o.args || [])]
  if (o.f5Ref && !spawnArgs.includes('--ref')) spawnArgs.push('--ref', String(o.f5Ref))
  if (o.f5RefText && !spawnArgs.includes('--ref-text')) spawnArgs.push('--ref-text', String(o.f5RefText))
  const child = spawn(o.python, spawnArgs, {
    cwd: o.cwd || undefined,
    env: { ...process.env, ...(o.env || {}) },
    detached: true,
    stdio: ['ignore', fd, fd],
    windowsHide: true,
  })
  child.unref()
  try {
    if (typeof fd === 'number') fs.closeSync(fd)
  } catch {}
  if (log) appendLog(`本地 TTS 启动中：${o.engine} ${o.url}`)
  const t0 = Date.now()
  while (Date.now() - t0 < o.startTimeoutMs) {
    await sleep(1500)
    try {
      const h = await ttsHealth(cfg)
      if (h?.ready) {
        appendLog(`本地 TTS 就绪（${Math.round((Date.now() - t0) / 1000)}s，engine=${o.engine}）`)
        return { ok: true, ready: true, waited: Date.now() - t0 }
      }
    } catch {}
  }
  return { ok: false, error: `本地 TTS 等了 ${Math.round(o.startTimeoutMs / 1000)}s 还没就绪（看 ${logFile}）` }
}

export async function synthesizeLocal(text, { cfg } = {}) {
  const o = localTtsOpts(cfg)
  fs.mkdirSync(TMP_DIR, { recursive: true })
  const out = path.join(TMP_DIR, `local-tts-${Date.now()}-${randomUUID().slice(0, 6)}.wav`)
  let r
  try {
    r = await fetch(`${o.url}/say`, {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ text: String(text || ''), out, play: false, speed: o.speed }),
      signal: AbortSignal.timeout((o.timeoutSec || 120) * 1000),
    })
  } catch (e) {
    throw new Error('本地 TTS 请求失败：' + String(e?.message || e))
  }
  const j = await r.json().catch(() => ({}))
  if (!r.ok || !j.ok) throw new Error('本地 TTS 失败：' + (j.error || j.message || 'HTTP ' + r.status))
  const file = j.out || out
  try {
    const buf = fs.readFileSync(file)
    if (file.startsWith(TMP_DIR)) {
      try {
        fs.unlinkSync(file)
      } catch {}
    }
    if (!buf.length) throw new Error('本地 TTS 返回空文件')
    return buf
  } catch (e) {
    throw new Error('本地 TTS 读音频失败：' + String(e?.message || e))
  }
}
