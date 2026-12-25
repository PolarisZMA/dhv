import fs from 'node:fs'
import path from 'node:path'
import { loadConfig, AUDIO_DIR, ensureDirs, appendLog } from './config.mjs'
import { transcribe, cleanTranscript, synthesize, splitForTts, DEFAULT_CONTEXT, DEFAULT_HOTWORDS } from './qwen.mjs'
import { cloudTranscribe, asrProviderOf } from './cloud-asr.mjs'
import { transcribeLocal } from './local-asr.mjs'
import { openaiTranscribe, openaiSynthesize } from './cloud-compat.mjs'
import { synthesizeLocal } from './local-tts.mjs'
import { deepseekSynthesize } from './deepseek-tts.mjs'
import { dshVoiceChat } from './dsh.mjs'
import { buildMemoryContext, getRecentTurns, rememberShared } from './memory.mjs'
import { runAgent, loadHistory, appendHistory } from './agent.mjs'
import { classifyTurnText, isOnlyFiller, isDismissReply, pickDismissReply } from './turn-intent.mjs'
import { cleanSpokenText } from './voice-clean.mjs'
import { chunkForLazyTts, hanCount, startLazyTts, wavDurationMs, cancelLazyTts } from './lazy-tts.mjs'

export { cancelLazyTts }

const now = () => Date.now()

export function asrContext(cfg) {

  return String(DEFAULT_CONTEXT || '').slice(0, 380)
}

