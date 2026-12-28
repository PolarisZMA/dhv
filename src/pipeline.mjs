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
import { chunkForLazyTts, billChars, hanCount, startLazyTts, wavDurationMs, cancelLazyTts } from './lazy-tts.mjs'

export { cancelLazyTts }

const now = () => Date.now()

/**
 * ASR 上下文：固定项目词 + 最近一轮在聊的话题（帮助猜专名/同音词；≤380 字）。
 * 只读主会话最近聊天，不写任何东西。
 */
export function asrContext(cfg) {
  // 2026-12-23：ASR 把“ASR”听成“GitHub”——因为把“最近在聊”的 GitHub 话题塞进上下文把词带偏了。
  // 现在只用固定专名上下文（含 ASR/TTS/GitHub 等），不再拼最近聊天。
  return String(DEFAULT_CONTEXT || '').slice(0, 380)
}

/** 去掉 markdown/多余空白（DSH 有时会带格式） */
function tidy(s) {
  return String(s || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[`*_#>|]/g, '')
    .replace(/\r/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n+/g, ' ')
    .trim()
}

/**
 * 完整一轮：录音 wav → ASR → 清理 → 记忆 → 大脑（可调工具/子智能体）→ TTS
 * 三种后端由 config 切：asrBackend=local|cloud、brainBackend=dsh|cloud、ttsBackend=local|cloud；
 * 本地失败且 fallbackToCloud !== false 时回退云。onStage({stage, ...}) 用于界面实时反馈。
 */
export async function runTurn({
  wavPath,
  onStage,
  onTool,
  onAudio,
  cfg = loadConfig(),
  textOnly = null,
  historyOverride = null,
  // 2026-12-21 话轮：上一段没说完的转写（接着听时拼到本段前面）；forceComplete=最后一段，不再续听
  textPrefix = '',
  forceComplete = false,
  // 2026-12-22 晚：Alt+Z 长按式说话——不做“说完没说完/收工”判定，按原样发
  skipIntent = false,
  // 2026-12-24 晚：懒分段 TTS（按句切、逐段提交、打断取消）；turnId 用于取消对应的任务
  turnId = 0,
  lazyTts = false,
  onAudioEnd = null,
  // 2026-12-27：Alt+C 静音说话——只识别+回文字，不合成语音（不花 TTS 钱）
  silent = false,
}) {
  ensureDirs()
  const t = { start: now() }
  const stage = (s) => {
    if (onStage) {
      try {
        onStage(s)
      } catch {
        /* 界面回调失败不影响主流程 */
      }
    }
  }
  // 2026-12-23：DSH 还在想时不能回退云脑——云脑会先答并念出来，DSH 又在跑，用户以为结束了，还会把下一句排成新一轮。
  // DSH 当脑时一律不回退云脑；要云脑就把 brainBackend 设 cloud。
  const asrLocal = cfg.asrBackend === 'local'
  const brainDsh = cfg.brainBackend === 'dsh'
  // 2026-12-28：fallbackToCloud 打开后这里报 `Cannot access 'brainDsh' before initialization`
  // （fb 写在 brainDsh 声明前面）→ 先声明 brainDsh 再算 fb。
  const fb = cfg.fallbackToCloud === true && !brainDsh
  // 默认：语音直接发进当前主会话（同一个我；不搬记忆/不塞要求）；isolated 才走旧独立会话
  const dshMain = brainDsh && String(cfg.dshVoiceTarget || 'main') !== 'isolated'
  // 2026-12-21：云端 Qwen-Audio-TTS 支持自然语言“语气指令”（对应“语气”）；Edge 免费接口不支持，只吃语速/标点。
  // ttsTone: 'auto'（按回复内容自动挑语气）| 'off' | 任意自定义指令字符串
  const toneInstruction = (text) => {
    const mode = String(cfg.ttsTone || 'auto').toLowerCase()
    if (mode === 'off') return ''
    if (mode !== 'auto') return '中文普通话，' + String(cfg.ttsTone)
    const t = String(text || '')
    // 2026-12-23：一加语气就不像角色了 → Qwen 克隆+语气不能两全；
    // 折中：默认不加任何指令（最像克隆），只在明显情绪时加一句短指令（短句对音色拉扯小）
    if (/(对不起|抱歉|不好意思|是我错|我错了)/.test(t)) return '带点歉疚、认真，像在认错'
    if (/(别急|没事|不用怕|辛苦了|委屈|难受|抱抱|慢慢来|我在呢|别难过)/.test(t)) return '温柔安慰，轻声'
    if (/(哈哈|嘿嘿|笑死|太棒|真好|开心|喜欢|好玩|恭喜)/.test(t)) return '开心、带点笑意'
    if (/(注意|小心|危险|提醒|必须|一定要|别忘)/.test(t)) return '认真提醒，语气稳一点'
    return ''
  }
  const ttsLocal = cfg.ttsBackend === 'local'
  const ttsEdge = cfg.ttsBackend === 'edge' // 免费线上：微软 Edge TTS（0 元 / 0 显存 / 需联网）
  // 云端 provider 路由：百炼（默认）或其他 OpenAI 兼容服务
  const cloudAsr = (wav, opts) => cloudTranscribe(wav, { ...(opts || {}), cfg })
  const cloudTts = async (seg, opts = {}) => {
    const prov = String(cfg.ttsProvider || 'bailian')
    let buf
    if (prov === 'openai') buf = await openaiSynthesize(seg, { cfg })
    else if (prov === 'deepseek') buf = await deepseekSynthesize(seg, { cfg, voice: cfg.ttsCloudVoice })
    else {
      // 懒计算：调用时 spokenReply 已就绪；按回复内容自动挑语气（也可被 opts.instruction 覆盖）
      // opts.cfg 可覆盖本轮 TTS 配置（懒分段用 ttsPause:false，不往文字里插“……”改语气）
      const useCfg = (opts && opts.cfg) || cfg
      const instruction = opts.instruction ?? toneInstruction(spokenReply)
      buf = await synthesize(seg, { ...opts, cfg: useCfg, instruction })
    }
    // 计费对账：每次 TTS 发了多少字符、接口返回的 usage（若有）
    try {
      const m = buf && buf.ttsMeta
      if (m) appendLog(`TTS 用量：${m.model} 字符=${m.chars}${m.rawChars !== m.chars ? `(原文${m.rawChars})` : ''} usage=${JSON.stringify(m.usage)}${m.voice ? ` 音色=${m.voice}` : ''}${opts && opts.signal ? ' 可取消' : ''}`)
    } catch {}
    return buf
  }
  const history = historyOverride != null ? historyOverride : loadHistory()
  let raw = ''
  let clean = ''

  /* 1) 听 */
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
    // 上一段没说完 / 续听：把前缀拼回来（“然后” + “我去买…”）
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
      // 整理交给 DSH（和回答一起回来）；先显示原始转写
      clean = raw
      stage({ stage: 'clean', raw })
      t.clean = now() - t.start
    }
  } else {
    raw = String(textOnly).trim()
    clean = raw
    stage({ stage: 'clean', raw, clean })
  }

  // 2026-12-21：进大脑之前先做“话轮意图”判断（语音/文本都走这里）：
  //  · 收工话（没事/不用了/算了/不小心喊的）→ 本地拦下，绝不发给 DSH（不污染对话/不惊动模型）
  //  · 没说完（然后/就是/那个…或太短没收尾）→ 返回 incomplete，界面继续听（把这段当前缀）
  //  · 只有语气词且已经续听到底 → 当收工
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

  // 2026-12-21：去废话/顺句（微信转文字那种）——先做意图判断（上面，基于原文），再清理给界面/DSH；
  // voiceClean: 'off'（不整理，ASR 原样发；默认）| 'rules'（本地规则，只删重复/口水词）| 'llm'（qwen-flash，会改写）
  // 2026-12-21 修正（bug）：整理后的文本必须就是发给脑的那份，不能只更新右上角 UI。
  // 之前为省 ~0.5s，让 DSH 先拿规则版、LLM 整理并行只回填界面 → 我收到的还是原文/规则版，和 UI 不一致。
  // 现在：先整理完（LLM；失败/没 key 退规则），再发给 DSH；UI 显示同一份；原文只留日志。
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

  /* 2) 记忆：直连主会话时不用本地装配（主会话自己每轮有系统记忆）；只给旧独立会话/回退用 */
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

  /* 3) 想 */
  stage({ stage: 'think' })
  let result = { reply: '', toolLog: [] }
  if (dshMain) {
    // 发到当前主会话的就是整理后的那份（cleanVoice），和 UI 上显示的一致；原文只在日志里。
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
      // 回退云脑：这时才本地装配记忆 + 清理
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

  /* 4) 说 */
  if (!silent) stage({ stage: 'tts', reply: result.reply })
  const ttsStart = now()
  let ttsErr = ''
  let firstAudioAt = 0
  let audioSegs = []
  let lazyTotal = 0
  // TTS 前的读法归一：A/B 会被念成“A 斜杠 B”或怪音 → 读成“A、B”；& → “和”
  let spokenReply = String(result.reply || '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '') // 图片不念
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1') // [文字](链接) 只念文字
    .replace(/https?:\/\/[^\s)）\]】>，。；、]+/gi, '（链接在屏幕上）') // 网址一字字念太折磨 → 不念
    .replace(/\bwww\.[^\s)）\]】>，。；、]+/gi, '（链接在屏幕上）')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/[*_#>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/([A-Za-z0-9])\s*\/\s*([A-Za-z0-9])/g, '$1、$2')
    .replace(/\s*&\s*/g, ' 和 ')
  // 2026-12-21：口播长度上限（可选；屏幕仍显示全文）。语音回复尽量保持在 40 字以内
  // → 默认 0=不截断；长度靠【语音指令】里的“尽量保持在 40 字以内”约束。需要硬上限时把 config.ttsMaxChars 设成正数。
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
  // 2026-12-24 晚：懒分段 TTS（只对 Cosy 云 TTS 开；按句切、逐段提交、打断取消）
  const lazyEnabled =
    !silent &&
    !!lazyTts &&
    !ttsLocal &&
    !ttsEdge &&
    String(cfg.ttsProvider || 'bailian') === 'bailian' &&
    /^cosyvoice/i.test(String(cfg.ttsModel || ''))
  if (lazyEnabled) {
    // 2026-12-27 定稿（按整句）：
    //   · 中文为主：≤30 汉字整段；>30 则首段整句累加到 ≥30 汉字；英文为主按 ≥60 计费字符
    //   · 第二段起一次只取一整句，单句不足 20 计费字符才并下一整句；尾巴并进上一段；不按逗号拆
    //   · 不再往文字里插“……”（TTS 按原标点自己停；避免改语气）
    const lazyCfg = { ...cfg, ttsPause: false }
    const spokenBill = billChars(spokenReply)
    const segments = spokenBill <= 60 ? [spokenReply] : chunkForLazyTts(spokenReply)
    lazyTotal = segments.length
    appendLog(
      `TTS 懒分段：${segments.length} 段（汉字 ${segments.map(hanCount).join(',')}；计费字符 ${segments.map(billChars).join(',')}${spokenBill <= 60 ? '；≤30汉字整段' : '；首段≥30汉字、之后一句一段≥20字符'}） ${segments.map((s) => `「${s}」`).join(' ')}`,
    )
    if (!segments.length) ttsErr = 'TTS 没有可念的文字'
    else {
      try {
        const buf = await cloudTts(segments[0], { cfg: lazyCfg })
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
            synth: async (seg, o = {}) => {
              const b = await cloudTts(seg, { cfg: lazyCfg, signal: o.signal })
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
        ttsErr = String(e?.message || e)
        appendLog('懒分段 TTS 首段失败：' + ttsErr)
      }
    }
  } else if (!silent) {
    // 旧路：按句切 1~3 段并行合成；IndexTTS 慢，长单句再按逗号切短首段先播；
    // F5 本身快（68 字也才 ~3s），按逗号硬切反而串行拖慢整句（服务端单锁），所以只按句切。
    const localEngine = String((cfg.localTts && cfg.localTts.engine) || 'index-tts')
    // 2026-12-21：Edge 也按逗号切 1–3 段并行合成，首段先出来先播（首句更快）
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
  if (!audioSegs.length && !ttsErr && !silent) ttsErr = 'TTS 没返回任何音频'
  const lazyActive = lazyEnabled && lazyTotal > 1 && audioSegs.length > 0
  t.tts = now() - ttsStart
  t.firstAudio = firstAudioAt ? firstAudioAt - ttsStart : 0
  t.total = now() - t.start

  try {
    appendHistory(clean, result.reply, cfg)
  } catch (e) {
    appendLog('history 保存失败：' + String(e?.message || e))
  }

  // 2026-12-22：用户“退下”没被本地拦住时，只要我的回复表达了“退下”→ 说完这句 DHV 自动收起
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
    silent: !!silent,
    tools: result.toolLog || [],
    memory: mem.counts || {},
    timings: t,
  }
}
