import { transcribe } from './qwen.mjs'
import { openaiTranscribe } from './cloud-compat.mjs'
import { deepseekTranscribe } from './deepseek-asr.mjs'

export function asrProviderOf(cfg = {}) {
  const p = String(cfg.asrProvider || 'bailian')
  return ['deepseek', 'openai', 'bailian'].includes(p) ? p : 'bailian'
}

export async function cloudTranscribe(wavPath, { context = '', hotwords = [], cfg = {} } = {}) {
  const p = asrProviderOf(cfg)
  if (p === 'deepseek') return deepseekTranscribe(wavPath, { cfg })
  if (p === 'openai') return openaiTranscribe(wavPath, { cfg })
  return transcribe(wavPath, { context, hotwords, cfg })
}
