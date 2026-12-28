// 懒分段 TTS（2026-12-27 定稿）：
// 首段只交第一段（首段 30 汉字）；播到约 80% 才交第二段；
// 第二段起一次只取一整句（不足 20 计费字符才并下一句），每段播到约 55% 才交下一句；
// 打断/暂停 → 取消定时器 + abort 在途请求，后面不再提交（最多浪费 1 句）。
// 注意：提交时机是按 WAV 时长 + 计时器估算，不是播放器真实进度；55%/80% 各留余量。
//
// 这里只放纯逻辑（切句 + 调度），不直接碰网络/Electron；pipeline 把 synth/onAudio 传进来。

/** 句末标点 / 句末后可能跟的收尾引号 */
const ENDERS = '。！？!?；;…'
const CLOSERS = '”’」』）)】》"'
const COMMAS = '，,、：:'

/** 句末判定：中文标点直接算；英文句号只有“后面是空白/结尾/收尾引号，且不是小数点、不是省略号中间”才算 */
function isSentenceEnd(src, i) {
  const ch = src[i]
  if (ENDERS.includes(ch)) return true
  if (ch !== '.') return false
  const prev = src[i - 1] || ''
  const next = src[i + 1]
  if (next === '.') return false // ... 省略号中间
  if (next !== undefined && !/\s/.test(next) && !CLOSERS.includes(next)) return false
  if (/\d/.test(prev) && next !== undefined && /\d/.test(next)) return false // 3.5 / 0.01
  return true
}

/** 汉字数：只数中文，不算标点 / 英文 / 数字（按汉字，不按字符） */
export function hanCount(text) {
  return (String(text || '').match(/[\u3400-\u9fff]/g) || []).length
}

/** 计费字符数（阿里云 TTS 口径）：汉字 2 字符；字母/数字/标点/空格 1 字符 */
export function billChars(text) {
  let n = 0
  for (const ch of String(text || '')) n += /[\u3400-\u9fff]/.test(ch) ? 2 : 1
  return n
}

/**
 * 懒分段切句（2026-12-27 定稿，按整句；首段 30 汉字、之后一句 20 计费字符）：
 *   · 总长度 ≤30 汉字（中文为主）/ ≤60 计费字符（英文为主）：整段一次合成（不切、不改语气）
 *   · 中文为主的回复：首段整句累加到 ≥30 汉字（3 句 33 字 → 三句一起；2 句 25 字 → 再并入下一句）
 *   · 英文为主的回复：首段整句累加到 ≥60 计费字符（≈10 个英文单词）
 *   · 第二段起：一次只取“一整句”；若这一句不足 20 个计费字符（≈10 汉字），
 *     就继续并入下一整句，直到 ≥20 计费字符；单句本身够 20 字符就单独成段
 *   · 尾巴不足 20 计费字符 → 并进上一段；单句再长也不按逗号拆
 *   · 不往文字里插“……”（避免改语气；TTS 按原标点自己停）
 */
export function chunkForLazyTts(text, { firstHan = 30, firstBill = 60, minBill = 20 } = {}) {
  const src = String(text || '')
    .replace(/\r/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n+/g, ' ')
    .trim()
  if (!src) return []
  // 中文为主：首段按 30 汉字；英文为主：按 60 计费字符（≈10 个英文单词），避免英文整段吞
  const chineseMode = hanCount(src) * 2 >= billChars(src) * 0.5
  if (chineseMode ? hanCount(src) <= firstHan : billChars(src) <= firstBill) return [src]

  // 切句（保留标点与收尾引号；……/... 一起收；英文句号只在句末收）
  const sents = []
  let cur = ''
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    cur += ch
    if (isSentenceEnd(src, i)) {
      while (i + 1 < src.length && (ENDERS.includes(src[i + 1]) || src[i + 1] === '.' || CLOSERS.includes(src[i + 1]))) cur += src[++i]
      if (cur.trim()) sents.push(cur.trim())
      cur = ''
    }
  }
  if (cur.trim()) sents.push(cur.trim())
  if (!sents.length) return [src]

  const chunks = []
  let i = 0
  // 拼接整句：英文/数字接英文/数字时补一个空格（TTS 更自然）；中文句末不补
  const joinSent = (a, b) =>
    a && /[\x00-\x7F]/.test(a.slice(-1)) && /[\x00-\x7F]/.test(String(b)[0] || '') ? `${a} ${b}` : `${a}${b}`
  // 首段：中文为主按整句累加到 ≥30 汉字；英文为主按 ≥60 计费字符
  let first = ''
  while (i < sents.length && (chineseMode ? hanCount(first) < firstHan : billChars(first) < firstBill)) {
    first = joinSent(first, sents[i])
    i++
  }
  if (first) chunks.push(first)

  // 第二段起：一次一句；单句不足 minBill（20 计费字符）才并下一整句
  let grp = ''
  while (i < sents.length) {
    grp = joinSent(grp, sents[i])
    i++
    if (billChars(grp) >= minBill) {
      chunks.push(grp)
      grp = ''
    }
  }
  // 最后不满 20 计费字符的尾巴并进上一段
  if (grp) {
    if (chunks.length) chunks[chunks.length - 1] = joinSent(chunks[chunks.length - 1], grp)
    else chunks.push(grp)
  }
  return chunks.filter(Boolean)
}

