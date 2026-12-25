import fs from 'node:fs'
import { loadConfig, loadApiKey } from './config.mjs'

const BASE = 'https://dashscope.aliyuncs.com'

async function post(body, { timeoutMs = 120000 } = {}) {
  const cfg = loadConfig()
  const key = loadApiKey(cfg)
  const r = await fetch(`${BASE}/api/v1/services/audio/tts/customization`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  })
  const t = await r.text()
  let j
  try {
    j = JSON.parse(t)
  } catch {
    throw new Error(`HTTP ${r.status} 非 JSON：${t.slice(0, 200)}`)
  }
  if (!r.ok) throw new Error(`HTTP ${r.status}：${j?.message || j?.error?.message || t.slice(0, 240)}`)
  return j
}

export async function enrollVoice(wavPath, { targetModel = 'qwen-audio-3.1-tts-plus', prefix = 'jingyu', maxPromptAudioLength = 14, language = 'zh', preprocess = false } = {}) {
  const buf = fs.readFileSync(wavPath)
  if (buf.length > 9 * 1024 * 1024) throw new Error('参考音频太大（>9MB），先截短到 10~20 秒')
  const audio = 'data:audio/wav;base64,' + buf.toString('base64')
  const j = await post({
    model: 'voice-enrollment',
    input: {
      action: 'create_voice',
      target_model: targetModel,
      prefix,
      audio,
      language_hints: [language],
      max_prompt_audio_length: maxPromptAudioLength,
      enable_volume_normalization: 'false',
      enable_preprocess: preprocess,
    },
  })
  const voiceId = j?.output?.voice_id || ''
  if (!voiceId) throw new Error('没返回 voice_id：' + JSON.stringify(j).slice(0, 240))
  return { voiceId, raw: j }
}

export async function designVoice({
  voicePrompt,
  previewText,
  prefix = 'gangtai',
  targetModel = 'qwen-audio-3.1-tts-plus',
  languageHints = ['zh'],
  sampleRate = 24000,
  responseFormat = 'wav',
} = {}) {
  if (!voicePrompt || !previewText) throw new Error('designVoice 需要 voicePrompt 和 previewText')
  const j = await post(
    {
      model: 'voice-enrollment',
      input: {
        action: 'create_voice',
        target_model: targetModel,
        voice_prompt: String(voicePrompt).slice(0, 500),
        preview_text: String(previewText).slice(0, 200),
        prefix,
        language_hints: languageHints,
      },
      parameters: { sample_rate: sampleRate, response_format: responseFormat },
    },
    { timeoutMs: 180000 },
  )
  const voiceId = j?.output?.voice_id || ''
  if (!voiceId) throw new Error('没返回 voice_id：' + JSON.stringify(j).slice(0, 300))
  return { voiceId, previewAudio: j?.output?.preview_audio?.data || '', raw: j }
}

export async function listVoices(prefix = '') {
  const j = await post({ model: 'voice-enrollment', input: { action: 'list_voice', prefix, page_size: 20, page_index: 0 } })
  return j?.output?.voice_list || []
}

export async function queryVoice(voiceId) {
  const j = await post({ model: 'voice-enrollment', input: { action: 'query_voice', voice_id: voiceId } })
  return j?.output || {}
}

export async function deleteVoice(voiceId) {
  return post({ model: 'voice-enrollment', input: { action: 'delete_voice', voice_id: voiceId } })
}

export async function waitVoiceReady(voiceId, { timeoutMs = 120000, intervalMs = 2500 } = {}) {
  const t0 = Date.now()
  let last = null
  while (Date.now() - t0 < timeoutMs) {
    last = await queryVoice(voiceId)
    if (last?.status === 'OK') return { ok: true, status: 'OK', raw: last }
    if (last?.status === 'UNDEPLOYED') return { ok: false, status: 'UNDEPLOYED', raw: last }
    await new Promise((r) => setTimeout(r, intervalMs))
  }
  return { ok: false, status: last?.status || 'timeout', raw: last }
}
