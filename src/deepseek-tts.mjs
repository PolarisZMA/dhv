import { loadConfig, loadDeepSeekKey } from './config.mjs'

const VOICES = ['stella', 'tide']

export async function deepseekSynthesize(text, { cfg = loadConfig(), voice } = {}) {
  const key = loadDeepSeekKey(cfg)
  const want = String(voice || '').trim()
  const voiceId = VOICES.includes(want)
    ? want
    : VOICES.includes(String(cfg.ttsCloudVoice || '').trim())
      ? String(cfg.ttsCloudVoice).trim()
      : 'stella'
  const url = cfg.deepseekTtsUrl || 'https://api.deepseek.com/v1/tools/tts'
  const r = await fetch(url, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: String(text || ''), voice_id: voiceId, format: 'wav', filter_markdown: true }),
    signal: AbortSignal.timeout(60000),
  })
  const buf = Buffer.from(await r.arrayBuffer())
  if (!r.ok || buf.length < 1000 || buf.toString('ascii', 0, 4) !== 'RIFF') {
    let msg = ''
    try { msg = buf.toString('utf8').slice(0, 300) } catch {}
    throw new Error('DeepSeek TTS 失败（HTTP ' + r.status + '）：' + (msg || '没有返回音频'))
  }

  try {
    if (buf.readUInt32LE(4) === 0xffffffff) buf.writeUInt32LE(buf.length - 8, 4)
    let off = 12
    while (off + 8 <= buf.length) {
      const id = buf.toString('ascii', off, off + 4)
      const sz = buf.readUInt32LE(off + 4)
      if (id === 'data') {
        if (sz === 0xffffffff || sz === 0 || off + 8 + sz > buf.length) buf.writeUInt32LE(buf.length - off - 8, off + 4)
        break
      }
      if (sz === 0xffffffff || sz === 0 || off + 8 + sz > buf.length) break
      off += 8 + sz + (sz % 2)
    }
  } catch {}
  return buf
}
