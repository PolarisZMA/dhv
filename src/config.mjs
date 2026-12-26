import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
export const ROOT = path.resolve(HERE, '..')
export const DATA_DIR = path.join(ROOT, 'data')
export const LOG_DIR = path.join(DATA_DIR, 'logs')
export const TMP_DIR = path.join(DATA_DIR, 'tmp')
export const AUDIO_DIR = path.join(DATA_DIR, 'audio')
export const SHOT_DIR = path.join(DATA_DIR, 'shots')
export const HISTORY_FILE = path.join(DATA_DIR, 'history.json')
export const CONFIG_FILE = path.join(ROOT, 'config.json')

const DEFAULTS = {
  hotkey: 'Alt+X',
  asrModel: 'qwen-audio-3.1-asr-flash',
  cleanModel: 'qwen-flash',
  brainModel: 'qwen-plus',
  ttsModel: 'qwen-audio-3.1-tts-plus',

  ttsRate: 1.1,

  ttsPause: true,
  voice: 'longanhuan_v3.1',
  clonedVoiceId: '',
  ttsFormat: 'wav',
  ttsSampleRate: 24000,
  memoryScope: '',
  recentTurns: 10,
  historyTurns: 6,
  maxReplyChars: 120,
  maxToolRounds: 5,
  handsEnabled: true,
  subagentEnabled: true,
  dshBridgeEnabled: true,
  dshAskTimeoutSec: 300,

  dshVoiceTarget: 'main',
  dshVoiceMarker: '【语音】',
  dshMainSessionId: '',
  wakeEnabled: true,
  wakeKwsEnabled: false,

  wakeRequireLead: true,
  wakePauseOnFullscreen: true,

  dhvDock: 'top-right',

  asrBackend: 'cloud',
  brainBackend: 'dsh',
  ttsBackend: 'cloud',
  probeAsr: 'off',
  wakeVerify: 'cloud',
  owwEnabled: false,
  owwModel: 'local-lab/wake/oww/models/lyra.onnx',
  owwKeyword: 'Lyra',
  owwThreshold: 0.5,
  owwPort: 7794,

  edgeVoice: 'zh-CN-XiaoxiaoNeural',
  edgeRate: '+0%',
  edgePython: '',
  edgeTimeoutMs: 30000,

  asrProvider: 'bailian',
  asrBaseUrl: 'https://api.openai.com/v1',
  asrCloudModel: 'whisper-1',
  asrApiKey: '',

  ttsProvider: 'deepseek',
  ttsBaseUrl: 'https://api.openai.com/v1',
  ttsCloudModel: 'tts-1',
  ttsCloudVoice: 'stella',
  ttsApiKey: '',
  fallbackToCloud: false,

  voiceClean: 'off',

  turnSenseEnabled: true,
  turnSensePort: 7792,

  bargeInEnabled: false,

  followUpListen: false,

  ttsTone: 'auto',

  ttsMaxChars: 80,
  speakMaxChars: 300,
  assistantName: '',

  updateRepo: 'PolarisZMA/dhv',
  volume: 100,
  uiSize: 'medium',

  ffmpeg: process.env.FFMPEG_PATH || (fs.existsSync(path.join(ROOT, 'bin', 'ffmpeg.exe')) ? path.join(ROOT, 'bin', 'ffmpeg.exe') : 'ffmpeg'),
  credentials: path.join(process.env.DSH_HOME || path.join(os.homedir(), '.dsh'), '.credentials.yaml'),
}

export function ensureDirs() {
  for (const d of [DATA_DIR, LOG_DIR, TMP_DIR, AUDIO_DIR, SHOT_DIR]) {
    fs.mkdirSync(d, { recursive: true })
  }
}

export function loadConfig() {
  let user = {}
  try {
    user = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'))
  } catch {
    user = {}
  }
  return { ...DEFAULTS, ...user }
}

export function loadApiKey(cfg = loadConfig()) {
  const env = process.env.DASHSCOPE_API_KEY || process.env.QWEN_API_KEY
  if (env && env.trim()) return env.trim()
  if (cfg.apiKey && String(cfg.apiKey).trim()) return String(cfg.apiKey).trim()
  try {
    const text = fs.readFileSync(cfg.credentials, 'utf8')
    const m = text.match(/^\s*QWEN_API_KEY:\s*['"]?(sk-[^\s'"]+)['"]?\s*$/m)
    if (m) return m[1]
  } catch {

  }
  throw new Error('找不到百炼 API key（DASHSCOPE_API_KEY / config.apiKey / DSH 凭据 QWEN_API_KEY）')
}

export function loadDeepSeekKey(cfg = loadConfig()) {
  const env = process.env.DEEPSEEK_API_KEY || process.env.DEEPSEEK_KEY
  if (env && String(env).trim()) return String(env).trim()
  const direct = cfg.ttsApiKey || cfg.deepseekApiKey
  if (direct && String(direct).trim()) return String(direct).trim()
  const files = []
  if (cfg.deepseekCredentials) files.push(cfg.deepseekCredentials)
  if (cfg.credentials) files.push(cfg.credentials)
  for (const f of files) {
    try {
      const text = fs.readFileSync(f, 'utf8')
      const m = text.match(/^\s*DEEPSEEK_API_KEY:\s*['"]?(sk-[^\s'"]+)['"]?\s*$/m)
      if (m) return m[1]
    } catch {}
  }
  throw new Error('找不到 DeepSeek API Key（DEEPSEEK_API_KEY / config.ttsApiKey / 凭据文件 DEEPSEEK_API_KEY）')
}

export function appendLog(line) {
  try {
    ensureDirs()
    const day = new Date().toISOString().slice(0, 10)
    const file = path.join(LOG_DIR, `dspa-${day}.log`)
    fs.appendFileSync(file, `[${new Date().toISOString()}] ${line}\n`, 'utf8')
  } catch {

  }
}

export function nowStamp() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}
