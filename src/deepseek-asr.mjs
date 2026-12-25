import fs from 'node:fs'
import path from 'node:path'
import { loadDeepSeekKey } from './config.mjs'

const ENDPOINT = process.env.DEEPSEEK_ASR_URL || 'https://api.deepseek.com/v1/tools/asr'
const MAX_BYTES = 8 * 1024 * 1024

export async function deepseekTranscribe(wavPath, { cfg = {}, timeoutMs = 60000 } = {}) {
  let key
  try {
    key = loadDeepSeekKey(cfg)
  } catch (e) {
    throw new Error('DeepSeek ASR 需要 DeepSeek Key：在 TTS 设置里填 DeepSeek Key，或设置 DEEPSEEK_API_KEY / 凭据文件')
  }
  let buf
  try {
    buf = fs.readFileSync(wavPath)
  } catch (e) {
    throw new Error('DeepSeek ASR 读不到音频：' + String(e?.message || e))
  }
  if (!buf.length) throw new Error('DeepSeek ASR：音频是空的')
  if (buf.length > MAX_BYTES) throw new Error('DeepSeek ASR：音频超过 8MB，请分段')
  const form = new FormData()
  form.append('file', new Blob([buf], { type: 'audio/wav' }), path.basename(wavPath) || 'speech.wav')
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), Math.max(5000, Number(timeoutMs) || 60000))
  let r
  try {
    r = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key },
      body: form,
      signal: ctrl.signal,
    })
  } catch (e) {
    clearTimeout(timer)
    const msg = String(e?.message || e)
    if (/abort/i.test(msg)) throw new Error('DeepSeek ASR 超时')
    throw new Error('DeepSeek ASR 请求失败：' + msg)
  }
  clearTimeout(timer)
  const raw = await r.text()
  if (!r.ok) {
    let detail = raw.slice(0, 240)
    try {
      const j = JSON.parse(raw)
      detail = j?.error?.message || j?.message || detail
    } catch {}
    throw new Error('DeepSeek ASR ' + r.status + '：' + detail)
  }
  let j
  try {
    j = JSON.parse(raw)
  } catch {
    throw new Error('DeepSeek ASR 返回不是 JSON：' + raw.slice(0, 120))
  }
  return String(j?.text || '').trim()
}