/**
 * （旧版：按字符数切）按句切分，供懒分段 TTS 用。
 * 规则：
 *   · 第一段尽量短（≤ firstMax，完整句；首句太长时可在第一个逗号处断，语气自然）
 *   · 其余按完整句；单句超过 max 才在逗号/顿号处断，绝不在句子中间硬切
 *   · 不丢字：所有段拼起来 = 原文（去多余空白）
 */
export function chunkByCharsLegacy(text, { firstMax = 14, max = 28, min = 5, maxSegs = 16, groupMax = 32 } = {}) {
  const src = String(text || '')
    .replace(/\r/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n+/g, ' ')
    .trim()
  if (!src) return []

  // 1) 切句（保留标点与收尾引号；…… 一起收）
  const sents = []
  let cur = ''
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    cur += ch
    if (ENDERS.includes(ch)) {
      while (i + 1 < src.length && (ENDERS.includes(src[i + 1]) || CLOSERS.includes(src[i + 1]))) cur += src[++i]
      if (cur.trim()) sents.push(cur.trim())
      cur = ''
    }
  }
  if (cur.trim()) sents.push(cur.trim())
  if (!sents.length) return []

  // 2) 单句太长 → 按逗号切成小句
  const clausesOf = (sent) => {
    const out = []
    let c = ''
    for (const ch of sent) {
      c += ch
      if (COMMAS.includes(ch)) {
        if (c.trim()) out.push(c.trim())
        c = ''
      }
    }
    if (c.trim()) out.push(c.trim())
    return out
  }
  // 3) 小句拼成 ≤ max 的段
  const pack = (clauses, cap) => {
    const out = []
    let c = ''
    for (const cl of clauses) {
      if (!c) c = cl
      else if ((c + cl).length <= cap) c += cl
      else {
        out.push(c)
        c = cl
      }
    }
    if (c) out.push(c)
    return out
  }
  const chunkSentence = (sent, cap) => {
    if (sent.length <= cap) return [sent]
    return pack(clausesOf(sent), cap)
  }

  // 4) 第一段：按完整句攒到 ≤ firstMax（不腰斩；首句本身太长才在逗号处取到 firstMax）
  //    · 短回复整段由 pipeline 直接一次合成，不走这里
  //    · 长回复第一块 = 前 ~40 字（完整句对齐），后面再分块
  const chunks = []
  let first = ''
  let rest = []
  let i = 0
  while (i < sents.length) {
    const s = sents[i]
    if (!first) {
      if (s.length <= firstMax) {
        first = s
        i++
        continue
      }
      // 首句太长：按逗号小句攒到 firstMax
      const cls = clausesOf(s)
      let f = ''
      let ci = 0
      while (ci < cls.length && (f + cls[ci]).length <= firstMax) {
        f += cls[ci]
        ci++
      }
      if (!f) {
        f = cls[0] || s
        ci = 1
      }
      first = f
      const leftover = ci < cls.length ? cls.slice(ci).join('') : ''
      rest = [...(leftover ? [leftover] : []), ...sents.slice(i + 1)]
      i = sents.length
      break
    }
    if ((first + s).length <= firstMax) {
      first += s
      i++
    } else break
  }
  if (i < sents.length) rest = sents.slice(i)
  chunks.push(first)

  // 5) 后面的句子：按完整句攒成 ≤ groupMax 的块（块里可以多句，TTS 自己会停；
  //    块越少接缝越少、越自然；太长的单句才按逗号拆）
  let grp = ''
  const flush = () => {
    if (grp) {
      chunks.push(grp)
      grp = ''
    }
  }
  for (const s of rest) {
    if (s.length > groupMax) {
      flush()
      chunks.push(...chunkSentence(s, max))
    } else if (!grp) grp = s
    else if ((grp + s).length <= groupMax) grp += s
    else {
      flush()
      grp = s
    }
  }
  flush()

  // 6) 太短的段合并到下一段（第一段保留短开头，不合并）
  for (let i = 1; i < chunks.length - 1; i++) {
    if (chunks[i].length < min && (chunks[i] + chunks[i + 1]).length <= max) {
      chunks[i] += chunks[i + 1]
      chunks.splice(i + 1, 1)
      i--
    }
  }

  // 7) 段数上限：尾巴并进最后一段（不丢字）
  if (chunks.length > maxSegs) {
    const tail = chunks.splice(maxSegs - 1).join('')
    chunks.push(tail)
  }
  return chunks.filter(Boolean)
}

