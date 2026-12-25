import fs from 'node:fs'
import path from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { DATA_DIR, LOG_DIR, ROOT, appendLog } from './config.mjs'

const DEFAULTS = {
  url: 'http://127.0.0.1:7789',
  timeoutSec: 40,
  autoStart: true,
  startTimeoutMs: 90000,
  python: path.join(ROOT, 'local-lab', 'asr', '.venv', 'Scripts', 'python.exe'),
  server: path.join(ROOT, 'tools', 'local-asr-server.py'),
  model: path.join(ROOT, 'local-lab', 'asr', 'models', 'qwen3-asr-1.7b-hf'),
  device: 'cuda:0',
  cwd: ROOT,
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export function localAsrOpts(cfg = {}) {
  const o = { ...DEFAULTS, ...(cfg.localAsr || {}) }
  o.url = String(o.url || DEFAULTS.url).replace(/\/$/, '')
  return o
}

export async function asrHealth(cfg) {
  const o = localAsrOpts(cfg)
  const r = await fetch(`${o.url}/health`, { signal: AbortSignal.timeout(2000) })
  if (!r.ok) throw new Error('health HTTP ' + r.status)
  return await r.json()
}

export async function ensureLocalAsr(cfg, { log = true } = {}) {
  const o = localAsrOpts(cfg)
  try {
    const h = await asrHealth(cfg)
    if (h?.ready) return { ok: true, ready: true, already: true }
    if (h && h.error) return { ok: false, error: '本地 ASR 加载失败：' + h.error }
  } catch {

  }
  if (!o.autoStart) return { ok: false, error: '本地 ASR 没在跑，且 localAsr.autoStart=false' }
  if (!fs.existsSync(o.python) || !fs.existsSync(o.server)) return { ok: false, error: '本地 ASR 的 python/server 路径不对：' + o.python }

  try {
    const ps = 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe'
    spawnSync(
      ps,
      ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', "Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'python.exe' -and $_.CommandLine -like '*local-asr-server.py*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"],
      { windowsHide: true, timeout: 10000 },
    )
  } catch {}
  let port = '7789'
  try {
    port = new URL(o.url).port || '7789'
  } catch {}
  fs.mkdirSync(LOG_DIR, { recursive: true })
  const logFile = path.join(LOG_DIR, 'local-asr.log')
  let fd = 'ignore'
  try {
    fd = fs.openSync(logFile, 'a')
  } catch {}
  const args = [o.server, '--port', String(port), '--model', o.model, '--device', o.device]

  const child = spawn(o.python, args, {
    cwd: o.cwd || undefined,
    env: { ...process.env },
    detached: false,
    stdio: ['ignore', fd, fd],
    windowsHide: true,
  })
  child.unref()
  try {
    if (typeof fd === 'number') fs.closeSync(fd)
  } catch {}
  if (log) appendLog(`本地 ASR 启动中：${o.python} --port ${port} --model ${path.basename(o.model)} --device ${o.device}`)

  const killChild = (why = '') => {
    try {
      if (child && child.pid) {
        spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, timeout: 8000 })
        appendLog(`本地 ASR 未就绪，已清理启动进程 pid=${child.pid}${why ? '（' + why + '）' : ''}`)
      }
    } catch {}
  }
  const t0 = Date.now()
  while (Date.now() - t0 < o.startTimeoutMs) {
    await sleep(800)
    try {
      const h = await asrHealth(cfg)
      if (h?.ready) {
        appendLog(`本地 ASR 就绪（${Math.round((Date.now() - t0) / 1000)}s，load=${h.loadSec}s vram=${h.vramMB}MB）`)
        return { ok: true, ready: true, waited: Date.now() - t0, loadSec: h.loadSec, vramMB: h.vramMB }
      }
      if (h && h.error) {
        killChild('加载失败')
        return { ok: false, error: '本地 ASR 加载失败：' + h.error }
      }
    } catch {}
  }
  killChild('超时')
  return { ok: false, error: `本地 ASR 等了 ${Math.round(o.startTimeoutMs / 1000)}s 还没就绪（看 data/logs/local-asr.log）` }
}

export async function transcribeLocal(wavPath, { context = '', cfg } = {}) {
  const o = localAsrOpts(cfg)
  const r = await fetch(`${o.url}/transcribe`, {
    method: 'POST',
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ wav: wavPath, context: context || '' }),
    signal: AbortSignal.timeout((o.timeoutSec || 40) * 1000),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok || !j.ok) throw new Error('本地 ASR 失败：' + (j.error || 'HTTP ' + r.status))
  return { text: String(j.text || '').trim(), ms: j.ms || 0, language: j.language || '' }
}
