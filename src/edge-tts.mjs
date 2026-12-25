import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { TMP_DIR, appendLog } from './config.mjs'

export const EDGE_VOICES = [
  { value: 'zh-CN-XiaoxiaoNeural', label: '晓晓 · 温柔女声（默认）' },
  { value: 'zh-CN-XiaoyiNeural', label: '晓伊 · 活泼女声' },
  { value: 'zh-CN-YunxiNeural', label: '云希 · 年轻男声' },
  { value: 'zh-CN-YunyangNeural', label: '云扬 · 沉稳男声' },
  { value: 'zh-CN-XiaochenNeural', label: '晓辰 · 自然女声' },
  { value: 'zh-CN-XiaomengNeural', label: '晓梦 · 软萌女声' },
  { value: 'zh-CN-YunjianNeural', label: '云健 · 磁性男声' },
  { value: 'zh-CN-liaoning-XiaobeiNeural', label: '晓北 · 东北女声' },
  { value: 'zh-CN-shaanxi-XiaoniNeural', label: '晓妮 · 陕西女声' },
  { value: 'zh-TW-HsiaoChenNeural', label: '曉臻 · 台湾女声' },
  { value: 'zh-HK-HiuMaanNeural', label: '曉曼 · 粤语女声' },
]

function runProcess(cmd, args, { timeoutMs = 30000 } = {}) {
  return new Promise((resolve, reject) => {
    let out = ''
    let err = ''
    let done = false
    let child
    try {
      child = spawn(cmd, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    } catch (e) {
      reject(new Error('启动失败：' + String(e?.message || e)))
      return
    }
    const timer = setTimeout(() => {
      if (done) return
      done = true
      try {
        child.kill()
      } catch {}
      reject(new Error('超时（' + Math.round(timeoutMs / 1000) + 's）'))
    }, timeoutMs)
    child.stdout.on('data', (d) => (out += String(d)))
    child.stderr.on('data', (d) => (err += String(d)))
    child.on('error', (e) => {
      if (done) return
      done = true
      clearTimeout(timer)
      reject(new Error('启动失败：' + String(e?.message || e)))
    })
    child.on('close', (code) => {
      if (done) return
      done = true
      clearTimeout(timer)
      if (code === 0) resolve({ out, err })
      else reject(new Error(`退出码 ${code}：${String(err || out || '').trim().slice(0, 300)}`))
    })
  })
}

export function edgePython(cfg = {}) {
  const cands = [cfg.edgePython, cfg.localTts && cfg.localTts.python, 'python']
  for (const p of cands) {
    if (p && fs.existsSync(p)) return p
  }
  return 'python'
}

export function cleanForEdge(text) {
  let t = String(text || '')
  t = t.replace(/```[\s\S]*?```/g, ' ')
  t = t.replace(/`([^`]*)`/g, '$1')
  t = t.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
  t = t.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
  t = t.replace(/https?:\/\/\S+/g, ' ')
  t = t.replace(/[*_~#>|]/g, '')
  t = t.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
  t = t.replace(/\s+/g, ' ').trim()
  return t.slice(0, 400)
}

export async function synthesizeEdge(text, { cfg = {}, voice, rate } = {}) {
  const say = cleanForEdge(text)
  if (!say) throw new Error('没有可朗读的文字')
  const v = String(voice || cfg.edgeVoice || 'zh-CN-XiaoxiaoNeural')
  const r = String(rate || cfg.edgeRate || '+0%')
  const py = edgePython(cfg)
  const ffmpeg = String(cfg.ffmpeg || process.env.FFMPEG_PATH || 'ffmpeg')
  if (!fs.existsSync(ffmpeg)) throw new Error('找不到 ffmpeg（config.ffmpeg）：' + ffmpeg)
  fs.mkdirSync(TMP_DIR, { recursive: true })
  const id = Date.now() + '-' + randomUUID().slice(0, 6)
  const mp3 = path.join(TMP_DIR, `edge-${id}.mp3`)
  const wav = path.join(TMP_DIR, `edge-${id}.wav`)
  const t0 = Date.now()
  try {
    try {
      await runProcess(
        py,
        ['-m', 'edge_tts', '--voice', v, '--rate=' + r, '--text', say, '--write-media', mp3],
        { timeoutMs: Number(cfg.edgeTimeoutMs) || 30000 },
      )
    } catch (e) {
      const msg = String(e?.message || e)
      if (/No module named edge_tts|No module named 'edge_tts'/.test(msg)) {
        throw new Error('没有安装 edge-tts。请用这个 Python 执行：pip install edge-tts（' + py + '）')
      }
      throw new Error('微软 Edge TTS 合成失败：' + msg)
    }
    if (!fs.existsSync(mp3) || fs.statSync(mp3).size < 500) throw new Error('微软 Edge TTS 没返回音频')
    await runProcess(
      ffmpeg,
      ['-hide_banner', '-loglevel', 'error', '-y', '-i', mp3, '-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le', wav],
      { timeoutMs: 20000 },
    )
    const buf = fs.readFileSync(wav)
    if (!buf || buf.length < 200) throw new Error('Edge TTS 转 wav 失败（空文件）')
    appendLog(`Edge TTS ok voice=${v} ${buf.length} bytes ${Date.now() - t0}ms`)
    return buf
  } finally {
    for (const f of [mp3, wav]) {
      try {
        fs.rmSync(f, { force: true })
      } catch {}
    }
  }
}