/** 粗略估一段的播放时长（拿不到 wav 头时兜底） */
export function estimateMs(text) {
  return Math.max(500, Math.round(String(text || '').length * 170))
}

/** 从 Cosy WAV 缓冲读时长；读不到就按字数估 */
export function wavDurationMs(buf) {
  try {
    if (buf && buf.length >= 44 && buf.toString('ascii', 0, 4) === 'RIFF') {
      let off = 12
      let sr = 24000
      let ch = 1
      let bits = 16
      let dataSize = 0
      while (off + 8 <= buf.length) {
        const id = buf.toString('ascii', off, off + 4)
        const size = buf.readUInt32LE(off + 4)
        if (id === 'fmt ') {
          ch = buf.readUInt16LE(off + 10) || 1
          sr = buf.readUInt32LE(off + 12) || 24000
          bits = buf.readUInt16LE(off + 22) || 16
        } else if (id === 'data') {
          dataSize = Math.min(size, buf.length - off - 8)
          break
        }
        off += 8 + size + (size % 2)
      }
      if (dataSize > 0 && sr > 0 && ch > 0 && bits > 0) return (dataSize / (sr * ch * (bits / 8))) * 1000
    }
  } catch {
    /* ignore */
  }
  // Cosy 原始 PCM 16bit 24k 单声道：2 字节/采样
  return Math.max(0, (buf ? buf.length - 44 : 0) / 2 / 24000) * 1000
}

// 用全局 Map 管任务；key 是 turnId（字符串）
const jobs = new Map()

/**
 * 启动懒分段合成。
 * 调用前 pipeline 已经合成并送出了第 0 段；这里负责 1..N-1。
 * @param {object} o
 * @param {number|string} o.turnId
 * @param {string[]} o.segments
 * @param {number} o.firstAudioMs 第一段音频时长
 * @param {(text:string, opt:{signal:AbortSignal,index:number}) => Promise<Buffer>} o.synth
 * @param {(a:{index:number,total:number,audioBase64:string,text:string}) => void} o.onAudio
 * @param {(d:{ok:boolean,total:number,error?:string}) => void} o.onEnd
 * @param {(m:string) => void} [o.log]
 * @param {{promise:Promise<Buffer>, abort:AbortController}} [o.prefetch] 兼容旧调用；pipeline 现在不再传（第二段不 t=0 预取）
 *
 * 节奏（2026-12-27）：
 *   · 首段：只合成第一段；播到约 80% 才提交第二段
 *   · 第二段起：每段只取一整句；当前段播到约 55% 时提交下一句
 *   · 打断最多浪费已提交的一句；不靠真实播放进度，按 WAV 时长 + 计时器估算
 */