function tidy(s) {
  return String(s || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[`*_#>|]/g, '')
    .replace(/\r/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n+/g, ' ')
    .trim()
}

export async function runTurn({
  wavPath,
  onStage,
  onTool,
  onAudio,
  cfg = loadConfig(),
  textOnly = null,
  historyOverride = null,

  textPrefix = '',
  forceComplete = false,

  skipIntent = false,

  turnId = 0,
  lazyTts = false,
  onAudioEnd = null,
}) {
  ensureDirs()
  const t = { start: now() }
  const stage = (s) => {
    if (onStage) {
      try {
        onStage(s)
      } catch {

      }
    }
  }

  const fb = cfg.fallbackToCloud === true && !brainDsh
  const asrLocal = cfg.asrBackend === 'local'
  const brainDsh = cfg.brainBackend === 'dsh'

  const dshMain = brainDsh && String(cfg.dshVoiceTarget || 'main') !== 'isolated'

  const toneInstruction = (text) => {
    const mode = String(cfg.ttsTone || 'auto').toLowerCase()
    if (mode === 'off') return ''
    if (mode !== 'auto') return '中文普通话，' + String(cfg.ttsTone)
    const t = String(text || '')

    if (/(对不起|抱歉|不好意思|是我错|我错了)/.test(t)) return '带点歉疚、认真，像在认错'
    if (/(别急|没事|不用怕|辛苦了|委屈|难受|抱抱|慢慢来|我在呢|别难过)/.test(t)) return '温柔安慰，轻声'
    if (/(哈哈|嘿嘿|笑死|太棒|真好|开心|喜欢|好玩|恭喜)/.test(t)) return '开心、带点笑意'
    if (/(注意|小心|危险|提醒|必须|一定要|别忘)/.test(t)) return '认真提醒，语气稳一点'
    return ''
  }
  const ttsLocal = cfg.ttsBackend === 'local'
  const ttsEdge = cfg.ttsBackend === 'edge'

  const cloudAsr = (wav, opts) => cloudTranscribe(wav, { ...(opts || {}), cfg })
  const cloudTts = async (seg, opts = {}) => {
    const prov = String(cfg.ttsProvider || 'bailian')
    let buf
    if (prov === 'openai') buf = await openaiSynthesize(seg, { cfg })
    else if (prov === 'deepseek') buf = await deepseekSynthesize(seg, { cfg, voice: cfg.ttsCloudVoice })
    else {

      const useCfg = (opts && opts.cfg) || cfg
      const instruction = opts.instruction ?? toneInstruction(spokenReply)
      buf = await synthesize(seg, { ...opts, cfg: useCfg, instruction })
    }

    try {
      const m = buf && buf.ttsMeta
      if (m) appendLog(`TTS 用量：${m.model} 字符=${m.chars}${m.rawChars !== m.chars ? `(原文${m.rawChars})` : ''} usage=${JSON.stringify(m.usage)}${m.voice ? ` 音色=${m.voice}` : ''}${opts && opts.signal ? ' 可取消' : ''}`)
    } catch {}
    return buf
  }
  const synthSeg = async (seg, opts = {}) => {
    if (ttsLocal) {
      try {
        return await synthesizeLocal(seg, { cfg })
      } catch (e) {
        appendLog('本地 TTS 段失败：' + String(e?.message || e))
        if (!fb) throw e
        appendLog('TTS 段回退云')
        return await cloudTts(seg, opts)
      }
    }
    if (ttsEdge) {
      try {
        const em = await import('./edge-tts.mjs')
        return await em.synthesizeEdge(seg, { cfg })
      } catch (e) {
        appendLog('Edge TTS 段失败：' + String(e?.message || e))
        if (!fb) throw e
        appendLog('TTS 段回退云')
        return await cloudTts(seg, opts)
      }
    }
    return await cloudTts(seg, opts)
  }
  const history = historyOverride != null ? historyOverride : loadHistory()
  let raw = ''
  let clean = ''

  if (textOnly == null) {
    stage({ stage: 'asr' })
    const ctx = asrContext(cfg)
    if (asrLocal) {
      try {
        const r = await transcribeLocal(wavPath, { context: ctx, cfg })
        raw = r.text
        t.asrMs = r.ms
        appendLog(`ASR(local) ${now() - t.start}ms raw="${raw}"`)
      } catch (e) {
        appendLog('本地 ASR 失败：' + String(e?.message || e))
        if (!fb) throw e
        raw = await cloudAsr(wavPath, { context: ctx, hotwords: DEFAULT_HOTWORDS, cfg })
        appendLog(`ASR(cloud fallback) raw="${raw}"`)
      }
    } else {
      raw = await cloudAsr(wavPath, { context: ctx, hotwords: DEFAULT_HOTWORDS, cfg })
      appendLog(`ASR ${now() - t.start}ms raw="${raw}"`)
    }
    t.asr = now() - t.start

    if (textPrefix && String(textPrefix).trim()) {
      const p = String(textPrefix).trim().replace(/[，,。.!?！？\s]+$/g, '')
      raw = raw && raw.trim() ? p + '，' + raw.trim() : p
    }
    if (!raw || !raw.trim()) {
      return { ok: false, empty: true, error: '没听清（或者没说话）', timings: t }
    }
    if (!brainDsh) {
      stage({ stage: 'clean', raw })
      try {
        clean = await cleanTranscript(raw, { context: ctx, hotwords: DEFAULT_HOTWORDS, cfg })
      } catch (e) {
        appendLog('clean 失败，回退 raw：' + String(e?.message || e))
        clean = raw
      }
      t.clean = now() - t.start
      appendLog(`clean ${t.clean}ms clean="${clean}"`)
      stage({ stage: 'clean', raw, clean })
    } else {

      clean = raw
      stage({ stage: 'clean', raw })
      t.clean = now() - t.start
    }
  } else {
    raw = String(textOnly).trim()
    clean = raw
    stage({ stage: 'clean', raw, clean })
  }

  const intent = skipIntent ? 'normal' : classifyTurnText(raw)
  if (!skipIntent && (intent === 'dismiss' || (forceComplete && isOnlyFiller(raw)))) {
    const bye = pickDismissReply(raw)
    appendLog(`意图=收工（本地拦截，不发 DSH） raw="${raw}" 回话="${bye}"`)
    return { ok: true, dismissed: true, raw, clean: raw, reply: bye, audioBase64: '', audioSegments: [], timings: t }
  }
  if (!skipIntent && intent === 'incomplete' && !forceComplete) {
    appendLog(`意图=没说完（继续听） raw="${raw}"`)
    return { ok: true, incomplete: true, raw, clean: raw, timings: t }
  }

  let cleanVoice = raw
  const vc = String(cfg.voiceClean || 'off').toLowerCase()
  if (vc !== 'off' && brainDsh) {
    const fast = cleanSpokenText(raw) || raw
    if (vc === 'llm') {
      try {
        const c = await cleanTranscript(raw, { context: asrContext(cfg), hotwords: DEFAULT_HOTWORDS, cfg })
        cleanVoice = (c && String(c).trim()) || fast
      } catch (e) {
        appendLog('clean(voice) LLM 失败，退回本地规则：' + String(e?.message || e))
        cleanVoice = fast
      }
    } else {
      cleanVoice = fast
    }
    if (cleanVoice !== raw) appendLog(`clean(voice) "${raw}" → "${cleanVoice}"`)
    try {
      stage({ stage: 'clean', raw, clean: cleanVoice })
    } catch {}
  }

  let mem = { text: '', counts: {} }
  if (!dshMain) {
    stage({ stage: 'memory' })
    try {
      mem = await buildMemoryContext(brainDsh ? raw : clean, cfg)
    } catch (e) {
      appendLog('记忆读取失败：' + String(e?.message || e))
    }
  }
  t.memory = now() - t.start

  stage({ stage: 'think' })
  let result = { reply: '', toolLog: [] }
  if (dshMain) {

    const d = await dshVoiceChat({
      rawText: cleanVoice,
      onTool: (s) => stage({ stage: 'tool', name: s, args: {} }),
      timeoutMs: (cfg.dshAskTimeoutSec || 300) * 1000,
    })
    if (d.ok) {
      const rep = tidy(d.reply) || '嗯，我在。'
      clean = cleanVoice || raw
      result = { reply: rep, toolLog: (d.tools || []).map((n) => ({ name: n, args: {} })) }
      t.dsh = d.ms
      appendLog(`brain(dsh-main) ${d.ms}ms session=${d.sessionId} raw="${raw.slice(0, 60)}" clean="${clean.slice(0, 60)}" reply="${result.reply}"`)
      stage({ stage: 'clean', raw, clean })
    } else {
      appendLog('DSH 主会话失败：' + d.error + (d.busy ? '（在忙）' : ''))
      if (d.busy || !fb) {
        return { ok: false, error: d.busy ? '我还在处理上一轮，等它完再说' : 'DSH 主会话没接上：' + d.error, timings: t }
      }

      try {
        mem = await buildMemoryContext(raw, cfg)
      } catch {}
      clean = cleanVoice || raw
      stage({ stage: 'clean', raw, clean })
      result = await runAgent({ userText: clean, memoryBlock: mem.text, history, onTool, onStage: stage, cfg })
    }
  } else if (brainDsh) {
    const d = await dshVoiceChat({
      rawText: cleanVoice,
      memoryBlock: mem.text,
      timeoutMs: (cfg.dshAskTimeoutSec || 300) * 1000,
      onTool: (s) => stage({ stage: 'tool', name: s, args: {} }),
    })
    if (d.ok) {
      const dc = tidy(d.clean)
      const rep = tidy(d.reply) || dc || '嗯，我在。'
      clean = dc || cleanVoice || raw
      result = { reply: rep, toolLog: (d.tools || []).map((n) => ({ name: 'DSH·' + n, args: {} })) }
      t.dsh = d.ms
      appendLog(`brain(dsh) ${d.ms}ms clean="${clean}" reply="${result.reply}"`)
      stage({ stage: 'clean', raw, clean })
      if (d.remember) {
        try {
          const rr = await rememberShared({ content: d.remember, tier: 'M1', kind: '事件', keywords: [] })
          appendLog(`dshVoice 记下：${d.remember} ref=${rr.ref || ''}`)
          stage({ stage: 'tool', name: '记住：' + d.remember.slice(0, 18), args: {} })
        } catch (e) {
          appendLog('dshVoice 记下失败：' + String(e?.message || e))
        }
      }
    } else {
      appendLog('DSH 脑失败：' + d.error)
      if (!fb) return { ok: false, error: 'DSH 没接上：' + d.error, timings: t }
      try {
        clean = await cleanTranscript(raw, { context: asrContext(cfg), hotwords: DEFAULT_HOTWORDS, cfg })
      } catch {
        clean = raw
      }
      stage({ stage: 'clean', raw, clean })
      result = await runAgent({ userText: clean, memoryBlock: mem.text, history, onTool, onStage: stage, cfg })
    }
  } else {
    result = await runAgent({ userText: clean, memoryBlock: mem.text, history, onTool, onStage: stage, cfg })
  }
  t.agent = now() - t.start
  appendLog(`agent ${t.agent}ms reply="${result.reply}" tools=${JSON.stringify(result.toolLog || [])}`)

  stage({ stage: 'tts', reply: result.reply })
  const ttsStart = now()
  let ttsErr = ''
  let firstAudioAt = 0

  let spokenReply = String(result.reply || '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/[^\s)）\]】>，。；、]+/gi, '（链接在屏幕上）')
    .replace(/\bwww\.[^\s)）\]】>，。；、]+/gi, '（链接在屏幕上）')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/[*_#>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/([A-Za-z0-9])\s*\/\s*([A-Za-z0-9])/g, '$1、$2')
    .replace(/\s*&\s*/g, ' 和 ')

  {
    const ttsMax = Number(cfg.ttsMaxChars ?? 0)
    const rawLen = spokenReply.replace(/\s+/g, '').length
    if (ttsMax > 0 && rawLen > ttsMax) {
      let cut = spokenReply.slice(0, Math.ceil(ttsMax * 1.25))
      const ends = [...cut.matchAll(/[。！？!?；;\n]/g)]
      if (ends.length) {
        const pos = ends[ends.length - 1].index + 1
        if (pos >= ttsMax * 0.5) cut = cut.slice(0, pos)
        else cut = cut.replace(/[，,、；;\s]+$/, '') + '。'
      } else {
        const comma = Math.max(cut.lastIndexOf('，'), cut.lastIndexOf(','), cut.lastIndexOf('、'))
        cut = comma >= ttsMax * 0.5 ? cut.slice(0, comma) + '。' : cut.trim() + '。'
      }
      spokenReply = cut.replace(/[。！？!?；;]+$/, '') + '。细节在屏幕上。'
      appendLog(`TTS 口播截短：${rawLen} 字 → ${spokenReply.replace(/\s+/g, '').length} 字（屏幕仍显示全文）`)
    }
  }

  const lazyEnabled = !!lazyTts
  let audioSegs = []
  let lazyTotal = 0
  if (lazyEnabled) {

    const lazyCfg = { ...cfg, ttsPause: false }
    const spokenHan = hanCount(spokenReply)
    const segments = spokenHan <= 40 ? [spokenReply] : chunkForLazyTts(spokenReply)
    lazyTotal = segments.length
    appendLog(
      `TTS 懒分段：${segments.length} 段（汉字 ${segments.map(hanCount).join(',')}${spokenHan <= 40 ? '；≤40 汉字整段' : '；首段≥40汉字、后续≥20汉字'}） ${segments.map((s) => `「${s}」`).join(' ')}`,
    )
    if (!segments.length) ttsErr = 'TTS 没有可念的文字'
    else {
      let prefetch = null
      if (segments.length > 1) {
        const ac = new AbortController()
        const p = synthSeg(segments[1], { cfg: lazyCfg, signal: ac.signal })
        p.catch(() => {})
        prefetch = { promise: p, abort: ac }
      }
      try {
        const buf = await synthSeg(segments[0], { cfg: lazyCfg })
        audioSegs = [buf]
        firstAudioAt = now()
        try {
          fs.writeFileSync(path.join(AUDIO_DIR, 'last-reply-0.wav'), buf)
        } catch {}
        if (onAudio) {
          try {
            onAudio({ index: 0, total: segments.length, audioBase64: buf.toString('base64'), text: segments[0] })
          } catch {}
        }
        if (segments.length > 1) {
          startLazyTts({
            turnId,
            segments,
            firstAudioMs: wavDurationMs(buf),
            prefetch,
            synth: async (seg, o = {}) => {
              const b = await synthSeg(seg, { cfg: lazyCfg, signal: o.signal })
              try {
                fs.writeFileSync(path.join(AUDIO_DIR, `last-reply-${o.index || 0}.wav`), b)
              } catch {}
              return b
            },
            onAudio: (a) => {
              if (onAudio) {
                try {
                  onAudio(a)
                } catch {}
              }
            },
            onEnd: (d) => {
              if (onAudioEnd) {
                try {
                  onAudioEnd({ ...d, turnId })
                } catch {}
              }
            },
            log: (m) => appendLog(m),
          })
        } else if (onAudioEnd) {
          try {
            onAudioEnd({ ok: true, total: 1, turnId })
          } catch {}
        }
      } catch (e) {
        try {
          if (prefetch && prefetch.abort) prefetch.abort.abort()
        } catch {}
        ttsErr = String(e?.message || e)
        appendLog('懒分段 TTS 首段失败：' + ttsErr)
      }
    }
  } else {

    const localEngine = String((cfg.localTts && cfg.localTts.engine) || 'index-tts')

    const commaSplit = ttsLocal ? localEngine !== 'f5' : ttsEdge
    const segs = splitForTts(spokenReply, 3, { comma: commaSplit })
    const buffers = new Array(segs.length).fill(null)
    await Promise.all(
      segs.map(async (seg, i) => {
        try {
          let buf = null
          if (ttsLocal) {
            try {
              buf = await synthesizeLocal(seg, { cfg })
            } catch (e) {
              appendLog(`本地 TTS 第 ${i + 1} 段失败：` + String(e?.message || e))
              if (!fb) throw e
              buf = await cloudTts(seg, { cfg })
              appendLog(`TTS 第 ${i + 1} 段回退云`)
            }
          } else if (ttsEdge) {
            try {
              const em = await import('./edge-tts.mjs')
              buf = await em.synthesizeEdge(seg, { cfg })
            } catch (e) {
              appendLog(`Edge(免费线上) TTS 第 ${i + 1} 段失败：` + String(e?.message || e))
              if (!fb) throw e
              buf = await cloudTts(seg, { cfg })
              appendLog(`TTS 第 ${i + 1} 段回退云`)
            }
          } else {
            buf = await cloudTts(seg, { cfg })
          }
          buffers[i] = buf
          if (!firstAudioAt) firstAudioAt = now()
          try {
            fs.writeFileSync(path.join(AUDIO_DIR, `last-reply-${i}.wav`), buf)
          } catch {}
          if (onAudio) {
            try {
              onAudio({ index: i, total: segs.length, audioBase64: buf.toString('base64'), text: seg })
            } catch {}
          }
        } catch (e) {
          if (!ttsErr) ttsErr = String(e?.message || e)
          appendLog(`TTS 第 ${i + 1} 段失败：` + String(e?.message || e))
        }
      }),
    )
    audioSegs = buffers.filter(Boolean)
  }
  if (!audioSegs.length && !ttsErr) ttsErr = 'TTS 没返回任何音频'
  const lazyActive = lazyEnabled && lazyTotal > 1 && audioSegs.length > 0
  t.tts = now() - ttsStart
  t.firstAudio = firstAudioAt ? firstAudioAt - ttsStart : 0
  t.total = now() - t.start

  try {
    appendHistory(clean, result.reply, cfg)
  } catch (e) {
    appendLog('history 保存失败：' + String(e?.message || e))
  }

  const autoDismiss = isDismissReply(result.reply)
  if (autoDismiss) appendLog(`答复=退下（自动收起） reply="${result.reply}"`)

  return {
    ok: true,
    raw,
    clean,
    autoDismiss,
    reply: result.reply,
    audioBase64: lazyActive ? '' : audioSegs[0] ? audioSegs[0].toString('base64') : '',
    audioSegments: lazyActive ? [] : audioSegs.map((b) => b.toString('base64')),
    ttsLazy: lazyActive,
    ttsTotal: lazyEnabled ? lazyTotal : audioSegs.length,
    ttsError: ttsErr,
    tools: result.toolLog || [],
    memory: mem.counts || {},
    timings: t,
  }
}
