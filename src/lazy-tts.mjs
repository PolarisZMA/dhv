const ENDERS = '。！？!?；;…'
const CLOSERS = '”’」』）)】》'
const COMMAS = '，,、：:'

export function hanCount(text) {
  return (String(text || '').match(/[\u3400-\u9fff]/g) || []).length
}

export function chunkForLazyTts(text, { firstHan = 40, minHan = 20 } = {}) {
  const src = String(text || '')
    .replace(/\r/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n+/g, ' ')
    .trim()
  if (!src) return []
  const han = hanCount
  if (han(src) <= firstHan) return [src]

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
  if (!sents.length) return [src]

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

  const chunks = []
  let first = ''
  let rest = []
  if (han(sents[0]) > firstHan) {

    const cls = clausesOf(sents[0])
    let f = ''
    let ci = 0
    while (ci < cls.length && han(f) < firstHan) {
      f += cls[ci]
      ci++
    }
    first = f
    const leftover = cls.slice(ci).join('')
    rest = [...(leftover ? [leftover] : []), ...sents.slice(1)]
  } else {

    let i = 0
    while (i < sents.length && han(first) < firstHan) {
      first += sents[i]
      i++
    }
    rest = sents.slice(i)
  }
  chunks.push(first)

  let grp = ''
  for (const s of rest) {
    grp += s
    if (han(grp) >= minHan) {
      chunks.push(grp)
      grp = ''
    }
  }
  if (grp) chunks[chunks.length - 1] += grp
  return chunks.filter(Boolean)
}

export function chunkByCharsLegacy(text, { firstMax = 14, max = 28, min = 5, maxSegs = 16, groupMax = 32 } = {}) {
  const src = String(text || '')
    .replace(/\r/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n+/g, ' ')
    .trim()
  if (!src) return []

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

  for (let i = 1; i < chunks.length - 1; i++) {
    if (chunks[i].length < min && (chunks[i] + chunks[i + 1]).length <= max) {
      chunks[i] += chunks[i + 1]
      chunks.splice(i + 1, 1)
      i--
    }
  }

  if (chunks.length > maxSegs) {
    const tail = chunks.splice(maxSegs - 1).join('')
    chunks.push(tail)
  }
  return chunks.filter(Boolean)
}

export function estimateMs(text) {
  return Math.max(500, Math.round(String(text || '').length * 170))
}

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

  }

  return Math.max(0, (buf ? buf.length - 44 : 0) / 2 / 24000) * 1000
}

const jobs = new Map()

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
      else scheduleAt(start)
    } catch (e) {
      if (job.cancelled || job.done) return
      const msg = String((e && e.message) || e)
      try {
        log && log(`懒分段 TTS 第 ${i + 1}/${segs.length} 段失败：${msg}`)
      } catch {}
      finish({ ok: false, total: segs.length, error: msg })
    }
  }

  runNext()
}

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