export function startLazyTts({ turnId, segments, firstAudioMs, synth, onAudio, onEnd, log, prefetch }) {
  const key = String(turnId ?? 0)
  cancelLazyTts(key)
  const segs = (segments || []).filter(Boolean)
  if (segs.length <= 1) {
    try {
      onEnd && onEnd({ ok: true, total: segs.length })
    } catch {}
    return
  }
  const job = {
    cancelled: false,
    done: false,
    timer: null,
    abort: null,
    next: 1,
    // 第一句开始播的时刻≈现在；prevEndAt = 当前这句播完的时刻
    prevEndAt: Date.now() + Math.max(300, Number(firstAudioMs) || 2000),
    prefetch: prefetch || null,
  }
  jobs.set(key, job)

  const finish = (d) => {
    if (job.done) return
    job.done = true
    if (job.timer) {
      clearTimeout(job.timer)
      job.timer = null
    }
    jobs.delete(key)
    try {
      onEnd && onEnd(d)
    } catch {}
  }

  // 到点（这一句开始播的时刻）提交下一句
  const scheduleAt = (at) => {
    if (job.cancelled || job.done) return
    const delay = Math.max(0, Number(at) - Date.now())
    job.timer = setTimeout(runNext, delay)
  }

  async function runNext() {
    if (job.cancelled || job.done) return
    const i = job.next
    if (i >= segs.length) {
      finish({ ok: true, total: segs.length })
      return
    }
    try {
      let buf
      if (i === 1 && job.prefetch) {
        // 第 2 段已经和第一段一起提交了（缓冲一句）
        const pf = job.prefetch
        job.prefetch = null
        job.abort = pf.abort || job.abort
        buf = await pf.promise
      } else {
        const ac = new AbortController()
        job.abort = ac
        buf = await synth(segs[i], { signal: ac.signal, index: i })
      }
      if (job.cancelled || job.done) return
      const dur = Math.max(400, wavDurationMs(buf) || estimateMs(segs[i]))
      const now = Date.now()
      // 这句实际开始播的时刻：上一句播完 或 这句刚合成好（取晚的）
      const start = Math.max(job.prevEndAt, now)
      job.prevEndAt = start + dur
      onAudio &&
        onAudio({
          index: i,
          total: segs.length,
          audioBase64: buf.toString('base64'),
          text: segs[i],
        })
      job.next = i + 1
      if (job.next >= segs.length) finish({ ok: true, total: segs.length })
      // 2026-12-27：第二段起，等当前这段念到一半以上（55%）再提交下一段
      else scheduleAt(start + Math.round(dur * 0.55))
    } catch (e) {
      if (job.cancelled || job.done) return
      const msg = String((e && e.message) || e)
      try {
        log && log(`懒分段 TTS 第 ${i + 1}/${segs.length} 段失败：${msg}`)
      } catch {}
      finish({ ok: false, total: segs.length, error: msg })
    }
  }

  // 2026-12-27：第二段不要一开始就预取 —— 等第一段播到约 80% 才提交第二段；
  // 第二段起每段只取一句，等当前段念到一半以上（55%）再提交下一句；打断最多浪费一句。
  if (job.prefetch) {
    runNext()
  } else {
    const firstDelay = Math.max(0, Math.round((Number(firstAudioMs) || 2000) * 0.8))
    scheduleAt(Date.now() + firstDelay)
  }
}

/** 打断/暂停：停掉定时器，abort 在途合成；后面不再提交。返回是否真有任务 */
export function cancelLazyTts(turnId) {
  const key = String(turnId ?? 0)
  const job = jobs.get(key)
  if (!job) return false
  job.cancelled = true
  if (job.timer) {
    clearTimeout(job.timer)
    job.timer = null
  }
  try {
    job.abort && job.abort.abort()
  } catch {}
  try {
    job.prefetch && job.prefetch.abort && job.prefetch.abort.abort()
  } catch {}
  jobs.delete(key)
  return true
}

export function cancelAllLazyTts() {
  for (const k of [...jobs.keys()]) cancelLazyTts(k)
}

export function lazyTtsJobCount() {
  return jobs.size
}
