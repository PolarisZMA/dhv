import fs from 'node:fs'
import path from 'node:path'

function trimBase(v, fallback) {
  return String(v || fallback || '').trim().replace(/\/+$/, '')
}

export async function openaiTranscribe(wavPath, { cfg = {}, timeoutMs = 90000 } = {}) {
  const base = trimBase(cfg.asrBaseUrl, 'https://api.openai.com/v1')
  const key = String(cfg.asrApiKey || '').trim()
  if (!key) throw new Error('其他 ASR 缺少 API Key（设置 → ASR 设置）')
  const model = String(cfg.asrCloudModel || 'whisper-1').trim()
  const buf = fs.readFileSync(wavPath)
  const form = new FormData()
  form.append('file', new Blob([buf], { type: 'audio/wav' }), path.basename(wavPath) || 'audio.wav')
  form.append('model', model)
  const r = await fetch(`${base}/audio/transcriptions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}` },
    body: form,
    signal: AbortSignal.timeout(timeoutMs),
  })
  const txt = await r.text()
  let j = null
  try {
    j = JSON.parse(txt)
  } catch {}
  if (!r.ok) throw new Error(`其他 ASR HTTP ${r.status}：${String(j?.error?.message || txt || '').slice(0, 180)}`)
  const text = String(j?.text ?? j?.result ?? '').trim()
  if (!text) throw new Error('其他 ASR 没返回文字（检查模型名/格式）')
  return text
}

export async function openaiSynthesize(text, { cfg = {}, timeoutMs = 90000 } = {}) {
  const base = trimBase(cfg.ttsBaseUrl, 'https://api.openai.com/v1')
  const key = String(cfg.ttsApiKey || '').trim()
  if (!key) throw new Error('其他 TTS 缺少 API Key（设置 → TTS 设置）')
  const model = String(cfg.ttsCloudModel || 'tts-1').trim()
  const voice = String(cfg.ttsCloudVoice || 'alloy').trim()
  const r = await fetch(`${base}/audio/speech`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ model, voice, input: String(text || ''), response_format: 'wav' }),
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!r.ok) {
    const t = await r.text().catch(() => '')
    throw new Error(`其他 TTS HTTP ${r.status}：${t.slice(0, 180)}`)
  }
  const ab = Buffer.from(await r.arrayBuffer())
  if (ab.length < 200) throw new Error('其他 TTS 没返回有效音频（检查模型名/voice/格式）')
  return ab
}
