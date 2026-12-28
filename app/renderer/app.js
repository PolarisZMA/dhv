const $ = (id) => document.getElementById(id)
const els = {
  root: $('root'),
  idlebar: $('idlebar'),
  orbMini: $('orbMini'),
  idleHint: $('idleHint'),
  memDot: $('memDot'),
  gearBtn: $('gearBtn'),
  gearBtn2: $('gearBtn2'),
  card: $('card'),
  banner: $('banner'),
  bannerOrb: $('bannerOrb'),
  bannerGear: $('bannerGear'),
  bannerLabel: $('bannerLabel'),
  bannerYou: $('bannerYou'),
  bannerReply: $('bannerReply'),
  island: $('island'),
  islandReply: $('islandReply'),
  islandLabel: $('islandLabel'),
  islandYou: $('islandYou'),
  stateChip: $('stateChip'),
  hideBtn: $('hideBtn'),
  orb: $('orb'),
  stateLine: $('stateLine'),
  stateSub: $('stateSub'),
  youLine: $('youLine'),
  toolLine: $('toolLine'),
  replyLine: $('replyLine'),
  metaLine: $('metaLine'),
  replayBtn: $('replayBtn'),
}

let state = 'idle'
let info = null
let dock = 'bottom'
let hotkeyLabel = 'Alt+X'
let manualKeyLabel = 'Alt+Z'
const CORNER_DOCKS = ['top-left', 'top-right', 'bottom-left', 'bottom-right']
let noAec = false
let wakeEnabled = false
let wakeReady = false
let wakeGuard = false
let wake = null
let wakeStarting = false
let wakeTestMode = false
let rec = null
let starting = false
let pendingPrefix = ''
let resumeCount = 0
let turnSeq = 0
let activeTurnId = 0
let liveSeq = 0
let islandYouShown = ''
let stopKeyLabel = 'Ctrl+Alt+X'
let assistantVolume = 1
let assistantName = '助手'
let uiSize = 'medium'
const UI_SCALE_MAP = { small: 0.88, medium: 1, large: 1.15, xlarge: 1.3 }
let lastUiRectsSig = ''
let manualListen = false
let silentTurn = false
let lastStopKeyAt = 0
let barge = null
let bargeStarting = false
let bargeInEnabled = true
let externalSpeakMode = false
let followUpEnabled = true
let probeAsrOff = false
let followUpTimer = null
let followUpPreRoll = null
let lastTurnWasDismiss = false
let autoDismissPending = false
let autoDismissTimer = null
let audioEl = null
let audioPlaying = false
let pendingSegs = new Map()
let nextPlayIndex = 0
let gotAudioEvent = false
let resultReceived = false
let lastSegments = []

let lazyExpected = 0
let lazyNoMore = false
let playedSegs = 0
let ttsJobTurnId = 0
let lastResult = null
let collapseTimer = null
let hintTimer = null
let summonAt = 0
let shownAt = 0
let expandTimer = null
let morphTimer = null
let hideTimer = null

const fmtHotkey = (s) => String(s || '').replace(/CommandOrControl|Control/g, 'Ctrl').replace(/\s+/g, '')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function idleHintHTML(custom) {
  if (custom) return custom
  if (CORNER_DOCKS.includes(dock)) {
    return wakeEnabled && wakeReady ? '叫一声，或按热键说话' : '按热键，或点一下说话'
  }
  if (wakeEnabled && wakeReady) return `叫一声，或按 <kbd>${hotkeyLabel}</kbd> 说话（<kbd>${manualKeyLabel}</kbd> 长按式说）`
  return `按 <kbd>${hotkeyLabel}</kbd> 或点一下说话`
}
function applyDock(next) {
  if (!next) return
  const was = dock
  dock = next
  document.body.dataset.dock = next
  defaultIdleHint()

  if (was !== next) {
    try {
      updateIsland()
      updateBanner()
      requestAnimationFrame(resizeBanner)
    } catch {}
  }
}

function summonFx() {
  summonAt = performance.now()

  if (hideTimer) {
    clearTimeout(hideTimer)
    hideTimer = null
  }

  try {
    document.body.classList.remove('banner-visible', 'summoning')
    document.body.classList.add('summon-pending')
  } catch {}
  try {
    window.dspa.summon?.()
  } catch {}

  setTimeout(() => {
    if (document.body.classList.contains('summon-pending')) onWindowShown()
  }, 700)

  if (!CORNER_DOCKS.includes(dock)) {
    try {
      if (els.banner) {
        els.banner.dataset.view = 'listen'
        els.banner.dataset.state = 'listening'
        if (els.bannerLabel) els.bannerLabel.textContent = '我在…'
      }
    } catch {}
  }
}

function onWindowShown() {
  const pending = document.body.classList.contains('summon-pending')
  try {
    document.body.classList.remove('summon-pending', 'window-hidden')
    document.body.classList.add('banner-visible')
  } catch {}
  if (!pending) {

    updateIsland()
    updateBanner()
    return
  }
  summonAt = performance.now()
  shownAt = performance.now()
  try {
    document.body.classList.remove('summoning')
    void document.body.offsetWidth
    document.body.classList.add('summoning')
    setTimeout(() => document.body.classList.remove('summoning'), 650)
  } catch {}

  if (!CORNER_DOCKS.includes(dock) && els.banner) {
    try {
      els.banner.style.transition = 'none'
      els.banner.style.width = '64px'
      els.banner.style.height = ''
      void els.banner.offsetWidth
    } catch {}
    setTimeout(() => { try { expandBannerNatural() } catch {} }, 140)
  }

  if (expandTimer) clearTimeout(expandTimer)
  expandTimer = setTimeout(() => {
    expandTimer = null
    try {
      ensureActive()
    } catch {}
    setTimeout(() => resizeBanner(), 80)
  }, 360)
}

function nudgeCorner() {
  if (!CORNER_DOCKS.includes(dock)) return
  if (document.body.dataset.mode === 'active') return
  try {
    document.body.classList.remove('nudging')
    void document.body.offsetWidth
    document.body.classList.add('nudging')
    setTimeout(() => document.body.classList.remove('nudging'), 290)
  } catch {}
}
function defaultIdleHint() {
  els.idleHint.innerHTML = idleHintHTML()
}
function setIdleHint(custom, restoreMs = 4200) {
  els.idleHint.innerHTML = idleHintHTML(custom)
  if (hintTimer) clearTimeout(hintTimer)
  hintTimer = setTimeout(defaultIdleHint, restoreMs)
}

const STATE_TEXT = {
  idle: '待机',
  listening: '在听',
  thinking: '在想',
  speaking: '在说',
  done: '说完',
  error: '出错',
  enroll: '训练',
}

function setState(next) {
  state = next
  if (collapseTimer) {
    clearTimeout(collapseTimer)
    collapseTimer = null
  }
  if (hideTimer) {
    clearTimeout(hideTimer)
    hideTimer = null
  }
  if (next !== 'done') clearFollowUp()
  const prevMode = document.body.dataset.mode
  const active = next !== 'idle'
  document.body.dataset.mode = active ? 'active' : 'idle'
  document.body.dataset.state = next
  els.card.dataset.state = next
  els.stateChip.textContent = STATE_TEXT[next] || '待机'
  if (active) {
    const map = {
      listening: '在听…',
      thinking: '在想…',
      speaking: '在说…',
      done: '说完了',
      error: '出了点问题',
      enroll: '训练唤醒词…',
    }
    const sub = {
      listening: `说完停一下；${hotkeyLabel} 退出；${manualKeyLabel} 长按式：再按一下发送`,
      thinking: '正在想，别急（已发给 DSH，按热键不打断）',
      speaking: `直接说话可打断 · 按 ${hotkeyLabel} 停读并开始听（再按退出）`,
      done: `再按 ${hotkeyLabel} 收起；点圆点再说`,
      error: '看一下日志，或再试一次',
      enroll: '跟着屏幕上的句子读',
    }
    els.stateLine.textContent = map[next] || ''
    if (els.stateSub) els.stateSub.textContent = sub[next] || ''
  }

  try {
    if (next === 'idle' || (!expandTimer && !document.body.classList.contains('summon-pending'))) {
      window.dspa.setMode(active ? 'active' : 'idle')
    }
  } catch {}

  if (next === 'idle') {
    const edge = !CORNER_DOCKS.includes(dock)
    const delay = edge && prevMode === 'active' ? 400 : 40
    hideTimer = setTimeout(() => {
      hideTimer = null

      if (state === 'idle' && document.body.dataset.mode === 'idle') {
        try {
          window.dspa.hide()
        } catch {}
      }
    }, delay)
  }
  updateIsland()
  updateBanner()

  try {
    const keepForFollow = next === 'done' && followUpEnabled && !lastTurnWasDismiss && !autoDismissPending
    if (next === 'listening' || next === 'thinking' || next === 'speaking' || next === 'enroll') stopWakeLoop()
    else if ((next === 'idle' || next === 'error' || (next === 'done' && !keepForFollow)) && wakeEnabled && wakeReady && !wakeTestMode) startWakeLoop()
  } catch {}

  try {
    if (next === 'speaking') {
      if (externalSpeakMode) stopBargeIn()
      else startBargeIn()
    } else if (next === 'done' && followUpEnabled && !lastTurnWasDismiss && !autoDismissPending) { if (!barge) startBargeIn() }
    else stopBargeIn()
    if (next === 'done' || next === 'idle' || next === 'listening' || next === 'error') externalSpeakMode = false
  } catch {}
}

function makePopSpan(ch, i, opts = {}) {
  if (ch === '\n') return document.createElement('br')
  const s = document.createElement('span')
  s.className = 'ch'
  s.textContent = ch === ' ' ? '\u00a0' : ch
  const chunk = opts.chunk || 1
  const step = opts.step || 22
  const delay = Math.min(Math.floor(i / chunk) * step, opts.maxDelay || 1200)
  s.style.setProperty('--d', delay + 'ms')
  return s
}

function renderPoppingText(el, prev, next, opts = {}) {
  if (!el) return
  const a = Array.from(String(prev || ''))
  const b = Array.from(String(next || ''))
  if (!b.length) {
    el.textContent = ''
    return
  }
  let lcp = 0
  while (lcp < a.length && lcp < b.length && a[lcp] === b[lcp]) lcp++
  let lcs = 0
  while (lcs < a.length - lcp && lcs < b.length - lcp && a[a.length - 1 - lcs] === b[b.length - 1 - lcs]) lcs++
  const existing = Array.from(el.children || [])

  if (existing.length !== a.length || (!lcp && !lcs)) {
    const frag = document.createDocumentFragment()
    b.forEach((ch, i) => frag.appendChild(makePopSpan(ch, i, opts)))
    el.replaceChildren(frag)
    return
  }

  const oldMidStart = lcp
  const oldMidEnd = a.length - lcs
  const suffixFirst = oldMidEnd < existing.length ? existing[oldMidEnd] : null
  for (let i = oldMidStart; i < oldMidEnd; i++) {
    try {
      existing[i].remove()
    } catch {}
  }
  const mid = b.slice(lcp, b.length - lcs)
  if (mid.length) {
    const frag = document.createDocumentFragment()
    mid.forEach((ch, i) => frag.appendChild(makePopSpan(ch, i, opts)))
    el.insertBefore(frag, suffixFirst || null)
  }
}

function captureRect(el) {
  try {
    const r = el.getBoundingClientRect()
    return r.width > 0 && r.height > 0 ? r : null
  } catch {
    return null
  }
}

function flipEl(el, from, opts = {}) {
  if (!from || !el) return
  try {
    const base = opts.baseTransform || 'none'
    const ms = opts.ms || 260
    el.style.transformOrigin = opts.origin || '0% 0%'
    el.style.transition = 'none'
    el.style.transform = base
    void el.offsetWidth
    const to = el.getBoundingClientRect()
    if (!(to.width > 0 && to.height > 0)) {
      el.style.transition = ''
      el.style.transform = ''
      el.style.transformOrigin = ''
      return
    }
    const sx = from.width / to.width
    const sy = from.height / to.height
    const dx = from.left - to.left
    const dy = from.top - to.top
    if (Math.abs(sx - 1) < 0.012 && Math.abs(sy - 1) < 0.012 && Math.abs(dx) < 1.2 && Math.abs(dy) < 1.2) {
      el.style.transition = ''
      el.style.transform = ''
      el.style.transformOrigin = ''
      return
    }
    el.style.transform = opts.makeTransform ? opts.makeTransform(sx, sy, dx, dy) : `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`
    void el.offsetWidth
    el.style.transition = `transform ${ms}ms cubic-bezier(0.2, 0.8, 0.25, 1)`
    el.style.transform = base
    let done = false
    const finish = () => {
      if (done) return
      done = true
      try {
        el.style.transition = ''
        el.style.transform = ''
        el.style.transformOrigin = ''
      } catch {}
    }
    el.addEventListener('transitionend', function h(e) {
      if (e.target === el) {
        el.removeEventListener('transitionend', h)
        finish()
      }
    })
    setTimeout(finish, ms + 140)
  } catch {}
}

let capsuleAnimSeq = 0
function animateCapsuleSize(el, from, opts = {}) {
  if (!el || !from) return
  try {
    const ms = opts.ms || 280
    const ease = opts.easing || 'cubic-bezier(0.2, 0.8, 0.25, 1)'
    const seq = String(++capsuleAnimSeq)
    el.dataset.capsuleAnim = seq
    el.style.transition = 'none'
    el.style.width = ''
    el.style.height = ''
    void el.offsetWidth
    const to = el.getBoundingClientRect()
    if (!(to.width > 0 && to.height > 0)) return
    const dw = Math.abs(to.width - from.width)
    const dh = Math.abs(to.height - from.height)
    if (dw < 0.8 && dh < 0.8) {
      el.style.transition = ''
      return
    }
    el.style.width = from.width + 'px'
    el.style.height = from.height + 'px'
    void el.offsetWidth
    el.style.transition = `width ${ms}ms ${ease}, height ${ms}ms ${ease}`
    el.style.width = to.width + 'px'
    el.style.height = to.height + 'px'
    const finish = () => {
      if (el.dataset.capsuleAnim !== seq) return
      el.style.transition = ''
      el.style.width = ''
      el.style.height = ''
      delete el.dataset.capsuleAnim
    }
    const onEnd = (e) => {
      if (e.target !== el) return
      if (e.propertyName === 'width' || e.propertyName === 'height') {
        el.removeEventListener('transitionend', onEnd)
        finish()
      }
    }
    el.addEventListener('transitionend', onEnd)
    setTimeout(() => { try { el.removeEventListener('transitionend', onEnd) } catch {} finish() }, ms + 140)
  } catch {}
}

function expandBannerNatural() {
  const el = els.banner
  if (!el) return
  try {
    const from = captureRect(el) || { width: 64, height: el.getBoundingClientRect().height || 64 }
    el.style.transition = 'none'
    el.style.width = ''
    el.style.height = ''
    void el.offsetWidth
    const to = el.getBoundingClientRect()
    if (!(to.width > 0 && to.height > 0)) return
    const seq = String(++capsuleAnimSeq)
    el.dataset.capsuleAnim = seq
    el.style.width = from.width + 'px'
    el.style.height = from.height + 'px'
    void el.offsetWidth
    el.style.transition = 'width 340ms cubic-bezier(0.2, 0.8, 0.25, 1), height 340ms cubic-bezier(0.2, 0.8, 0.25, 1)'
    el.style.width = to.width + 'px'
    el.style.height = to.height + 'px'
    setTimeout(() => {
      try {
        if (el.dataset.capsuleAnim !== seq) return
        el.style.transition = ''
        el.style.width = ''
        el.style.height = ''
        delete el.dataset.capsuleAnim
      } catch {}
    }, 380)
    requestAnimationFrame(resizeBanner)
  } catch {}
}

function islandOrigin() {
  if (dock === 'top-left') return '0% 0%'
  if (dock === 'bottom-left') return '0% 100%'
  if (dock === 'bottom-right') return '100% 100%'
  return '100% 0%'
}

let islandReplyShown = ''
let islandSig = ''

function setIslandYouText(text) {
  const next = String(text || '')
  if (next === islandYouShown) return
  const prev = islandYouShown
  islandYouShown = next
  renderPoppingText(els.islandYou, prev, next, { chunk: 1, step: 22, maxDelay: 520 })
}

function setIslandReplyText(text) {
  const next = String(text || '')
  if (next === islandReplyShown) return
  const prev = islandReplyShown
  islandReplyShown = next
  if (!next) {
    if (els.islandReply) els.islandReply.textContent = ''
    return
  }
  renderPoppingText(els.islandReply, prev, next, { chunk: 2, step: 42, maxDelay: 1000 })
}

function updateIsland() {
  const el = els.island
  if (!el) return
  const reply = (els.replyLine?.textContent || '').trim()
  const you = (els.youLine?.textContent || '').trim()
  let view = 'listen'
  let label = '我在'
  let youText = ''
  let replyText = ''
  if (state === 'listening') {
    view = 'listen'
    const man = manualListen || !!(rec && rec.manual)
    label = man ? '我在听' : pendingPrefix ? '你继续' : rec && rec.followUp ? '我在听… 接着说' : '我在听'
    youText = you && you !== '…' ? you : ''
  } else if (state === 'enroll') {
    const total = ENROLL_STEPS.length
    const stepNo = enroll ? Math.min(enroll.step + 1, total) : 1
    const prompt = (els.stateLine?.textContent || '').trim() || '跟着提示读'
    const tip = (els.toolLine?.textContent || '').trim()
    view = 'reply'
    label = '训练'
    replyText = `${prompt}\n第 ${stepNo}/${total} 遍` + (tip ? ` · ${tip}` : '')
  } else if (state === 'thinking') {
    view = 'think'
    label = '在想'
    youText = you && you !== '…' ? you : ''
  } else if (state === 'speaking') {
    label = '在说'
    if (reply) {
      view = 'reply'
      replyText = reply
    } else {
      view = 'think'
      youText = you && you !== '…' ? you : ''
    }
  } else if (state === 'error') {
    view = 'reply'
    label = '出错'
    replyText = reply || (els.stateLine?.textContent || '').trim() || '出了点问题'
  } else if (state === 'done') {
    label = '说完了'
    const t = reply || (els.stateLine?.textContent || '').trim()
    if (t) {
      view = 'reply'
      replyText = t
    } else {
      view = 'listen'
    }
  } else {
    view = 'listen'
    label = '我在'
  }
  const rLen = replyText.replace(/\s+/g, '').length
  const long = rLen > 300 ? 'xl' : rLen > 170 ? 'long' : ''
  const sig = [state, dock, view, label, youText, replyText, long].join('\u0001')
  if (sig === islandSig) return
  const canAnim = state !== 'idle' && document.body.dataset.mode === 'active' && !document.body.classList.contains('summoning') && !document.body.classList.contains('summon-pending') && performance.now() - shownAt > 60
  const from = canAnim ? captureRect(el) : null
  if (state === 'idle') {
    el.style.transition = ''
    el.style.width = ''
    el.style.height = ''
  }
  islandSig = sig
  el.dataset.view = view
  el.dataset.long = long
  if (els.islandLabel) els.islandLabel.textContent = label
  el.classList.toggle('has-you', !!youText)
  el.classList.toggle('has-reply', !!replyText)
  setIslandYouText(youText)
  setIslandReplyText(replyText)

  if (from) animateCapsuleSize(el, from, { ms: 280 })
}

let bannerYouShown = ''
let bannerYouLive = false
let bannerReplyShown = ''
let bannerSig = ''

function setBannerYouText(text, live) {
  const el = els.bannerYou
  if (!el) return
  const next = String(text || '')
  if (!live) {
    bannerYouLive = false
    bannerYouShown = next
    if (el.textContent !== next) el.textContent = next
    return
  }
  if (bannerYouLive && next === bannerYouShown) return
  const prev = bannerYouLive ? bannerYouShown : ''
  bannerYouLive = true
  bannerYouShown = next
  if (!next) {
    el.textContent = ''
    return
  }
  renderPoppingText(el, prev, next, { chunk: 1, step: 22, maxDelay: 520 })
}

function setBannerReplyText(text) {
  const el = els.bannerReply
  if (!el) return
  const next = String(text || '')
  if (next === bannerReplyShown) return
  const prev = bannerReplyShown
  bannerReplyShown = next
  if (!next) {
    el.textContent = ''
    return
  }
  renderPoppingText(el, prev, next, { chunk: 2, step: 42, maxDelay: 1000 })
}
function updateBanner() {
  const el = els.banner
  if (!el || CORNER_DOCKS.includes(dock)) return
  if (state === 'idle') return
  const youRaw = (els.youLine?.textContent || '').trim()
  const you = youRaw && youRaw !== '…' ? youRaw : ''
  const reply = (els.replyLine?.textContent || '').trim()
  const stateLine = (els.stateLine?.textContent || '').trim()
  const toolLine = (els.toolLine?.textContent || '').trim()
  let view = 'listen'
  let label = '我在…'
  let youMode = 'none'
  let youText = ''
  let replyText = ''
  if (state === 'enroll') {
    const total = ENROLL_STEPS.length
    const stepNo = enroll ? Math.min(enroll.step + 1, total) : 1
    view = 'reply'
    label = '训练'
    youMode = 'plain'
    youText = `训练 ${stepNo}/${total}` + (toolLine ? ` · ${toolLine}` : '')
    replyText = stateLine || '跟着提示读'
  } else if (state === 'thinking') {
    view = 'think'
    label = '在想…'
    if (you) {
      youMode = 'live'
      youText = you
    }
  } else if (state === 'error') {
    view = 'reply'
    if (you) {
      youMode = 'plain'
      youText = '你：' + you
    }
    replyText = reply || stateLine || '出了点问题'
  } else if (state === 'speaking' || state === 'done') {
    const hasReply = !!reply || (state === 'done' && !!stateLine)
    if (hasReply) {
      view = 'reply'
      label = state === 'speaking' ? '在说…（说话可打断）' : '说完了'
      if (you) {
        youMode = 'plain'
        youText = '你：' + you
      }
      replyText = reply || stateLine || ''
    } else {
      view = 'think'
      label = state === 'speaking' ? '在说…' : '说完了'
      if (you) {
        youMode = 'live'
        youText = you
      }
    }
  } else if (state === 'listening') {
    const man = manualListen || !!(rec && rec.manual)
    label = man ? `在听…（${manualKeyLabel} 发送）` : pendingPrefix ? '在听，你继续…' : rec && rec.followUp ? '我在听…（接着说）' : '在听…'
    if (you) {
      youMode = 'live'
      youText = you
    }
  }
  const sig = [state, dock, view, label, youMode, youText, replyText].join('\u0001')
  if (sig === bannerSig) return
  const canAnim = document.body.dataset.mode === 'active' && !document.body.classList.contains('summoning') && !document.body.classList.contains('summon-pending') && performance.now() - shownAt > 60
  const from = canAnim ? captureRect(el) : null
  if (state === 'idle') {
    el.style.transition = ''
    el.style.width = ''
    el.style.height = ''
  }
  bannerSig = sig
  el.dataset.state = state
  el.dataset.view = view
  if (els.bannerLabel) els.bannerLabel.textContent = label
  el.classList.toggle('has-you', youMode !== 'none')
  if (youMode === 'live') setBannerYouText(youText, true)
  else if (youMode === 'plain') setBannerYouText(youText, false)
  else setBannerYouText('', false)
  if (replyText) setBannerReplyText(replyText)
  else setBannerReplyText('')

  if (from) animateCapsuleSize(el, from, { ms: 300 })
  requestAnimationFrame(resizeBanner)
}
let bannerRaf = 0
function resizeBanner() {
  if (!els.banner || CORNER_DOCKS.includes(dock) || state === 'idle') return

  if (document.body.classList.contains('summoning')) return
  try {
    const h = Math.ceil(els.banner.getBoundingClientRect().height) + 28
    window.dspa.bannerHeight?.(Math.max(92, h))
  } catch {}
}
function setupBannerObserver() {
  try {
    const ro = new ResizeObserver(() => resizeBanner())
    ro.observe(els.banner)
  } catch {}
  try {
    els.bannerOrb?.addEventListener('click', () => onOrbClick())
    els.bannerGear?.addEventListener('click', () => {
      try {
        window.dspa.openSettings()
      } catch {}
    })

    els.banner?.addEventListener('click', (e) => {
      if (state !== 'speaking') return
      if (e.target && e.target.closest && e.target.closest('button')) return
      stopSpeakingOnly('banner')
    })
  } catch {}
  updateBanner()
}
function setupIslandObserver() {
  try {
    const mo = new MutationObserver(() => {
      updateIsland()
      updateBanner()
    })
    mo.observe(els.replyLine, { childList: true, characterData: true, subtree: true })
    mo.observe(els.stateLine, { childList: true, characterData: true, subtree: true })
    mo.observe(els.youLine, { childList: true, characterData: true, subtree: true })
    if (els.toolLine) mo.observe(els.toolLine, { childList: true, characterData: true, subtree: true })

    els.island?.addEventListener('click', () => {
      if (state === 'speaking') stopSpeakingOnly('island')
      else if (state === 'listening') onOrbClick()
    })
  } catch {}
  updateIsland()
  updateBanner()
}

function downsampleTo16k(inp, srcRate) {
  const ratio = srcRate / 16000
  const outLen = Math.floor(inp.length / ratio)
  const out = new Float32Array(outLen)
  for (let i = 0; i < outLen; i++) {
    const start = Math.floor(i * ratio)
    const end = Math.min(inp.length, Math.floor((i + 1) * ratio))
    let s = 0
    let n = 0
    for (let j = start; j < end; j++) {
      s += inp[j]
      n++
    }
    out[i] = n ? s / n : 0
  }
  return out
}

async function stopWakeLoop() {
  const w = wake
  wake = null
  wakeStarting = false
  if (!w) return
  w.send = false
  try {
    w.proc.onaudioprocess = null
  } catch {}
  try {
    w.src.disconnect()
  } catch {}
  try {
    w.proc.disconnect()
  } catch {}
  try {
    if (w.el) w.el.pause()
  } catch {}
  try {
    w.stream && w.stream.getTracks().forEach((t) => t.stop())
  } catch {}
  try {
    if (w.ctx && w.ctx.state !== 'closed') await w.ctx.close().catch(() => {})
  } catch {}
}

async function startWakeLoop(opts = {}) {
  if (wake || wakeStarting) return
  if (wakeGuard) return
  if (!wakeEnabled || !wakeReady) return
  if (wakeTestMode && !opts.test) return
  if (!opts.test && state !== 'idle' && state !== 'done' && state !== 'error') return
  wakeStarting = true
  try {
    const ctx = new AudioContext()
    try {
      await ctx.resume()
    } catch {}
    let stream = null
    let el = null
    let src = null
    if (opts.audioEl) {
      el = opts.audioEl
      src = ctx.createMediaElementSource(el)
    } else {

      stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: true },
        video: false,
      })
      src = ctx.createMediaStreamSource(stream)
    }
    if (wake || (!wakeEnabled && !opts.test)) {

      try {
        stream && stream.getTracks().forEach((t) => t.stop())
        if (ctx.state !== 'closed') await ctx.close().catch(() => {})
      } catch {}
      return
    }
    const proc = ctx.createScriptProcessor(2048, 1, 1)
    const w = { stream, el, ctx, src, proc, send: true }
    proc.onaudioprocess = (ev) => {
      if (!wake || wake.proc !== proc || !w.send) return
      try {
        const inp = ev.inputBuffer.getChannelData(0)
        const out = downsampleTo16k(inp, ctx.sampleRate)
        if (out.length) window.dspa.wakeAudio(out)
      } catch {}
    }
    src.connect(proc)
    proc.connect(ctx.destination)
    wake = w
    if (el) {
      try {
        el.play()
      } catch {}
    }
    console.log('[wake] listening' + (opts.test ? ' (test)' : ''))
  } catch (e) {
    console.warn('[wake] start failed: ' + String(e?.message || e))
  } finally {
    wakeStarting = false
  }
}

async function startWakeTest(b64) {
  wakeTestMode = true
  try {
    const el = new Audio('data:audio/wav;base64,' + b64)
    el.preload = 'auto'
    console.log('[wake-test] start, feeding sample to KWS')
    await startWakeLoop({ audioEl: el, test: true })
  } catch (e) {
    console.warn('[wake-test] failed: ' + String(e?.message || e))
  }
}

function ensureActive() {
  if (document.body.dataset.mode !== 'active') {
    document.body.dataset.mode = 'active'
    document.body.dataset.state = state
    els.card.dataset.state = state

    document.body.classList.remove('morphing')
    void document.body.offsetWidth
    document.body.classList.add('morphing')
    if (morphTimer) clearTimeout(morphTimer)
    morphTimer = setTimeout(() => {
      document.body.classList.remove('morphing')
      morphTimer = null
    }, 680)
    try {
      window.dspa.setMode('active')
    } catch {}
  }
}

function describeTool(name, args) {
  const a = args || {}
  const cut = (s, n = 30) => {
    const t = String(s || '').replace(/\s+/g, ' ').trim()
    return t.length > n ? t.slice(0, n) + '…' : t
  }
  switch (name) {
    case 'run_shell':
      return '运行命令：' + cut(a.command)
    case 'read_file':
      return '读文件：' + cut(a.path)
    case 'write_file':
      return '写文件：' + cut(a.path)
    case 'list_dir':
      return '看目录：' + cut(a.path)
    case 'screenshot':
      return '截屏'
    case 'open_url':
      return '打开网页：' + cut(a.url)
    case 'open_app':
      return '打开应用：' + cut(a.app)
    case 'clipboard_get':
      return '读剪贴板'
    case 'clipboard_set':
      return '写剪贴板'
    case 'web_fetch':
      return '抓网页：' + cut(a.url)
    case 'web_search':
      return '搜索：' + cut(a.query)
    case 'subagent':
      return '派子智能体：' + cut(a.task)
    default:
      return name
  }
}

function onStage(s) {
  if (!s || !s.stage) return
  if (state === 'idle') {
    ensureActive()
    setState('thinking')
  }
  if (s.stage === 'asr') {
    if (state !== 'thinking') setState('thinking')
    els.stateLine.textContent = '在想…（在听写）'
    els.youLine.textContent = '…'
    els.toolLine.textContent = ''
    els.replyLine.textContent = ''
    els.metaLine.textContent = ''
    els.replayBtn.hidden = true
  } else if (s.stage === 'clean') {
    els.youLine.textContent = s.clean || s.raw || ''
    els.stateLine.textContent = '在想…'
  } else if (s.stage === 'think') {
    els.stateLine.textContent = '在想…'
  } else if (s.stage === 'tool') {
    els.toolLine.textContent = '· ' + describeTool(s.name, s.args)
    els.stateLine.textContent = '在想…'
  } else if (s.stage === 'tts') {
    if (s.reply) els.replyLine.textContent = s.reply
    els.stateLine.textContent = '准备说…'
  }
}

function buildMeta(res) {

  const b = (info && info.backends) || {}
  const bits = []
  if (b.brain === 'dsh') bits.push('DSH 主会话')
  else if (b.brain) bits.push('云端脑')
  if (b.asr === 'local') bits.push('本地听')
  else if (b.asr) bits.push('云端听')
  if (b.tts === 'local') bits.push('本地说')
  else if (b.tts) bits.push('云端说')
  return bits.join(' · ')
}

function cancelLazyJob() {
  if (ttsJobTurnId) {
    try {
      if (window.dspa.ttsCancel) window.dspa.ttsCancel({ turnId: ttsJobTurnId })
    } catch {}
    ttsJobTurnId = 0
  }
  lazyExpected = 0
  lazyNoMore = true
  playedSegs = 0
}

function stopAudio() {
  if (audioEl) {
    try {
      audioEl.onended = null
      audioEl.onerror = null
      audioEl.pause()
    } catch {}
    audioEl = null
  }
  audioPlaying = false
  pendingSegs.clear()
  nextPlayIndex = 0
}

function stopSpeakingOnly(why = 'key') {
  if (state !== 'speaking') return
  console.log(`[barge] stop speaking (${why})`)
  cancelLazyJob()
  stopAudio()

  activeTurnId = ++turnSeq
  setState('done')
  scheduleCollapse()
}

function stopBargeIn() {
  if (!barge) return
  const b = barge
  barge = null
  b.done = true
  try {
    if (b.t0 && performance.now() - b.t0 > 400) {
      console.log(`[barge] off dur=${Math.round(performance.now() - b.t0)}ms noise=${(b.noise || 0).toFixed(3)} maxRms=${(b.maxRms || 0).toFixed(3)} speech=${b.maxSpeech || 0}`)
    }
  } catch {}
  detachPcmRing(b)
  try {
    if (b.proc) {
      b.proc.onaudioprocess = null
      b.proc.disconnect()
    }
  } catch {}
  try {
    b.src && b.src.disconnect()
  } catch {}
  try {
    b.stream && b.stream.getTracks().forEach((t) => t.stop())
  } catch {}
  try {
    if (b.ctx && b.ctx.state !== 'closed') b.ctx.close().catch(() => {})
  } catch {}
}

function bargeRingSamples(b, maxSec = 2.4) {
  const len = b.ring ? b.ring.length : 0
  const n = Math.min(b.ringSt ? b.ringSt.filled : 0, Math.floor(maxSec * 16000), len)
  if (!n) return null
  const out = new Float32Array(n)
  const pos = b.ringSt.pos
  for (let i = 0; i < n; i++) out[i] = b.ring[(pos - n + i + len) % len]
  return out
}

function speechFrameScore(inp, fs) {
  const n = inp.length
  let mean = 0
  for (let i = 0; i < n; i++) mean += inp[i]
  mean /= n
  let e = 0
  let zc = 0
  let prev = -1
  for (let i = 0; i < n; i++) {
    const v = inp[i] - mean
    e += v * v
    const s = v >= 0 ? 1 : 0
    if (prev >= 0 && s !== prev) zc++
    prev = s
  }
  const rms = Math.sqrt(e / n)
  const zcr = zc / n
  if (rms < 0.02 || n < 256) return { ok: false, rms, zcr, period: 0 }
  const m = n >> 1
  const y = new Float32Array(m)
  for (let i = 0; i < m; i++) y[i] = (inp[2 * i] - mean + inp[2 * i + 1] - mean) * 0.5
  const fs2 = fs / 2
  const lagMin = Math.max(2, Math.floor(fs2 / 380))
  const lagMax = Math.min(m - 8, Math.ceil(fs2 / 90))
  let e0 = 0
  for (let i = 0; i < m; i++) e0 += y[i] * y[i]
  if (e0 <= 0) return { ok: false, rms, zcr, period: 0 }
  let best = 0
  for (let lag = lagMin; lag <= lagMax; lag++) {
    let s = 0
    let e1 = 0
    const cnt = m - lag
    for (let i = 0; i < cnt; i++) {
      s += y[i] * y[i + lag]
      e1 += y[i + lag] * y[i + lag]
    }
    if (e1 <= 0) continue
    const r = s / Math.sqrt(e0 * e1 + 1e-12)
    if (r > best) best = r
  }
  const ok = best >= 0.32 && zcr <= 0.09
  return { ok, rms, zcr, period: best }
}

function float32ToBase64(f) {
  const u = new Uint8Array(f.buffer, f.byteOffset, f.byteLength)
  let s = ''
  const CH = 0x8000
  for (let i = 0; i < u.length; i += CH) s += String.fromCharCode.apply(null, u.subarray(i, i + CH))
  return btoa(s)
}
function normSpeakText(s) {
  return String(s || '').replace(/[\s，,。.!！?？、；;：:""''“”‘’（）()【】\[\]—\-…~～]/g, '').toLowerCase()
}
async function verifyBargeSpeech(pre) {
  const r = await window.dspa.verifyBarge({ samplesB64: float32ToBase64(pre) })
  return { ok: !!(r && r.ok), text: String((r && r.text) || '').trim() }
}
function judgeBargeText(text) {
  const t = String(text || '').trim()
  if (!t) return false
  const n = normSpeakText(t)
  if (n.length < 2) return false
  if (/^(嗯+|啊+|哦+|噢+|呃+|额+|唉+|哈+|嘿+|哎+|喂+|唔+|em+|en+|ah+|oh+)$/i.test(n)) return false

  const reply = normSpeakText(els.replyLine ? els.replyLine.textContent : '')
  if (reply) {
    if (reply.includes(n)) return false
    if (n.length >= 6 && reply.includes(n.slice(0, Math.min(10, n.length)))) return false
  }
  return true
}

function startBargeIn() {
  if (!bargeInEnabled || barge || bargeStarting || noAec) return
  bargeStarting = true
  ;(async () => {
    let stream = null
    let ctx = null
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
      })
      if ((state !== 'speaking' && state !== 'done') || !bargeInEnabled || barge) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      ctx = new AudioContext()
      await ctx.resume().catch(() => {})
      const src = ctx.createMediaStreamSource(stream)
      const proc = ctx.createScriptProcessor(2048, 1, 1)
      const fs = ctx.sampleRate || 48000
      const b = { stream, ctx, src, proc, startedAt: performance.now(), t0: performance.now(), noise: 0, speech: 0, maxSpeech: 0, maxRms: 0, done: false, verifying: false, cooldownUntil: 0 }
      proc.onaudioprocess = (ev) => {
        if (b.done || barge !== b || b.verifying || performance.now() < (b.cooldownUntil || 0)) return
        try {
          const inp = ev.inputBuffer.getChannelData(0)
          let s = 0
          for (let i = 0; i < inp.length; i++) s += inp[i] * inp[i]
          const rms = Math.sqrt(s / inp.length)
          const el = performance.now() - b.startedAt
          if (rms > b.maxRms) b.maxRms = rms

          if (el < 450) {
            if (rms > b.noise) b.noise = rms
            return
          }

          const thr = Math.max(0.035, b.noise * 3 + 0.015)

          let sf = null
          if (rms > thr) sf = speechFrameScore(inp, fs)
          if (rms > thr && sf && sf.ok) {
            b.speech++
            if (b.speech > b.maxSpeech) b.maxSpeech = b.speech
            if (b.speech >= 6 && el > 900) {

              b.verifying = true
              const pre = bargeRingSamples(b, 2.2)
              console.log(`[barge] candidate rms=${rms.toFixed(3)} period=${sf.period.toFixed(2)} zcr=${sf.zcr.toFixed(3)} noise=${b.noise.toFixed(3)} at=${Math.round(el)}ms → ASR 复核`)
              verifyBargeSpeech(pre).then(({ ok, text }) => {
                if (b.done || barge !== b) return
                if (!ok || !judgeBargeText(text)) {
                  b.verifying = false
                  b.speech = 0
                  b.cooldownUntil = performance.now() + 2500
                  console.log(`[barge] 不像人声/是回声，不打断（ASR="${String(text || '').slice(0, 30)}"）`)
                  return
                }
                b.done = true
                const pre2 = bargeRingSamples(b, 3.0)
                console.log(`[barge] 人声确认 → 打断（ASR="${String(text).slice(0, 30)}"）`)
                stopBargeIn()
                cancelLazyJob()
                stopAudio()
                startListening({ barge: true, preRoll: pre2 })
              }).catch((e) => {
                if (b.done || barge !== b) return
                b.verifying = false
                b.speech = 0
                b.cooldownUntil = performance.now() + 2500
                console.log('[barge] 人声复核失败，不打断：' + String(e?.message || e))
              })
            }
          } else {
            b.speech = 0
          }
        } catch {}
      }
      src.connect(proc)
      proc.connect(ctx.destination)
      attachPcmRing(ctx, src, b)
      barge = b
      console.log('[barge] listening (AEC)')
    } catch (e) {
      console.log('[barge] start failed: ' + String(e?.message || e))
      try {
        stream && stream.getTracks().forEach((t) => t.stop())
      } catch {}
      try {
        ctx && ctx.close()
      } catch {}
    } finally {
      bargeStarting = false
    }
  })()
}

function resetAudioState() {
  cancelLazyJob()
  stopAudio()
  lastSegments = []
  gotAudioEvent = false
  resultReceived = false
  lazyNoMore = true
}

function clearFollowUp() {
  if (followUpTimer) {
    clearTimeout(followUpTimer)
    followUpTimer = null
  }
}
function scheduleFollowUp() {
  if (!followUpEnabled || state !== 'done' || lastTurnWasDismiss) return
  clearFollowUp()
  followUpTimer = setTimeout(() => {
    followUpTimer = null
    if (state !== 'done' || rec || starting) return
    if (document.body.classList.contains('window-hidden')) return
    let pre = null
    try {
      pre = barge ? bargeRingSamples(barge, 1.2) : null
      if (pre && pre.length) console.log(`[followup] preRoll ${(pre.length / 16000).toFixed(2)}s（续听，含开口前）`)
    } catch {}
    followUpPreRoll = pre
    console.log('[followup] listen')
    startListening({ followUp: true, preRoll: pre || undefined })
  }, 120)
}

function finishIfDone() {
  if (audioPlaying || pendingSegs.size > 0) return
  if (!resultReceived) return

  if (lazyExpected > 0 && !lazyNoMore && playedSegs < lazyExpected) return
  if (state === 'speaking') {
    setState('done')
    if (autoDismissPending) {

      autoDismissSoon(450)
    } else {
      scheduleCollapse()
      scheduleFollowUp()
    }
  }
}

function autoDismissSoon(ms = 450) {
  autoDismissPending = false
  clearFollowUp()
  if (autoDismissTimer) clearTimeout(autoDismissTimer)
  autoDismissTimer = setTimeout(() => {
    autoDismissTimer = null
    if (state === 'done' || state === 'speaking') {
      stopAudio()
      setState('idle')
    }
  }, ms)
}

function playNextAudio() {
  if (audioPlaying) return
  if (!pendingSegs.has(nextPlayIndex)) {
    if (resultReceived && pendingSegs.size > 0) {

      nextPlayIndex = Math.min(...pendingSegs.keys())
    } else {
      finishIfDone()
      return
    }
  }
  const b64 = pendingSegs.get(nextPlayIndex)
  if (!b64) {
    finishIfDone()
    return
  }
  pendingSegs.delete(nextPlayIndex)
  nextPlayIndex++
  audioPlaying = true
  let finished = false
  const done = (err) => {
    if (finished) return
    finished = true
    audioPlaying = false
    playedSegs++
    if (err) els.metaLine.textContent = (els.metaLine.textContent ? els.metaLine.textContent + ' · ' : '') + '（播放失败）'
    playNextAudio()
    finishIfDone()
  }
  try {
    const a = new Audio('data:audio/wav;base64,' + b64)
    a.volume = assistantVolume
    audioEl = a
    a.onended = () => done(false)
    a.onerror = () => done(true)
    a.play().catch(() => done(true))
  } catch {
    done(true)
  }
}

function onAudioSeg(a) {
  if (!a || !a.audioBase64) return

  if (state === 'done' || state === 'idle' || state === 'listening' || state === 'enroll') return
  if (a.turnId) ttsJobTurnId = a.turnId
  gotAudioEvent = true
  const idx = Number.isFinite(a.index) ? a.index : nextPlayIndex
  if (idx < nextPlayIndex) return
  if (!lastSegments[idx]) lastSegments[idx] = a.audioBase64
  pendingSegs.set(idx, a.audioBase64)
  ensureActive()
  if (state !== 'speaking') setState('speaking')
  els.stateLine.textContent = '在说… 点圆点可停'
  playNextAudio()
}

function scheduleCollapse(ms = 9000) {
  if (collapseTimer) clearTimeout(collapseTimer)
  collapseTimer = setTimeout(() => {
    if (state === 'done' || state === 'error') setState('idle')
  }, ms)
}

function applyResult(res) {

  if (res && res.turnId && res.turnId !== activeTurnId) {
    console.log(`[stale] drop result turn=${res.turnId} active=${activeTurnId}`)
    return
  }
  if (!res || !res.ok) {
    silentTurn = false
    cancelLazyJob()
    stopAudio()
    resultReceived = true
    lastSegments = []
    pendingPrefix = ''
    resumeCount = 0
    lastTurnWasDismiss = true
    autoDismissPending = false
    clearFollowUp()
    if (res && res.empty) {
      setState('idle')
      setIdleHint('没听清（或者没说话），再按一次试试')
      return
    }
    ensureActive()
    setState('error')
    els.stateLine.textContent = '出了点问题'
    els.toolLine.textContent = ''
    els.replyLine.textContent = (res && res.error) || '这一轮没跑通，看一下日志。'
    els.metaLine.textContent = ''
    els.replayBtn.hidden = true
    scheduleCollapse(7000)
    return
  }

  if (res.dismissed) {
    silentTurn = false
    stopAudio()
    resultReceived = true
    lastSegments = []
    pendingPrefix = ''
    resumeCount = 0
    lastTurnWasDismiss = true
    autoDismissPending = false
    clearFollowUp()
    ensureActive()
    setState('done')
    els.youLine.textContent = res.raw || ''
    els.stateLine.textContent = '好'
    els.toolLine.textContent = ''
    els.replyLine.textContent = res.reply || '哦'
    els.metaLine.textContent = ''
    els.replayBtn.hidden = true
    scheduleCollapse(1600)
    return
  }

  if (res.incomplete) {
    pendingPrefix = String(res.raw || pendingPrefix || '').trim()
    resumeCount++
    autoDismissPending = false
    ensureActive()
    setState('listening')
    els.youLine.textContent = pendingPrefix
    els.stateLine.textContent = '我在听，你继续…'
    els.toolLine.textContent = ''
    els.replyLine.textContent = ''
    els.replayBtn.hidden = true
    setTimeout(() => {
      if (state === 'listening' && !rec) startListening({ resume: true })
    }, 180)
    return
  }
  pendingPrefix = ''
  resumeCount = 0
  const isSilent = !!(res.silent || silentTurn)
  silentTurn = false
  lastTurnWasDismiss = false
  autoDismissPending = !!res.autoDismiss
  lastResult = res
  resultReceived = true
  ensureActive()
  els.youLine.textContent = res.clean || res.raw || ''
  els.toolLine.textContent = ''
  els.replyLine.textContent = res.reply || ''
  els.metaLine.textContent = buildMeta(res) + (res.ttsError ? ' · 语音失败' : '')

  const segs = Array.isArray(res.audioSegments) && res.audioSegments.length
    ? res.audioSegments
    : res.audioBase64
      ? [res.audioBase64]
      : []

  const lazy = !!res.ttsLazy && Number(res.ttsTotal) > 0
  if (lazy) {
    lazyExpected = Math.max(0, Number(res.ttsTotal) || 0)
    lazyNoMore = false
    playedSegs = 0
    ttsJobTurnId = res.turnId || activeTurnId
  } else {
    lazyExpected = 0
    lazyNoMore = true
    playedSegs = 0
  }
  if (lazy || segs.length) {
    if (segs.length) lastSegments = segs.slice()

    if (!gotAudioEvent && pendingSegs.size === 0 && segs.length) {
      for (let i = 0; i < segs.length; i++) pendingSegs.set(i, segs[i])
    }

    els.replayBtn.hidden = lazy || !lastSegments.length
    if (state !== 'speaking') setState('speaking')
    playNextAudio()
    finishIfDone()
  } else {
    lastSegments = []
    els.replayBtn.hidden = true
    setState('done')
    if (autoDismissPending) autoDismissSoon(900)
    else if (isSilent) scheduleCollapse()
    else {
      scheduleCollapse()
      scheduleFollowUp()
    }
  }
}

const SPEECH_RMS = 0.016
const SILENCE_MS = 2200
const SILENCE_MS_SHORT = 3000
const TS_ONLY_COMPLETE_MS = 2600
const TS_ONLY_INCOMPLETE_MS = 5000
const TS_ONLY_UNKNOWN_MS = 3800
const NO_SPEECH_MS = 9000
const MAX_RECORD_MS = 30000
const MANUAL_MAX_MS = 180000
const PROBE_SIL_MS = 700
const PROBE_MIN_VOICED = 600
const PCM_RING_SEC = 8

function probeCoversAll(r, now) {
  try { return (now - r.startAt) / 1000 <= PCM_RING_SEC - 0.6 } catch { return false }
}
const FOLLOWUP_NO_SPEECH_MS = 8000

function attachPcmRing(ctx, src, r) {
  try {
    const proc = ctx.createScriptProcessor(4096, 1, 1)
    const len = PCM_RING_SEC * 16000
    const ring = new Float32Array(len)
    const st = { pos: 0, filled: 0 }
    proc.onaudioprocess = (ev) => {
      if (r.stopping || r.discard) return
      try {
        const out = downsampleTo16k(ev.inputBuffer.getChannelData(0), ctx.sampleRate)
        for (let i = 0; i < out.length; i++) {
          ring[st.pos] = out[i]
          st.pos = (st.pos + 1) % len
          if (st.filled < len) st.filled++
        }
      } catch {}
    }
    src.connect(proc)
    proc.connect(ctx.destination)
    r.pcmProc = proc
    r.ring = ring
    r.ringSt = st
  } catch {}
}
function detachPcmRing(r) {
  try {
    if (r && r.pcmProc) {
      r.pcmProc.onaudioprocess = null
      r.pcmProc.disconnect()
    }
  } catch {}
  if (r) r.pcmProc = null
}
function ringToB64(r) {
  const len = r.ring ? r.ring.length : 0
  const n = Math.min(r.ringSt ? r.ringSt.filled : 0, len)
  if (!n) return ''
  const out = new Float32Array(n)
  const pos = r.ringSt.pos
  for (let i = 0; i < n; i++) out[i] = r.ring[(pos - n + i + len) % len]
  const u8 = new Uint8Array(out.buffer)
  let bin = ''
  const chunk = 0x8000
  for (let i = 0; i < u8.length; i += chunk) bin += String.fromCharCode.apply(null, u8.subarray(i, i + chunk))
  return btoa(bin)
}

function isConfidentComplete(text) {

  const raw = String(text || '').trim()
  if (!raw) return false
  const t = raw.replace(/[。.!！~～\s]+$/g, '')
  if (/[？?]$/.test(raw)) return true
  if (/^(好的|好|行|可以|嗯嗯|对|是的|ok|okay|拜拜|再见)$/i.test(t)) return true
  return false
}

function cleanupRec(discard = true) {
  manualListen = false
  if (!rec) return
  const r = rec
  rec = null
  if (r.timer) clearInterval(r.timer)
  detachPcmRing(r)
  r.discard = discard
  try {
    if (r.el) r.el.pause()
  } catch {}
  try {
    if (r.recorder && r.recorder.state !== 'inactive') r.recorder.stop()
  } catch {}
  try {
    r.stream && r.stream.getTracks().forEach((t) => t.stop())
  } catch {}
  try {
    if (r.ctx && r.ctx.state !== 'closed') r.ctx.close().catch(() => {})
  } catch {}
}

async function startListening(opts = {}) {
  if (starting || rec) return
  starting = true
  if (opts.manual) manualListen = true
  else if (!opts.resume && !opts.followUp) manualListen = false
  if (opts.silent) silentTurn = true
  else if (!opts.resume && !opts.followUp) silentTurn = false
  const isManual = !!opts.manual || manualListen

  if (!opts.resume) {
    pendingPrefix = ''
    resumeCount = 0
    autoDismissPending = false
    if (autoDismissTimer) {
      clearTimeout(autoDismissTimer)
      autoDismissTimer = null
    }
    activeTurnId = ++turnSeq
    liveSeq++
  }
  if (info?.wakeDebug) {
    try {
      window.dspa.wakeDebugSave()
    } catch {}
  }

  if (!opts.preRoll && opts.wake) {
    try {
      const b64 = await window.dspa.wakePreRoll?.()
      if (b64) {
        const bin = atob(b64)
        const u = new Uint8Array(bin.length)
        for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i)
        const view = new Float32Array(u.buffer, u.byteOffset, Math.floor(u.byteLength / 4))
        opts.preRoll = new Float32Array(view)
        console.log(`[wake] preRoll ${(opts.preRoll.length / 16000).toFixed(2)}s（含喊名字那半句）`)
      }
    } catch (e) {
      console.log('[wake] preRoll failed: ' + String(e?.message || e))
    }
  }
  try {
    if (opts.followUp && !opts.preRoll && barge) {
      const pre = bargeRingSamples(barge, 1.2)
      if (pre && pre.length) {
        opts.preRoll = pre
        console.log(`[followup] preRoll ${(pre.length / 16000).toFixed(2)}s（续听，补开头）`)
      }
    }
  } catch {}
  try {
    stopBargeIn()
  } catch {}
  resetAudioState()
  lastResult = null
  els.replayBtn.hidden = true
  let preRollFetched = false
  const fetchPreRoll = async () => {
    if (opts.preRoll || opts.resume || opts.followUp || preRollFetched) return
    preRollFetched = true
    try {
      const b64 = await window.dspa.wakePreRoll?.()
      if (!b64) return
      const bin = atob(b64)
      const u = new Uint8Array(bin.length)
      for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i)
      const view = new Float32Array(u.buffer, u.byteOffset, Math.floor(u.byteLength / 4))
      opts.preRoll = new Float32Array(view)
      console.log(`[hotkey] preRoll ${(opts.preRoll.length / 16000).toFixed(2)}s（含按键前）`)
    } catch (e) {
      console.log('[hotkey] preRoll failed: ' + String(e?.message || e))
    }
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: !noAec, noiseSuppression: !noAec, autoGainControl: true },
      video: false,
    })
    await fetchPreRoll()
    try { await stopWakeLoop() } catch {}
    const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : ''
    const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined)
    const ctx = new AudioContext()
    try {
      await ctx.resume()
    } catch {}
    const analyser = ctx.createAnalyser()
    analyser.fftSize = 1024
    const srcNode = ctx.createMediaStreamSource(stream)
    srcNode.connect(analyser)
    const r = {
      stream,
      recorder,
      ctx,
      analyser,
      mime,
      chunks: [],
      spoke: false,
      voicedMs: 0,
      startAt: performance.now(),
      lastVoice: performance.now(),
      fixedMs: Number(opts.fixedMs || 0),
      followUp: !!opts.followUp,
      barge: !!opts.barge,
      manual: isManual,
      silent: silentTurn,
      micSpoke: false,
      selftest: !!opts.selftest,
      liveBusy: false,
      lastLiveAt: 0,
      stopping: false,
      discard: false,
      timer: null,
      buf: new Float32Array(analyser.fftSize),

      noiseSamples: [],
      noise: 0,
      thr: 0.02,
      speechFrames: 0,
      maxRms: 0,
    }
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size) r.chunks.push(e.data)
    }
    recorder.onstop = () => onRecorderStop(r)
    recorder.start(120)
    rec = r
    attachPcmRing(ctx, srcNode, r)

    if (opts.preRoll && opts.preRoll.length) {
      try {
        const pr = opts.preRoll
        const len = r.ring.length
        const n = Math.min(pr.length, len)
        for (let i = 0; i < n; i++) r.ring[i] = pr[pr.length - n + i]
        r.ringSt.pos = n % len
        r.ringSt.filled = n
        r.spoke = true
        r.speechFrames = 3
        r.voicedMs = Math.min(2000, Math.round((n / 16000) * 1000))
        r.lastVoice = performance.now() - 120
        console.log(`[preRoll] listening with preRoll=${(n / 16000).toFixed(2)}s${opts.barge ? '（打断）' : opts.wake ? '（唤醒）' : opts.followUp ? '（续听）' : '（热键）'}`)
      } catch {}
    }
    console.log(`[rec] start mime=${mime || '(default)'} state=${recorder.state} fixedMs=${r.fixedMs}`)

    if (!expandTimer && !document.body.classList.contains('summon-pending')) ensureActive()
    setState('listening')
    els.youLine.textContent = pendingPrefix || ''
    els.toolLine.textContent = ''
    els.replyLine.textContent = ''
    els.metaLine.textContent = ''
    els.replayBtn.hidden = true
    if (pendingPrefix) els.stateLine.textContent = '我在听，你继续…'
    else if (opts.followUp) els.stateLine.textContent = '我在听… 接着说'
    if (opts.followUp) {
      console.log('[followup] listening started')
      wakeChime()
    }
    r.timer = setInterval(() => onVadTick(r), 60)
  } catch (e) {
    ensureActive()
    setState('error')
    els.stateLine.textContent = '麦克风打不开'
    els.replyLine.textContent = '检查一下麦克风权限/设备：' + String(e?.message || e).slice(0, 160)
    els.metaLine.textContent = ''
    els.replayBtn.hidden = true
    scheduleCollapse(8000)
  } finally {
    starting = false
  }
}

async function startVadTest(b64) {
  if (starting || rec) return
  starting = true
  resetAudioState()
  lastResult = null
  els.replayBtn.hidden = true
  try {
    const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : ''
    const ctx = new AudioContext()
    try {
      await ctx.resume()
    } catch {}
    const analyser = ctx.createAnalyser()
    analyser.fftSize = 1024
    const el = new Audio('data:audio/wav;base64,' + b64)
    el.preload = 'auto'
    const src = ctx.createMediaElementSource(el)
    const dest = ctx.createMediaStreamDestination()
    src.connect(analyser)
    src.connect(dest)
    const stream = dest.stream
    const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined)
    const r = {
      stream,
      recorder,
      ctx,
      analyser,
      mime,
      el,
      chunks: [],
      spoke: false,
      voicedMs: 0,
      startAt: performance.now(),
      lastVoice: performance.now(),
      fixedMs: 0,
      selftest: true,
      vadTest: true,
      stopping: false,
      discard: false,
      timer: null,
      buf: new Float32Array(analyser.fftSize),
      noiseSamples: [],
      noise: 0,
      thr: 0.02,
      speechFrames: 0,
      maxRms: 0,
    }
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size) r.chunks.push(e.data)
    }
    recorder.onstop = () => onRecorderStop(r)
    recorder.start(120)
    rec = r
    attachPcmRing(ctx, src, r)
    console.log('[rec] vadTest start mime=' + (mime || '(default)'))
    ensureActive()
    setState('listening')
    els.youLine.textContent = pendingPrefix || ''
    els.toolLine.textContent = ''
    els.replyLine.textContent = ''
    els.metaLine.textContent = ''
    els.replayBtn.hidden = true
    r.timer = setInterval(() => onVadTick(r), 60)
    try {
      await el.play()
    } catch (e) {
      console.log('[rec] vadTest play failed: ' + String(e?.message || e))
    }
  } catch (e) {
    ensureActive()
    setState('error')
    els.stateLine.textContent = 'VAD 自测失败'
    els.replyLine.textContent = String(e?.message || e).slice(0, 220)
    els.metaLine.textContent = ''
    scheduleCollapse(9000)
  } finally {
    starting = false
  }
}

function startLiveProbe(r) {
  if (!r || r.stopping || r.liveBusy || r.vadTest || r.selftest) return
  const b64 = ringToB64(r)
  if (!b64) return
  r.liveBusy = true
  r.lastLiveAt = performance.now()
  const seq = ++liveSeq
  window.dspa
    .probe(b64, pendingPrefix)
    .then((res) => {
      r.liveBusy = false
      if (!rec || rec !== r || r.stopping || seq !== liveSeq) return
      const txt = String((res && res.raw) || '').trim()
      if (!txt) return
      r.liveText = txt
      if (state === 'listening' && rec === r && !r.stopping) {
        if (els.youLine.textContent !== txt) els.youLine.textContent = txt
        updateIsland()
      }
    })
    .catch(() => {
      r.liveBusy = false
    })
}

function startProbe(r) {
  if (!r || r.stopping || r.probeState === 'running' || r.probeState === 'done') return
  const b64 = ringToB64(r)
  if (!b64) return
  r.probeState = 'running'
  r.probeSeq = (r.probeSeq || 0) + 1
  const seq = r.probeSeq
  const t0 = performance.now()
  window.dspa
    .probe(b64, pendingPrefix)
    .then((res) => {
      if (!rec || rec !== r || r.stopping || seq !== r.probeSeq) return
      r.probeState = 'done'
      r.probeMs = Math.round(performance.now() - t0)
      if (!res || !res.ok) {
        r.probeIntent = ''
        r.probeText = ''
        r.probeTsOnly = false
        r.probeTurn = ''
        return
      }
      r.probeText = res.raw || ''
      r.probeTsOnly = !!res.tsOnly
      r.probeTurn = res.turn && res.turn.label ? res.turn.label : ''

      const ruleIntent = res.intent || 'normal'
      const tsLabel = res.turn && res.turn.label ? res.turn.label : ''
      const conf = isConfidentComplete(r.probeText)
      let decision = 'normal'
      if (ruleIntent === 'dismiss') decision = 'dismiss'
      else if (ruleIntent === 'incomplete') decision = 'incomplete'

      else if (tsLabel === 'incomplete') decision = 'incomplete'
      else if (conf) decision = 'complete'
      else if (tsLabel === 'complete') decision = 'complete'

      const bargeText = String(r.probeText || '').trim()
      const explicitBye =
        r.barge &&
        (/(退下|走吧|你走吧|拜拜|再见|晚安|休息吧|没喊你|没叫你|不是喊你|不是叫你|没在喊你|没在叫你|没跟你说话)/.test(bargeText) ||
          /^(行[了]?[，,、\s]*)?(不用了|算了|没事了|没事|取消|别折腾了)[。.!！~～\s]*$/i.test(bargeText)) &&
        !/(帮我|帮忙|查|打开|搜|播放|提醒|写|发|买|订|告诉|问|找|切|调|继续|开始|做|弄|改|删|加|设|记得|顺便)/.test(bargeText)
      if (explicitBye) {
        console.log(`[barge] 明确退下：raw="${bargeText}" → 静默退下（不回话、不发 DSH）`)
        r.probeIntent = 'dismiss'
        r.probeTs = tsLabel
        r.stopping = true
        r.turnId = ++turnSeq
        activeTurnId = r.turnId
        if (r.timer) clearInterval(r.timer)
        cancelListening('')
        return
      }

      const bargeStopOnly =
        r.barge &&
        (ruleIntent === 'dismiss' ||
          /^(好|好了|好了好了|行|行了|行了行了|嗯|嗯嗯|哦|哦哦|停|停下|停一下|可以了|知道了|收到|收到啦|别念了|别说了|够了|打住|ok|okay)[。.!！~～\s]*$/i.test(
            bargeText,
          ))
      if (bargeStopOnly) {
        console.log(`[barge] 只停朗读 → 继续听你说话：raw="${bargeText}"`)
        r.probeState = ''
        r.probeSeq = (r.probeSeq || 0) + 1
        r.probeIntent = ''
        r.probeText = ''
        r.voicedMs = 0
        r.spoke = false
        r.micSpoke = false
        r.speechFrames = 0
        r.liveBusy = false
        r.lastLiveAt = 0
        liveSeq++
        if (r.ringSt) {
          r.ringSt.filled = 0
          r.ringSt.pos = 0
        }
        r.startAt = performance.now()
        r.lastVoice = performance.now()
        r.followUp = true
        try {
          els.youLine.textContent = ''
          els.stateLine.textContent = '我在听… 你说'
          updateIsland()
          updateBanner()
        } catch {}
        return
      }
      r.probeIntent = decision
      r.probeTs = tsLabel
      console.log(`[probe] ${r.probeMs}ms raw="${r.probeText}" rule=${ruleIntent} ts=${tsLabel || '-'} conf=${conf} → ${decision}`)

      if (decision === 'dismiss') {
        r.earlyText = r.probeText
        stopAndSendProbe(r)
        return
      }

      try {
        if (r.probeText) {
          els.youLine.textContent = r.probeText
          els.stateLine.textContent = decision === 'incomplete' ? '我在听，你继续…' : '在听…'
          updateIsland()
          updateBanner()
        }
      } catch {}
    })
    .catch(() => {
      if (rec === r && seq === r.probeSeq) r.probeState = ''
    })
}

function stopAndSendProbe(r) {
  if (!r || r.stopping) return
  r.stopping = true
  r.turnId = ++turnSeq
  activeTurnId = r.turnId
  if (r.timer) clearInterval(r.timer)
  detachPcmRing(r)
  const text = String(r.earlyText || r.probeText || '').trim()
  cleanupRec(true)
  setState('thinking')
  els.youLine.textContent = text || '…'
  els.stateLine.textContent = '在想…'
  ;(async () => {
    try {
      const res = await window.dspa.turn(new Uint8Array(0), 'audio/webm', { prefix: text, prefixOnly: true, force: true, silent: !!r.silent, turnId: r.turnId })
      applyResult(res)
    } catch (e) {
      silentTurn = false
      ensureActive()
      setState('error')
      els.replyLine.textContent = '出了点问题：' + String(e?.message || e).slice(0, 200)
      scheduleCollapse(7000)
    }
  })()
}

function onVadTick(r) {
  if (!rec || rec !== r || r.stopping) return
  try {
    r.analyser.getFloatTimeDomainData(r.buf)
    let sum = 0
    for (let i = 0; i < r.buf.length; i++) sum += r.buf[i] * r.buf[i]
    const rms = Math.sqrt(sum / r.buf.length)
    const now = performance.now()
    const elapsed = now - r.startAt
    if (rms > r.maxRms) r.maxRms = rms

    if (r.noiseSamples.length < 4 || elapsed < 260) {
      r.noiseSamples.push(rms)
      if (elapsed >= 240 && r.noiseSamples.length >= 3) {
        const sorted = [...r.noiseSamples].sort((a, b) => a - b)
        const med = sorted[Math.floor(sorted.length / 2)]
        r.noise = med
        r.thr = Math.max(0.02, med * 2.5 + 0.008)
      }
    }
    if (rms > r.thr) {
      r.speechFrames++
      r.voicedMs = (r.voicedMs || 0) + 60
      if (r.speechFrames >= 3) {
        r.spoke = true
        r.micSpoke = true
        r.lastVoice = now

        if (r.probeState === 'running' || r.probeState === 'done' || r.probeState === 'idle') {
          r.probeSeq = (r.probeSeq || 0) + 1
          r.probeState = ''
          r.probeText = ''
          r.probeIntent = ''
        }

        if (!probeAsrOff && !r.fixedMs && (r.voicedMs || 0) >= 450 && !r.liveBusy && now - (r.lastLiveAt || 0) > 700 && !r.stopping) {
          startLiveProbe(r)
        }
      }
    } else {
      r.speechFrames = 0
    }
    if (r.fixedMs > 0) {
      if (elapsed >= r.fixedMs) stopAndSend()
      return
    }

    if (r.manual) {
      if (elapsed > MANUAL_MAX_MS) {
        console.log('[manual] max duration → send')
        stopAndSend({ manual: true })
      }
      return
    }

    if (r.spoke) {
      const sil = now - r.lastVoice
      if (sil >= PROBE_SIL_MS && (!r.probeState || r.probeState === 'idle') && (r.voicedMs || 0) >= PROBE_MIN_VOICED && !r.stopping) startProbe(r)
      const tsOnlyDone = r.probeState === 'done' && r.probeTsOnly === true
      if (tsOnlyDone) {
        const tl = r.probeTurn || ''
        const lim = tl === 'incomplete' ? TS_ONLY_INCOMPLETE_MS : tl === 'complete' ? TS_ONLY_COMPLETE_MS : TS_ONLY_UNKNOWN_MS
        if (sil > lim) {
          stopAndSend()
          return
        }
      }
      const probeReady = r.probeState === 'done' && !!r.probeText
      const pTxt = probeReady ? r.probeText : ''
      const pLen = pTxt.replace(/\s+/g, '').length

      const wakeLeadShort = pLen <= 6 && /^(小鲸鱼|鲸鲸)[，,、\s]*[你我他她它这那][。.!！?？~～\s]*$/i.test(pTxt)
      const contEnd = probeReady && (/(然后|还有|但是|不过|所以|因为|而且|或者|就是|那个|我想|我觉得|我打算|顺便|另外|再就是|[，,、…])[。.!！?？~～\s]*$/.test(pTxt) || wakeLeadShort)

      const mayContinue = probeReady && (r.probeIntent === 'incomplete' || r.probeIntent === 'uncertain' || contEnd)
      const probePending = !probeReady && (!r.probeState || r.probeState === 'running' || r.probeState === 'idle')
      const silLimit = tsOnlyDone
        ? 1e9
        : mayContinue
          ? 5000
        : probePending
          ? 4500
          : r.probeIntent === 'normal' || pendingPrefix || (r.voicedMs || 0) < 800
            ? 3600
            : SILENCE_MS

      const earlyMs = r.probeIntent === 'complete' && !contEnd ? 3000 : silLimit
      if (probeReady && !contEnd && sil > earlyMs && (r.probeIntent === 'complete' || r.probeIntent === 'normal' || r.probeIntent === 'uncertain')) {
        r.earlyText = pTxt
        if (probeCoversAll(r, now)) {
          stopAndSendProbe(r)
        } else {
          console.log(`[probe] 录音 ${((now - r.startAt) / 1000).toFixed(1)}s > ${PCM_RING_SEC}s，probe 只有尾部 → 整段 ASR`)
          stopAndSend()
        }
        return
      }
      if (sil > silLimit) {

        if (probeReady && !contEnd && (r.probeIntent === 'normal' || r.probeIntent === 'uncertain' || r.probeIntent === 'complete')) {
          r.earlyText = pTxt
          if (probeCoversAll(r, now)) stopAndSendProbe(r)
          else {
            console.log(`[probe] 录音 ${((now - r.startAt) / 1000).toFixed(1)}s > ${PCM_RING_SEC}s，probe 只有尾部 → 整段 ASR`)
            stopAndSend()
          }
        } else if (r.barge && !r.micSpoke && !r.probeText && now - r.startAt < 7500) {

          console.log('[barge] empty after barge → keep listening')
          r.probeState = ''
          r.probeSeq = (r.probeSeq || 0) + 1
          r.probeIntent = ''
          r.lastVoice = now
        } else {
          stopAndSend()
        }
      }
    } else if (!r.spoke && elapsed > (r.followUp ? FOLLOWUP_NO_SPEECH_MS : NO_SPEECH_MS)) {
      if (r.followUp) {

        console.log('[followup] timeout → idle')
        cancelListening('')
      } else if (pendingPrefix) {

        stopAndSendPrefix()
      } else {
        cancelListening('没听到声音，再按一次试试')
      }
    } else if (elapsed > MAX_RECORD_MS) {
      stopAndSend()
    }
  } catch {}
}

function stopAndSend(opts = {}) {
  if (!rec || rec.stopping) return
  const r = rec
  r.stopping = true
  r.manualSend = !!opts.manual
  r.turnId = ++turnSeq
  activeTurnId = r.turnId
  if (r.timer) clearInterval(r.timer)
  console.log(`[rec] stopAndSend recorder.state=${r.recorder.state} chunks=${r.chunks.length} elapsed=${Math.round(performance.now() - r.startAt)} noise=${r.noise.toFixed(3)} thr=${r.thr.toFixed(3)} max=${r.maxRms.toFixed(3)} spoke=${r.spoke}`)
  setState('thinking')
  els.youLine.textContent = '…'
  els.stateLine.textContent = '在想…'
  try {
    if (r.recorder.state !== 'inactive') r.recorder.stop()
    else onRecorderStop(r)
  } catch {
    onRecorderStop(r)
  }
}

function stopAndSendPrefix() {
  const prefix = pendingPrefix
  if (!prefix) {
    cancelListening('没听到声音，再按一次试试')
    return
  }
  pendingPrefix = ''
  resumeCount = 0
  cleanupRec(true)
  setState('thinking')
  els.youLine.textContent = prefix
  els.stateLine.textContent = '在想…'
  ;(async () => {
    try {
      const res = await window.dspa.turn(new Uint8Array(0), 'audio/webm', { prefix, prefixOnly: true, force: true, silent: silentTurn })
      applyResult(res)
    } catch (e) {
      silentTurn = false
      ensureActive()
      setState('error')
      els.replyLine.textContent = '出了点问题：' + String(e?.message || e).slice(0, 200)
      scheduleCollapse(7000)
    }
  })()
}

function cancelListening(msg) {
  const r = rec
  if (r) console.log(`[rec] cancel elapsed=${Math.round(performance.now() - r.startAt)} noise=${r.noise.toFixed(3)} thr=${r.thr.toFixed(3)} max=${r.maxRms.toFixed(3)} msg=${msg || ''}`)
  silentTurn = false
  cleanupRec(true)
  if (r) {
    try {
      r.recorder.onstop = null
    } catch {}
  }
  setState('idle')
  if (msg) setIdleHint(msg)
}

async function onRecorderStop(r) {
  if (r.timer) clearInterval(r.timer)
  detachPcmRing(r)
  try {
    if (r.el) r.el.pause()
  } catch {}
  try {
    r.stream.getTracks().forEach((t) => t.stop())
  } catch {}
  try {
    if (r.ctx && r.ctx.state !== 'closed') r.ctx.close().catch(() => {})
  } catch {}
  if (rec === r) rec = null
  const wasManual = !!r.manual || !!r.manualSend
  const wasSilent = !!r.silent
  manualListen = false
  if (r.discard) return
  try {
    const blob = new Blob(r.chunks, { type: r.mime || 'audio/webm' })
    console.log(`[rec] onstop chunks=${r.chunks.length} blob=${blob.size} type=${blob.type}${wasSilent ? ' silent' : ''}`)
    if (!blob.size) {
      silentTurn = false
      setState('idle')
      setIdleHint('没录到声音，再按一次试试')
      return
    }
    const buf = await blob.arrayBuffer()
    if (r.selftest) console.log('[selftest] recorded bytes=' + buf.byteLength + ' mime=' + blob.type)

    const res = await window.dspa.turn(new Uint8Array(buf), blob.type, { prefix: wasManual ? '' : pendingPrefix, force: wasManual || resumeCount >= 2, manual: wasManual, silent: wasSilent, turnId: r.turnId || 0 })
    applyResult(res)
    if (r.selftest && res) {
      try {
        console.log('[selftest] turn result: ' + JSON.stringify({ ok: res.ok, clean: res.clean, reply: res.reply, timings: res.timings }))
      } catch {}
    }
  } catch (e) {
    silentTurn = false
    ensureActive()
    setState('error')
    els.stateLine.textContent = '出了点问题'
    els.replyLine.textContent = String(e?.message || e).slice(0, 240)
    els.metaLine.textContent = ''
    scheduleCollapse(8000)
  }
}

function buildEnrollSteps() {
  const name = (assistantName || '助手').trim() || '助手'
  return [
    { kind: 'name', label: name, prompt: `请读一遍「${name}」`, tip: '短促叫一声（约 0.4–1.3 秒），像平常叫我，别拖长音' },
    { kind: 'name', label: name, prompt: `再读一遍「${name}」`, tip: '和刚才一样的读法、一样的长度（约 0.4–1.3 秒）' },
    { kind: 'name', label: name, prompt: `最后读一遍「${name}」`, tip: '短促清楚，别拖长；读完停一下' },
    { kind: 'neg', label: '来啦来啦', prompt: '请自然地说一句「来啦来啦」', tip: '最后两句是日常话，用来防误唤醒；像平常说话' },
    { kind: 'neg', label: '日常话', prompt: '随便说句日常话，比如「今天天气不错」', tip: '不是叫我；随便说一句' },
  ]
}
let ENROLL_STEPS = buildEnrollSteps()
function applyAssistantName(name) {
  const n = String(name || '').trim().slice(0, 16)
  assistantName = n || '助手'
  ENROLL_STEPS = buildEnrollSteps()
  try { defaultIdleHint() } catch {}
}

let enroll = null

function newEnrollEp() {
  return { noise: 0.004, pre: [], preLen: 0, speaking: false, seg: [], segLen: 0, sil: 0 }
}

function showEnrollStep() {
  if (!enroll) return
  const step = ENROLL_STEPS[enroll.step]
  enroll.lastHeard = performance.now()
  els.stateChip.textContent = '训练'
  els.stateLine.textContent = step.prompt
  els.youLine.textContent = `第 ${enroll.step + 1} / ${ENROLL_STEPS.length} 遍`
  els.toolLine.textContent = step.tip || ''
  els.replyLine.textContent = ''
  els.metaLine.textContent = ''
  els.replayBtn.hidden = true

  updateIsland()
  updateBanner()
}

function trimEnrollSamples(x) {
  const win = 160
  const hop = 160
  const n = Math.floor(x.length / hop)
  if (n < 3) return x
  const rms = new Float32Array(n)
  let mx = 0
  for (let i = 0; i < n; i++) {
    let s = 0
    for (let j = 0; j < win; j++) {
      const v = x[i * hop + j] || 0
      s += v * v
    }
    rms[i] = Math.sqrt(s / win)
    if (rms[i] > mx) mx = rms[i]
  }

  const thr = Math.max(0.003, mx * 0.08)
  let a = 0
  let b = n - 1
  while (a < n && rms[a] < thr) a++
  while (b > a && rms[b] < thr) b--
  const s0 = Math.max(0, a * hop - 1200)
  const s1 = Math.min(x.length, (b + 1) * hop + 1200)
  return x.slice(s0, s1)
}

function encodeWav16(samples) {
  const n = samples.length
  const buf = new ArrayBuffer(44 + n * 2)
  const dv = new DataView(buf)
  const w = (o, s) => {
    for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i))
  }
  w(0, 'RIFF')
  dv.setUint32(4, 36 + n * 2, true)
  w(8, 'WAVE')
  w(12, 'fmt ')
  dv.setUint32(16, 16, true)
  dv.setUint16(20, 1, true)
  dv.setUint16(22, 1, true)
  dv.setUint32(24, 16000, true)
  dv.setUint32(28, 32000, true)
  dv.setUint16(32, 2, true)
  dv.setUint16(34, 16, true)
  w(36, 'data')
  dv.setUint32(40, n * 2, true)
  for (let i = 0; i < n; i++) {
    const v = Math.max(-1, Math.min(1, samples[i] || 0))
    dv.setInt16(44 + i * 2, Math.round(v * 32767), true)
  }
  return buf
}

function abToB64(buf) {
  const bytes = new Uint8Array(buf)
  let bin = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk))
  return btoa(bin)
}

function stopEnrollAudio() {
  const e = enroll
  if (!e) return
  if (e.onTake) {
    const r = e.onTake
    e.onTake = null
    try {
      r()
    } catch {}
  }
  try {
    e.curEl && e.curEl.pause()
  } catch {}
  e.curEl = null
  try {
    if (e.timer) clearInterval(e.timer)
  } catch {}
  try {
    if (e.proc) e.proc.onaudioprocess = null
  } catch {}
  try {
    e.src && e.src.disconnect()
  } catch {}
  try {
    e.proc && e.proc.disconnect()
  } catch {}
  try {
    e.stream && e.stream.getTracks().forEach((t) => t.stop())
  } catch {}
  try {
    if (e.ctx && e.ctx.state !== 'closed') e.ctx.close().catch(() => {})
  } catch {}
  e.stream = null
  e.src = null
  e.proc = null
  e.ctx = null
}

function finishEnrollTake(parts, total) {
  if (!enroll || enroll.finishing) return
  const seg = new Float32Array(total)
  let off = 0
  for (const p of parts) {
    seg.set(p, off)
    off += p.length
  }
  const trimmed = trimEnrollSamples(seg)
  const dur = trimmed.length / 16000
  const step = ENROLL_STEPS[enroll.step]

  const dMin = step.kind === 'neg' ? 0.4 : 0.32
  const dMax = step.kind === 'neg' ? 2.6 : 1.6
  if (dur < dMin || dur > dMax) {
    console.log(`[enroll] reject #${enroll.step + 1} ${step.label} dur=${dur.toFixed(2)}s (<${dMin} or >${dMax})`)
    enroll.ep = newEnrollEp()
    enroll.lastHeard = performance.now()
    els.stateLine.textContent = dur < dMin ? '太短了，再来一遍' : '拖太长了，短促一点再来一遍'
    els.youLine.textContent = `第 ${enroll.step + 1} / ${ENROLL_STEPS.length} 遍（${step.label}）`
    els.toolLine.textContent = step.kind === 'neg' ? '日常话自然说 1–2 秒就行' : '每遍约 0.4–1.3 秒，像平时短促叫一声，别拖长音'
    return
  }
  const b64 = abToB64(encodeWav16(trimmed))
  try {
    window.dspa.enrollTake({ seq: enroll.step + 1, kind: step.kind, label: step.label, dur: +dur.toFixed(2), wavB64: b64 })
  } catch {}
  console.log(`[enroll] take #${enroll.step + 1} ${step.label} ${dur.toFixed(2)}s`)
  enroll.step++
  enroll.ep = newEnrollEp()
  if (enroll.onTake) {
    const r = enroll.onTake
    enroll.onTake = null
    r()
  }
  if (enroll.step >= ENROLL_STEPS.length) finishEnroll()
  else showEnrollStep()
}

function finishEnroll() {
  if (!enroll || enroll.finishing) return
  enroll.finishing = true
  const e = enroll

  try {
    if (e.timer) clearInterval(e.timer)
    e.timer = null
  } catch {}
  stopEnrollAudio()
  els.stateChip.textContent = '训练'
  els.stateLine.textContent = '正在适应你的声音…'
  els.youLine.textContent = ''
  els.toolLine.textContent = ''
  try {
    window.dspa.enrollFinish()
  } catch {}
}

function enrollFeed(out) {
  if (!enroll || enroll.finishing || state !== 'enroll') return
  const e = enroll
  if (performance.now() < (e.armedAt || 0)) return
  const dur = out.length / 16000
  let s = 0
  for (let i = 0; i < out.length; i++) s += out[i] * out[i]
  const rms = Math.sqrt(s / out.length + 1e-12)
  const ep = e.ep
  if (!ep) return
  if (!ep.speaking) {
    ep.noise = ep.noise * 0.97 + rms * 0.03
    if (rms > Math.max(0.016, ep.noise * 3)) {
      ep.speaking = true
      ep.seg = [...ep.pre, out]
      ep.segLen = ep.preLen + out.length
      ep.sil = 0
      ep.pre = []
      ep.preLen = 0
      e.lastHeard = performance.now()
    } else {
      ep.pre.push(out)
      ep.preLen += out.length
      while (ep.preLen > 0.5 * 16000 && ep.pre.length > 1) ep.preLen -= ep.pre.shift().length
    }
  } else {
    ep.seg.push(out)
    ep.segLen += out.length
    if (rms < Math.max(0.012, ep.noise * 2.5)) ep.sil += dur
    else ep.sil = 0
    if (ep.sil >= 0.75 || ep.segLen >= 2.8 * 16000) {
      const parts = ep.seg
      const total = ep.segLen
      e.ep = newEnrollEp()
      finishEnrollTake(parts, total)
    }
  }
}

function decodeWav16B64(b64) {
  const bin = atob(b64)
  const u = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i)
  const dv = new DataView(u.buffer)
  let off = 12
  while (off + 8 <= u.length) {
    const id = String.fromCharCode(u[off], u[off + 1], u[off + 2], u[off + 3])
    const size = dv.getUint32(off + 4, true)
    if (id === 'data') {
      const n = Math.floor(Math.min(size, u.length - off - 8) / 2)
      const out = new Float32Array(n)
      for (let i = 0; i < n; i++) out[i] = dv.getInt16(off + 8 + i * 2, true) / 32768
      return out
    }
    off += 8 + size + (size % 2)
  }
  return new Float32Array(0)
}

async function startEnrollSelftest() {
  try {
    for (const b64 of info.enrollSelftest) {
      if (!enroll) break
      const samples = decodeWav16B64(b64)
      const done = new Promise((resolve) => {
        enroll.onTake = resolve
        setTimeout(() => {
          if (enroll && enroll.onTake) {
            enroll.onTake = null
            resolve()
          }
        }, 4000)
      })
      for (let i = 0; i < samples.length; i += 682) {
        if (!enroll || enroll.finishing) break
        enrollFeed(samples.subarray(i, Math.min(samples.length, i + 682)))
      }
      await done
      if (enroll && !enroll.finishing) {
        enroll.ep = newEnrollEp()
        await sleep(60)
      }
    }
    console.log('[enroll-test] all takes fed')
  } catch (e) {
    console.warn('[enroll-test] failed: ' + String(e?.message || e))
    cancelEnroll('训练自测失败')
  }
}

async function startEnroll() {
  if (enroll) return

  try {
    if (state === 'listening' || starting) {
      cancelListening('')
      starting = false
    }
    if (state === 'speaking') stopAudio()
    if (state === 'thinking') { try { window.dspa.cancelTurn?.() } catch {} }
  } catch {}
  stopAudio()
  clearFollowUp()
  resetAudioState()
  ensureActive()
  try {
    await stopWakeLoop()
  } catch {}
  enroll = { step: 0, ep: newEnrollEp(), lastHeard: performance.now(), ctx: null, stream: null, src: null, proc: null, timer: null, finishing: false }
  setState('enroll')
  showEnrollStep()
  if (info?.enrollSelftest && info.enrollSelftest.length) {
    startEnrollSelftest()
    return
  }
  try {
    enroll.timer = setInterval(() => {
      if (!enroll || enroll.finishing || state !== 'enroll' || !enroll.ep || enroll.ep.speaking) return
      if (performance.now() - enroll.lastHeard > 12000) {
        enroll.lastHeard = performance.now()
        const step = ENROLL_STEPS[enroll.step]
        els.stateLine.textContent = `没听到…再读一遍「${step.label}」`
        enroll.ep = newEnrollEp()
      }
    }, 1000)
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: false,
    })
    if (!enroll || state !== 'enroll') {
      stream.getTracks().forEach((t) => t.stop())
      return
    }
    const ctx = new AudioContext()
    try {
      await ctx.resume()
    } catch {}
    const src = ctx.createMediaStreamSource(stream)
    const proc = ctx.createScriptProcessor(2048, 1, 1)

    enroll.armedAt = performance.now() + 900
    enroll.lastHeard = performance.now()
    enroll.ep = newEnrollEp()
    enroll.stream = stream
    enroll.ctx = ctx
    enroll.src = src
    enroll.proc = proc
    proc.onaudioprocess = (ev) => {
      if (!enroll || enroll.proc !== proc || state !== 'enroll') return
      try {
        enrollFeed(downsampleTo16k(ev.inputBuffer.getChannelData(0), ctx.sampleRate))
      } catch {}
    }
    src.connect(proc)
    proc.connect(ctx.destination)
    console.log('[enroll] mic ready, step 1/' + ENROLL_STEPS.length + '（热身 900ms）')
  } catch (e) {
    console.warn('[enroll] mic failed: ' + String(e?.message || e))
    cancelEnroll('麦克风打不开，训练取消')
  }
}

function cancelEnroll(msg = '') {
  if (!enroll) return
  stopEnrollAudio()
  enroll = null
  try {
    window.dspa.enrollCancel()
  } catch {}
  if (state === 'enroll') {
    setState('idle')
    if (msg) setIdleHint(msg)
    else defaultIdleHint()
  }
}

function onEnrollResult(res) {
  console.log('[enroll] result ' + JSON.stringify(res || {}))
  if (res && res.cleared) {
    if (enroll) {
      stopEnrollAudio()
      enroll = null
    }
    if (state === 'enroll' || state === 'error' || state === 'done') setState('idle')
    setIdleHint('已清除唤醒词训练，恢复默认唤醒')
    return
  }
  if (enroll) {
    stopEnrollAudio()
    enroll = null
  }
  if (res && res.ok) {
    els.stateChip.textContent = ''
    els.stateLine.textContent = ''
    els.youLine.textContent = ''
    els.toolLine.textContent = ''
    els.replyLine.textContent = ''
    els.metaLine.textContent = ''
    els.replayBtn.hidden = true
    ensureActive()
    setState('done')
    scheduleCollapse(500)
  } else {
    els.stateLine.textContent = '训练没成：' + (res?.error || '未知错误')
    els.replyLine.textContent = '训练没成：' + (res?.error || '未知错误')
    ensureActive()
    setState('error')
    scheduleCollapse(9000)
  }
}

function onHotkey() {
  if (state === 'enroll') {
    cancelEnroll('已取消训练')
    return
  }
  if (state === 'listening') {
    console.log('[hotkey] listening → cancel & hide')
    manualListen = false
    silentTurn = false
    pendingPrefix = ''
    resumeCount = 0
    activeTurnId = ++turnSeq
    cleanupRec(true)
    resetAudioState()
    setState('idle')
    return
  }
  if (state === 'thinking' || starting) return
  if (state === 'speaking') {

    lastStopKeyAt = 0
    stopSpeakingOnly('key')
    stopBargeIn()
    clearFollowUp()
    pendingPrefix = ''
    resumeCount = 0
    manualListen = false
    if (rec) cleanupRec(true)
    resetAudioState()
    els.youLine.textContent = ''
    els.replyLine.textContent = ''
    els.stateLine.textContent = ''
    els.toolLine.textContent = ''
    els.metaLine.textContent = ''
    els.replayBtn.hidden = true
    wakeChime()
    startListening()
    return
  }
  if (state === 'done' || state === 'error') {
    lastStopKeyAt = 0
    collapse()
    return
  }
  lastStopKeyAt = 0
  manualListen = false
  stopAudio()
  if (rec) cleanupRec(true)

  wakeChime()
  summonFx()
  startListening()
}

function onManual() {
  if (state === 'enroll') {
    cancelEnroll('已取消训练')
    return
  }
  if (starting) {
    setTimeout(onManual, 140)
    return
  }
  if (state === 'thinking') return
  if (state === 'listening' && rec && (rec.manual || manualListen)) {
    console.log('[manual] Alt+Z → send now (no intent judgment)')
    stopAndSend({ manual: true })
    return
  }
  console.log('[hotkey] Alt+Z: start/restart long-form listening')
  const wasIdle = state === 'idle' || state === 'done' || state === 'error'
  if (wasIdle) wakeChime()
  activeTurnId = ++turnSeq
  stopAudio()
  stopBargeIn()
  clearFollowUp()
  pendingPrefix = ''
  resumeCount = 0
  if (rec) cleanupRec(true)
  resetAudioState()
  els.youLine.textContent = ''
  els.replyLine.textContent = ''
  els.stateLine.textContent = ''
  els.toolLine.textContent = ''
  els.metaLine.textContent = ''
  els.replayBtn.hidden = true
  manualListen = true
  if (wasIdle) summonFx()
  ensureActive()
  startListening({ manual: true })
}

/** Alt+C：静音说话——正常断句自动发送，只显示文字、不合成 TTS；在听时再按=立即发送 */
function onSilent() {
  if (state === 'enroll') {
    cancelEnroll('已取消训练')
    return
  }
  if (starting) {
    setTimeout(onSilent, 140)
    return
  }
  if (state === 'thinking') return
  if (state === 'listening' && rec) {
    if (!rec.silent) {
      rec.silent = true
      silentTurn = true
    }
    console.log('[silent] Alt+C → send now')
    stopAndSend()
    return
  }
  console.log('[hotkey] Alt+C: start silent listening (auto endpoint, no TTS)')
  activeTurnId = ++turnSeq
  stopAudio()
  stopBargeIn()
  clearFollowUp()
  pendingPrefix = ''
  resumeCount = 0
  if (rec) cleanupRec(true)
  resetAudioState()
  els.youLine.textContent = ''
  els.replyLine.textContent = ''
  els.stateLine.textContent = ''
  els.toolLine.textContent = ''
  els.metaLine.textContent = ''
  els.replayBtn.hidden = true
  silentTurn = true
  wakeChime()
  ensureActive()
  summonFx()
  startListening({ silent: true })
}

function onRelisten() {
  if (state === 'enroll') {
    cancelEnroll('已取消训练')
    return
  }
  if (starting) {
    setTimeout(onRelisten, 150)
    return
  }
  console.log('[hotkey] relisten: clear current utterance & listen again')

  activeTurnId = ++turnSeq
  stopAudio()
  stopBargeIn()
  pendingPrefix = ''
  resumeCount = 0
  if (rec) cleanupRec(true)
  resetAudioState()
  els.youLine.textContent = ''
  els.replyLine.textContent = ''
  els.stateLine.textContent = ''
  els.toolLine.textContent = ''
  els.metaLine.textContent = ''
  if (state === 'idle') summonFx()
  ensureActive()
  setState('listening')
  startListening()
}

function onSendNow() {
  if (state !== 'listening' || !rec) return
  console.log('[hotkey] send-now: stop & send')
  stopAndSend()
}

function onOrbClick() {
  if (state === 'enroll') {
    cancelEnroll('已取消训练')
  } else if (state === 'listening') {
    stopAndSend({ manual: !!(rec && rec.manual) || manualListen })
  } else if (state === 'thinking' || starting) {

  } else if (state === 'speaking') {
    stopSpeakingOnly('orb')
  } else {
    stopAudio()
    summonFx()
    startListening()
  }
}

function collapse() {
  if (state === 'thinking' || state === 'listening') return
  stopAudio()
  setState('idle')
}

function onHide() {
  if (state === 'enroll') cancelEnroll('已取消训练')
  if (state === 'listening' || starting) {
    cleanupRec(true)
    setState('idle')
  }
  resetAudioState()
  setState('idle')
}

function speakPreparing(d) {
  externalSpeakMode = true
  try {
    if (state === 'listening' || starting) cancelListening('')
  } catch {}
  stopAudio()
  stopBargeIn()
  clearFollowUp()
  resetAudioState()
  ensureActive()
  lastTurnWasDismiss = true
  lastSegments = []
  pendingSegs = new Map()
  nextPlayIndex = 0
  audioPlaying = false
  resultReceived = false
  gotAudioEvent = false
  els.youLine.textContent = 'DSH 朗读'
  els.toolLine.textContent = ''
  els.replyLine.textContent = '正在准备朗读…'
  els.metaLine.textContent = ''
  els.replayBtn.hidden = true
  setState('thinking')
  els.stateLine.textContent = '正在准备朗读…'
  if (els.stateSub) els.stateSub.textContent = '云端合成语音，马上念'
  scheduleCollapse(30000)
}

function speakExternalError(d) {
  const msg = String((d && d.error) || '合成失败')
  lastTurnWasDismiss = true
  setState('error')
  els.stateLine.textContent = '朗读失败'
  els.replyLine.textContent = '朗读失败：' + msg.slice(0, 160)
  if (els.stateSub) els.stateSub.textContent = '看一下 DHV 日志 / TTS 设置'
  scheduleCollapse(9000)
}

function speakExternal(d) {
  if (!d || !d.audioBase64) return
  try {
    if (state === 'listening' || starting) cancelListening('')
  } catch {}
  stopAudio()
  stopBargeIn()
  clearFollowUp()
  resetAudioState()
  ensureActive()
  lastTurnWasDismiss = true
  lastSegments = [d.audioBase64]
  pendingSegs = new Map([[0, d.audioBase64]])
  nextPlayIndex = 0
  audioPlaying = false
  resultReceived = true
  gotAudioEvent = true
  els.youLine.textContent = 'DSH 朗读'
  els.toolLine.textContent = ''
  els.replyLine.textContent = String(d.text || '')
  els.metaLine.textContent = ''
  els.replayBtn.hidden = false
  setState('speaking')
  els.stateLine.textContent = '朗读中… 点圆点可停'
  playNextAudio()
  scheduleCollapse(30000)
}

async function previewVoice() {
  if (state === 'listening' || starting) cancelListening('')
  if (state === 'thinking') return
  stopAudio()
  resetAudioState()
  ensureActive()
  setState('thinking')
  els.stateLine.textContent = '试听当前音色…'
  els.youLine.textContent = ''
  els.toolLine.textContent = ''
  els.replyLine.textContent = ''
  els.metaLine.textContent = ''
  els.replayBtn.hidden = true
  try {
    const r = await window.dspa.preview()
    if (!r || !r.ok) throw new Error((r && r.error) || '试听失败')
    lastSegments = [r.audioBase64]
    pendingSegs = new Map([[0, r.audioBase64]])
    nextPlayIndex = 0
    audioPlaying = false
    resultReceived = true
    gotAudioEvent = true
    els.youLine.textContent = '音色试听'
    els.replyLine.textContent = r.text
    els.metaLine.textContent = '当前音色：' + r.voice
    els.replayBtn.hidden = false
    setState('speaking')
    playNextAudio()
    scheduleCollapse(12000)
  } catch (e) {
    setState('error')
    els.stateLine.textContent = '试听失败'
    els.replyLine.textContent = String(e?.message || e).slice(0, 200)
    els.metaLine.textContent = ''
    scheduleCollapse(7000)
  }
}

async function runUiDemo() {
  window.__uiDemo = []
  wakeEnabled = false
  await sleep(900)
  window.__uiDemo.push('summon')
  summonFx()
  await sleep(560)
  ensureActive()
  setState('listening')

  await sleep(500)
  els.youLine.textContent = '把明天下午的会'
  updateIsland()
  await sleep(500)
  els.youLine.textContent = '把明天下午的会改到三点，顺便提醒我一下'
  updateIsland()
  await sleep(470)
  window.__uiDemo.push('thinking')

  els.youLine.textContent = '把明天下午的会改到三点，顺便提醒我一下'
  setState('thinking')
  await sleep(1400)
  els.toolLine.textContent = ''
  els.replyLine.textContent = '好，已经改到明天下午三点，地点还是三楼会议室；我顺手把提醒也设好了。'
  els.metaLine.textContent = 'DSH 主会话 · 本地听 · 本地说'
  window.__uiDemo.push('speaking')
  setState('speaking')
  await sleep(1100)
  window.__uiDemo.push('done')
  setState('done')
}

function currentUiRects() {
  const rects = []
  for (const id of ['card', 'island', 'banner']) {
    const el = document.getElementById(id)
    if (!el || !el.isConnected) continue
    const st = getComputedStyle(el)
    if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity || '1') <= 0.01) continue
    const r = el.getBoundingClientRect()
    if (r.width > 2 && r.height > 2) rects.push({ x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) })
  }
  return rects
}
function reportUiRects() {
  try {
    const rects = currentUiRects()
    const sig = JSON.stringify(rects)
    if (sig === lastUiRectsSig) return
    lastUiRectsSig = sig
    window.dspa.sendUiRects?.(rects)
  } catch {}
}
function applyUiSize(size) {
  const s = UI_SCALE_MAP[size] || 1
  uiSize = UI_SCALE_MAP[size] ? size : 'medium'
  try { document.body.style.zoom = String(s) } catch {}
  try { document.documentElement.dataset.uiSize = uiSize } catch {}
  try {
    const b = document.getElementById('banner')
    if (b) { b.style.width = ''; b.style.height = '' }
  } catch {}
  try { updateIsland(); updateBanner() } catch {}
  try { reportUiRects() } catch {}
  try { requestAnimationFrame(() => resizeBanner()) } catch {}
}

async function init() {
  defaultIdleHint()
  try {
    info = await window.dspa.info()
    noAec = !!info?.noAec
    wakeEnabled = info?.wakeEnabled !== false
    wakeReady = !!info?.wakeReady
    wakeGuard = !!info?.wakeSuppressed
    if (info?.hotkey) {
      hotkeyLabel = fmtHotkey(info.hotkey)
    }
    if (info?.volume != null) assistantVolume = Math.max(0, Math.min(1, Number(info.volume) / 100 || 0))
    if (info?.uiSize) applyUiSize(info.uiSize)
    if (info?.assistantName) applyAssistantName(info.assistantName)
    if (info?.manualHotkey) manualKeyLabel = fmtHotkey(info.manualHotkey)
    if (info?.stopHotkey) stopKeyLabel = fmtHotkey(info.stopHotkey)
    bargeInEnabled = info?.bargeIn !== false
    followUpEnabled = info?.followUpListen !== false
      probeAsrOff = info?.probeAsrOff === true
    applyDock(info?.dock || 'bottom')
    reportUiRects()
    setInterval(reportUiRects, 180)
    window.addEventListener('resize', reportUiRects)
    if (info?.memory?.total != null && els.memDot) {
      els.memDot.title = `记忆库 ${info.memory.total} 条（只读）· scope ${info.memory.scope}`
    }
    console.log(
      '[info] ' +
        JSON.stringify({ hotkey: info?.hotkey, selftestMic: info?.selftestMic, selftestAudio: info?.selftestAudio, wakeEnabled, wakeReady, memory: info?.memory }),
    )
    if (info?.uiDemo) {
      runUiDemo()
      return
    }
    if (info?.selftestMic) {
      await sleep(1600)
      startListening({ fixedMs: 3200, selftest: true })
    } else if (info?.selftestVad && info?.selftestVadBase64) {
      await sleep(1400)
      startVadTest(info.selftestVadBase64)
    } else if (info?.selftestWake && info?.selftestWakeBase64) {
      await sleep(1800)
      startWakeTest(info.selftestWakeBase64)
    } else if (wakeEnabled && wakeReady && !wakeGuard) {
      startWakeLoop()
    }
  } catch (e) {
    console.error('info failed', e)
  }
}

window.dspa.onShown?.(() => onWindowShown())
window.dspa.onHidden?.(() => {

  try {
    document.body.classList.add('window-hidden')
  } catch {}
})
window.dspa.onHotkey(() => onHotkey())
window.dspa.onStopSpeaking?.(() => stopSpeakingOnly('key'))
window.dspa.onRelisten?.(() => onRelisten())
window.dspa.onSendNow?.(() => onSendNow())

window.dspa.onWakeGuard?.((d) => {
  wakeGuard = !!d?.suppressed
  if (wakeGuard) {
    try {
      stopWakeLoop()
    } catch {}
  } else if (wakeEnabled && wakeReady && !wakeTestMode && (state === 'idle' || state === 'done' || state === 'error')) {
    startWakeLoop()
  }
})
window.dspa.onStage((s) => {
  if (s && s.turnId && s.turnId !== activeTurnId) return
  onStage(s)
})
window.dspa.onAudio((a) => {
  if (a && a.turnId && a.turnId !== activeTurnId) return
  onAudioSeg(a)
})

window.dspa.onAudioEnd?.((d) => {
  if (d && d.turnId && d.turnId !== activeTurnId) return
  lazyNoMore = true
  if (d && d.ok === false) console.log('[audio-end] 懒分段提前结束：' + String((d && d.error) || ''))
  finishIfDone()
})
window.dspa.onResult((res) => {
  if (res && res.turnId && res.turnId !== activeTurnId) return
  applyResult(res)
})
window.dspa.onPreview(() => previewVoice())

window.dspa.onSpeakPreparing?.((d) => speakPreparing(d))
window.dspa.onSpeakExternal?.((d) => speakExternal(d))
window.dspa.onSpeakError?.((d) => speakExternalError(d))
const WAKE_CHIME_B64 = 'UklGRsZhAABXQVZFZm10IBAAAAABAAEAwF0AAIC7AAACABAATElTVBoAAABJTkZPSVNGVA4AAABMYXZmNTguNDUuMTAwAGRhdGGAYQAAAAAKADcAiADeAB0BPwFJAUIBKgHzAJEAAgBY/6j+Af5h/br8Cfxr+yL7gPu8/Mr+TwHFA6YFqwbcBnwG2gUjBU0EMgO2Aer/Af46/LH6VvkE+Lb2sPV99a/2kvnm/eECewfLCmsMiAysC2YK/QhhB1UFtQKl/4D8pPk69yL1J/NJ8ffv/O8l8sT2Xf25BFUL9g8gEiUS0hDsDtEMZApaB4wDNP/T+ub2m/PH8Cbux+tD6qXq5O1Q9Cv90gZSDycVyxe1F+8VbBOaEFQNPwk5BJf+/Pj/89TvROwE6TPmmuR55e3pNfJN/SgJbhNeGmwdOB0CG+UXWBQvEAMLvQTN/fn27/Dl65rnw+OS4P/ee+A/5m/wv/24C6gXmh8FI7EiDiBDHMoXlRJRDO0E9/xS9bPuR+nF5OTg593U3BrfyOXP8Kn+xwx/GAggAiNaIoIfpRs2FwASswtWBH38//SE7jTpzOQU4V7eqN1G4CfnHvKi/zoNZRiAH0IilCHSHgoboBZlERQLwgMI/LL0XO4p6dzkTuHa3nneZuF06FvzjACmDUwYAh+TIeEgMR56GhMW0RB7CjUDlvtk9DDuGOnp5IThUN8/33risumH9GkBDA43GJEe9SA+IJwd8hmLFUEQ5gmqAib7FfQC7gXp8uS44cPfAeCF4+LqpPU5AmsOIxglHl8gox8OHW8ZBhW0D1YJIwK4+snz1O3z6Pzk7eE34MHgiOQG7LT2/gLEDg4YwR3THxIfiBzvGIQUKA/GCJ8BTfp+86ft3+gH5SPirOB/4YflIe2297cDFg/5F2EdTh+IHgQccRgCFJ4OOggeAeT5NPN77c7oFeVd4iPhPeKA5jPur/hnBGEP4hcDHc0eAB6DG/QXgRMVDrAHoQCA+e7yUu3A6CXlnOKe4f3id+c+7535DAWlD8oXpxxQHn4dBRt4FwATjA0nByUAHfmq8irts+g65d7iHuK942roQfCC+qcF5A+vF0wc1x38HIga+xZ9EgQNoAat/734aPIG7avoU+Ul46DifeRa6TvxW/s7BhsQkxfzG18dfhwLGn4W+hF8DBsGN/9i+Cny5Oyn6HHlceMm40DlReow8i38xAZNEHMXmxvrHAIckBkCFngR9QuYBcT+Cfju8cbspuiT5cLjr+MB5i7rHPP1/EcHexBSF0MbeByIGxQZhBX2EG8LFwVV/rT3tvGq7KjouuUX5DvkwuYS7AH0tP2/B6EQLxftGgccDhuaGAcVdBDpCpgE6P1h94Hxk+yu6OPlcOTJ5IPn8uzg9Gv+MgjDEAoXlxqXG5YaIRiKFPAPZQobBH39EPdN8X3suOgT5s3kW+VE6M7tt/Ua/50I4RDkFkEaKhsgGqcXDBRvD+MJoQMV/cP2HvFs7MXoRuYt5e7lA+mm7of2wP8CCfsQvRbtGb0aqxkuF48T7g5hCSkDsPx59vLwXOzX6HzmkOWC5sHpeu9R918AYAkREZMWmBlTGjcZthYSE2wO4QizAk78MvbI8FLs6+i25vblF+d+6knwFPj3ALcJIxFqFkYZ6RnDGD0WlhLsDWMIPwLv++31ovBJ7ATp9OZg5q/nOusT8dD4iAEICjERPhbzGIEZURjFFRgSbA3mB84Bk/us9X/wRewf6TXnzOZG6PLr2fGG+RICVQo8ERIWoRgaGeAXTRWcEe0MagdfATr7b/Vd8EHsPul65zvn3uiq7JryNfqVApsKQxHlFU8YtBhvF9YUIBFvDPEG8wDk+jP1QfBD7GDpweer53bpX+1W8976EgPdCkkRthX9F04Y/xZgFKUQ8wt6BokAkPr79CXwR+yE6QroHugP6hLuD/SC+4gDGgtKEYcVrBfoF48W6RMqEHcLBAYiAD/6xvQO8E7srelY6JPoqOrC7sL0H/z6A1ILSRFXFVsXhBcfFnMTsA/9CpAFv//x+ZP0+e9Y7NjpqOgI6T/rcO9x9bf8ZQSGC0URJhULFyEXsRX+EjcPhAoeBV3/pvlk9ObvZOwG6vrof+nX6xvwGvZI/csEtgtAEfUUuxa+FkQVihK+DgwKrwT9/l75N/TX73PsNepN6ffpbezC8L/21P0rBeELOBHCFGsWXBbXFBYSRg6WCUEEof4Y+Q30yu+G7Gnqo+lv6gLtZ/Fg91v+hwUKDC8RkBQdFvwVaxSjEdENIgnWA0b+1fjl87/vmeyd6vrp6OqW7Qny/Pfc/t4FLwwjEV4UzhWcFQAUMRFcDa8IbQPu/ZX4wPO377Ds1OpT6mHrKe6n8pP4WP8wBlAMFhEqFIAVPBWWE8AQ5ww+CAYDmf1X+J3zsu/I7A3rrera67ruQvMm+dD/fwZuDAcR9xMyFd0ULBNPEHUMzweiAkb9HPh986/v5OxI6wjrVOxJ79rztPlCAMgGiQz3EMMT5RR/FMMS4A8EDGEHPwL2/OP3X/Ou7wLthetl683s2O9v9D36rwANB6IM5RCOE5cUIRRaEnIPlAv2Bt8BqPyt90XzsO8h7cPrwutH7WTwAPXD+hkBTwe3DNEQWhNLFMQT8xEEDyULjQaBAV38efcs87TvQ+0D7CHsv+3u8I71Rft+AY0Hygy8ECUT/xNoE4wRlw64CiQGJQEU/En3FvO672btRex/7DfudvEZ9sL73wHHB9sMphDvErITCxMmESwOTAq+BcwAzvsb9wLzwu+M7Yns3+yv7v3xofY8/DwC/gfoDI4QuRJmE7ASwBDBDeEJWgV1AIr77vbw8s3vs+3N7D/tJu+C8ib3sfyVAjII9Qx2EIMSGhNVElwQWA14CfgEIQBJ+8T24PLZ79ztE+2g7ZzvBPOn9yP96gJhCP4MXBBNEs4S+xH4D/AMEQmXBM//Cfud9tTy5+8H7lrtAe4R8ITzJfiR/TsDjwgFDUEQFhKDEqERlQ+JDKsIOQR//836ePbJ8vjvNO6j7WPuhvAC9KD4+/2JA7kICw0lEN8RNxJIETMPIgxGCNwDMP+S+lX2wPIK8GLu7O3E7vrwfvQY+WH+0wPgCA4NCBCoEewR7xDRDr0L4weCA+T+Wvo19rryH/CR7jXuJe9s8fj0jfnF/hoEBQkPDeoPcBGiEZYQcA5ZC4IHKQOa/iT6F/a18jXwwu6A7obv3vFw9f/5JP9dBCcJEA3LDzgRVxE/EBEO9goiB9ICUv7w+fv1svJN8PXuzO7n703y5PVt+oH/ngRGCQ4NrA8AEQwR5w+xDZUKxAZ9Ag3+v/ng9bLyZ/Ap7xfvSPC88lj22frZ/9sEZAkKDYoPxxDCEJEPVA01CmgGKwLK/ZD5yPWz8oLwXe9k76jwKfPJ9kL7LgAWBX4JBQ1pD44QdxA6D/YM1gkNBtoBiP1j+bL1tvKf8JTvse8I8ZbzOPeo+4AATQWWCf4MRw9VEC0Q5A6bDHkJtAWLAUn9OPmf9bzyvfDK7//vaPEA9KP3C/zQAIEFrAn2DCMPHBDkD48OPwwcCVwFPwEM/Q/5jfXC8t3wAvBM8MfxavQN+Gv8HQG0BcEJ7Az/DuMPmw87DuULwQgGBfMA0vzo+H31yvL+8DvwmvAm8tL0dfjI/GcB4wXSCeEM2g6pD1EP5w2MC2gIsgSqAJn8xPhw9dXyIPF08Ojwg/I49dr4Iv2tARAG4gnVDLUOcA8JD5QNMwsQCGAEYwBi/KH4Y/Xh8kTxr/A28eDynPU++Xv98QE6BvAJxwyPDjYPwA5CDdwKuQcPBB4ALfyA+Fn17vJp8erwhPE98//1n/nQ/TMCYgb8CbgMaQ78DncO7wyFCmMHwAPc//r7YvhR9f3yj/Em8dPxmfNh9v35I/5yAocGBwqoDEEOwg4wDp8MMAoPB3IDmv/J+0X4SvUN87bxYvEi8vTzwfZa+nP+rgKrBg8KlwwZDogO5w1NDNwJvQYnA1v/m/sq+EX1H/Pe8Z/xb/JN9B/3tPrB/ugCzAYWCoUM8Q1NDqAN/guICWsG3QId/237EfhC9TLzB/Lc8b3ypvR89wz7DP8gA+sGGwpxDMgNEw5ZDa8LNgkbBpUC4f5C+/r3QfVH8zLyGvIK8/701/di+1T/VAMJBx8KXQyfDdkNEg1gC+UIzQVOAqf+Gfvk90D1XfNd8ljyV/NU9TD4tvuc/4gDJAciCkgMdQ2fDcsMEwuVCIAFCAJv/vL60PdC9XTzifKW8qXzqvWI+Aj83/+3AzwHIwoyDEsNZA2GDMYKRgg0BcUBOf7M+r73RfWN87by1fLx8//13vhY/CAA5gNUByIKGgwgDSoNQAx6CvkH6QSDAQT+qfqu90n1pvPi8hPzPfRT9jL5pfxgABIEaQcfCgIM9QzwDPsLLgqsB6EEQwHR/Yb6n/dQ9cDzEfNS84n0pfaF+fH8nQA8BH0HHArqC8oMtgy3C+QJYAdZBAUBoP1m+pL3V/Xc8z/zkfPT9Pb21vk6/dgAZASPBxgK0AueDHwMcguaCRYHEwTIAHD9SPqH91/1+PNu89DzHvVH9yb6gv0SAYoEoAcSCrYLcgxBDC8LUgnNBs8DjQBD/Sv6ffdp9Rb0nvMP9Gj1l/dz+sf9SQGuBK4HDAqbC0UMBwzrCgkJhQaMA1MAF/0P+nT3dPU09M7zTvSx9eT3wPoK/n4B0QS7BwMKfwsZDM4LqArCCD4GSgMbAO389vlt94H1U/T+8430+vUx+Ar7TP6xAfIExwf6CWIL7AuUC2YKewj4BQoD5v/E/N75aPeO9XT0MPTL9EH2fPhT+4z+4gEQBdEH7wlFC78LWwslCjYItAXLArH/nfzH+WP3nfWV9GH0CvWJ9sb4mvvK/hICLQXbB+UJKAuSCyEL5AnyB3AFjQJ+/3f8svlg9631t/ST9Ej1z/YQ+d/7Bv8/AkgF4QfYCQkLZAvpCqMJrgcvBVECTP9U/J/5X/e99dn0xPSG9RX3V/kk/ED/agJiBecHygnqCjcLrwpjCWwH7gQXAhz/MfyN+V/3z/X89Pb0xPVa9575Zvx4/5QCegXtB70JywoIC3cKJAkqB64E3QHt/hD8fPlg9+L1H/Uo9QH2nvfj+ab8r/+8ApAF8AeuCasK2wo+CuUI6QZvBKYBwP7x+235Yvf29UP1WvU99uH3J/rm/OT/4wKlBfIHnQmKCq0KBgqnCKkGMgRwAZX+0/tf+Wb3CvZo9Y31e/Yj+Gr6I/0WAAgDuQXzB40Jagp/Cs8JaQhqBvYDOgFq/rf7U/lq9yD2jfW/9bf2ZPir+l/9SAArA8sF8wd7CUgKUQqYCS0ILAa8AwcBQf6c+0j5cPc29rL18vXy9qX47Pqa/XgATAPbBfIHaQknCiMKYQnxB+8FggPUABr+gvs++Xb3TfbY9ST2Lvfl+Cv70/2mAGwD6wXwB1YJBQr1CSoJtQezBUkDpAD0/Wr7Nfl+92X2//VW9mj3I/lo+wr+0wCLA/kF7QdCCeMJxwnzCHoHeAUSA3QAz/1T+y75h/d99iX2ifaj92H5pftB/v4AqAMGBukHLgnBCZkJvghBBz4F2wJGAKz9Pvso+ZH3lvZM9rv23fee+eD7df4oAcMDEQbkBxkJnglrCYgIBgcEBacCGQCK/Sr7I/mb97D2dPbt9hb42/ka/Kn+UQHeAxsG3QcDCXsJPglTCM4GzQRzAu7/av0W+x/5p/fL9pz2H/dO+BX6U/za/ncB9wMkBtYH7QhXCRAJHgiXBpUEQALD/0v9Bfsc+bP35fbD9lH3h/hQ+or8Cv+dAQ4ELAbOB9cINAniCOoHXwZfBA4Cmv8t/fX6GvnA9wD36/aC9774ifrB/Dn/wAEkBDMGxge/CBAJtAi2BykGKgTeAXL/EP3l+hr5z/cd9xP3s/f1+MH69vxn/+MBOAQ4BrwHqAjsCIcIgwfzBfUDrwFL//X81/oa+d33Ofc79+T3K/n5+ir9k/8EAkwEPQayB5AIyQhaCFAHvgXCA4EBJv/b/Mr6G/nt91b3Y/cV+GD5L/td/b//JAJfBEEGpwd3CKQILQgeB4oFkANVAQL/wvy/+h35/fdz94v3RviW+WT7jf3o/0ICbwRDBpsHXgiACAEI7AZXBV8DKQHf/qr8tPoh+Q74kfe093b4yvmZ+779DwBgAn8ERQaOB0QIWwjUB7sGJAUuA/4Avf6T/Kr6Jfkf+K/33Pel+P75zPvt/TYAewKOBEUGgQcqCDcIqAeKBvIE/wLUAJz+fvyi+in5MvjN9wT41fgx+v77G/5cAJYCnARGBnMHEAgTCHwHWgbBBNACrAB9/mr8mvov+UX46/cs+AT5Y/ov/Ef+gACwAqkERQZlB/UH7gdRByoGkQSjAoUAX/5X/JP6NvlY+Ar4Vfgy+ZP6X/xz/qQAyAK0BEMGVgfbB8oHJgf7BWEEdwJfAEH+RPyO+j35bPgq+H34YPnE+o/8nv7GAN8CvwRABkYHwAelB/oGzAUzBEsCOgAl/jP8ifpG+YD4Sfik+I759Pq+/Mf+5wD1AskEPQY2B6UHgQfQBp8FBQQhAhUACv4j/Ib6TvmV+Gj4zfi7+ST76/zv/gcBCwPRBDgGJQeJB10HpQZxBdgD+AH0//D9FPyC+lj5qviI+PT46PlS+xj9F/8lAR4D2AQzBhQHbQc4B3sGRAWrA84B0f/Y/Qf8gPpi+cD4qPgc+RT6gPtD/T3/QwExA+AELgYDB1EHFAdSBhgFgAOnAbH/wP36+3/6bfnW+Mj4Q/lA+q37bv1i/2ABQwPlBCcG8QY1B/EGKQbtBFUDgAGR/6n97vt/+nj57fjo+Gr5bPra+5j9hv97AVQD6gQgBt8GGQfMBv8FwgQrA1oBcf+T/eP7gPqE+QT5CPmR+Zf6BfzB/an/lgFkA+4EGAbMBvwGqAbXBZcEAgM2AVT/fv3Z+4H6kfkb+Sj5uPnB+jD86f3L/68BcgPxBA8GuAbgBoQGrgVtBNoCEgE3/2r9z/uD+p/5M/lI+d756/pa/BD+7P/HAYAD9AQGBqUGwwZhBocFRASzAu8AG/9Y/cf7hvqs+Ur5aPkF+hT7g/w2/gsA3wGNA/YE/QWRBqcGPgZfBRwEjALNAAD/Rv2/+4n6uvli+Yn5Kvo8+6v8W/4pAPUBmQP3BPMFfQaKBhoGOAX0A2YCqwDm/jT9uPuN+sn5e/mp+VD6ZfvU/H/+RwAKAqQD9wTpBWgGbQb4BRIFzQNBAosAzf4l/bP7kvrY+ZT5yfl1+o37+vyi/mQAHgKuA/YE3QVTBlAG1AXsBKYDHQJsALX+Ff2u+5j66Pms+en5mvqz+yD9xf6AADICuAP1BNEFPgYzBrIFxgSBA/kBTQCd/gf9qfud+vf5xfkJ+r/62vtG/eb+mwBEAsED8wTGBSkGFgaQBaEEWwPWAS8Ah/76/Kb7pPoI+t75Kfrj+gD8av0H/7UAVgLIA/EEuQUTBvkFbgV8BDYDtAETAHH+7Pyi+6v6Gfr3+Uj6B/sl/I79J//OAGYCzwPtBKwF/QXcBUwFWAQSA5MB+P9d/uH8oPuz+ir6EPpo+ir7Svyy/Ub/5wB3AtUD6QSfBecFvwUqBTQE7wJyAdz/SP7W/J/7u/o7+ir6h/pN+2781P1k//8AhgLbA+UEkQXRBaMFCgURBMwCUwHC/zb+zPyf+8T6TfpD+qb6cPuS/Pb9gf8VAZQC4APgBIMFuwWGBekE7gOqAjQBqP8j/sL8nvvN+l/6XPrF+pP7tfwX/p7/KgGhAuQD2wR0BaUFagXIBMwDiQIWAZD/Ev65/J/71/px+nb65Pq1+9f8N/66/0ABrgLnA9UEZQWOBU0FqASqA2gC+AB4/wH+sfyg++H6hPqQ+gP71vv6/Ff+1P9TAbkC6gPPBFYFeAUxBYgEiQNHAtsAYf/y/ar8ofvs+pf6qfoh+/f7G/12/u//ZwHEAuwDyARHBWEFFQVoBGgDKAK/AEv/4/2k/KP79/qq+sP6QPsY/Dv9lP4HAHkBzwLuA8AENwVKBfgESARIAwkCpAA1/9X9nfym+wP7vfrc+l77OPxb/bH+HwCLAdkC7wO4BCcFMwXcBCkEJwPrAYoAIP/H/Zj8qvsO+9H69vp7+1j8e/3O/jcAnAHiAu8DsAQXBRwFwAQLBAkDzQFwAA3/uv2T/K77Gvvk+g/7mft4/Jr96v5OAKwB6gLvA6cEBwUGBaUE7APqArABVwD5/q79kPyy+yf7+Pop+7b7lvy4/QX/ZAC8AfIC7gOeBPYE7gSJBM4DywKUAT4A5v6i/Yz8t/s0+wv7QvvU+7X81f0f/3oAywH4AuwDlQTlBNgEbgSwA64CeAEnANX+mP2J/Lz7QPsf+1v78PvT/PP9Ov+OANkB/wLqA4sE1ATBBFMEkwOQAl0BEADD/o79h/zC+077NPt0+w388fwP/lP/IgAaAPL/AAACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAALADsAhQDAANcA1AC9AIMAFQCB/+f+Wf7I/TP91vwo/Xb+jQC0AiEEiQQzBJYD4gLrAYkA5P5V/Qv85frJ+Rz5uPk8/EoAhARrB1kIxgebBksFpQNfAan+D/zy+S74iPZv9RP2dPlB/54FSgoaDIgL4An2B6wFlQLS/h77Ffij9W/z2fFL8jT2e/31BaUMsw9oD2IN5Ar+ByYEYv+J+nv2SPN/8F/uc+6W8gr7hwVoDgoTVxMcERQOlgoOBlcAVfoq9R/xuO0I65vqr+7/91MEfw8GFkEXBhWEEXQNSQiyAYn6LfQv7x3r1OfP5pbqbPRfAtwPjxgQGxQZMBWWENUKbwMm+4rzf+2v6MjkGONc5mjwtf94D40arh45HRYZ+ROlDX8FP/yc873sdudO4z3h5eNf7aP8JQ1/GdYeER4WGvUUzw4DB/P9JvX37XzoM+S+4W/jkevD+RwKShflHSoethrQFe0Pegif/7j2Pu+G6RvlUeIq4wXqFPcYB+0UvBwXHkEbnxb6EN4JQgFT+JLwl+oE5vXiEuO66Jv0IARtElsb1h2wG2EX+RExC9wC8fn08bLr8+am4yLjredb8jwB1A/DGWAdAhwSGOkScgxqBJD7YPPX7OXnYORQ49fmVfB1/ioN/he6HDMcshjME6EN6QUv/dj0Bu7b6CPlnOM25onu0Pt3Cg0W4RtBHEAZoRTBDloHyf5X9kDv2Ons5f7jxOX37FH5xQf3E9gaJxy5GWcVzg+5CFwA3PeG8N3qvOZz5Hzlnev+9hkFwhGeGeYbGBoeFs0QCgroAWf51/Hr65Pn+eRa5Xnq2fR7AnYPNhh4G1waxRa+EUkLagPy+jLzAu1w6I3lWuWH6eXy8v8YDaUW4RqDGloXnhJ4DN8EfvyX9CTuVuku5nflxegi8YP9sArtFB0aiRrbF20Tlg1IBgf+BPZQ70Pq2uau5TDokO8z+0QIFBMuGWwaRhguFKQOogeM/3f3h/A565Dn++XE5zDuBfnbBR8RFBgrGpoY3RShD+0ICAHu+MjxOOxP6FzmfOf+7P72ewMSD9MWxRnVGHwVjxAoCnwCZ/oT80HtF+nO5lXn++se9SoB9QxtFTkZ8xgIFmwRVAvnA+H7Z/RU7unpT+dN5yPrafPu/s0K5hOHGPUYgBY4EnAMRgVZ/cH1ce/E6t7nX+dz6t3xyfyfCEASrxfYGOMW9BJ7DZcGzf4i95jwqet66Inn6ul88MD6cQaAELIWmhgwF58Tdw7cBzoAhvjJ8ZjsIenI54PpRO/W+EkEqw6SFTsYZRc4FGIPEgmiAe75A/OR7dPpGug96TXuDfcqAsYMUhS7F38XvxQ8EDoKAANW+0X0lO6Q6n7oFulN7Wf1GwDVCvQSGRd/FzEVBhFSC1QEvPyO9aHvWevx6Ajpi+zm8x/+3Qh6EVUWZBePFb4RWQydBSD+3Pa48Czsc+kT6evriPI6/OQG6Q9yFSoX1xVmElIN2QaA/y/42PEJ7QLqNelu60/xbPrtBEQObxTTFgkW+xI6DgkI2ACE+QHz8e2f6mvpD+s78Lv4/AKPDE8TXhYjFn4TEg8qCSoC2vox9OPuSOu06c3qSe8m9xcBzwoUEssVIxbuE9kPPQpzAzH8afXg7/3rDeql6nnusvVB/wYJwRAbFQoWSRSQEEELsQSF/aX25vC87HfqlurK7Vz0fP07B1gPThTWFY8UNBE2DOUF1v7n9/XxiO3w6p7qOu0m88v7bwXcDWQTiBXAFMcRGw0NByAAK/kN81/ud+u76sjsD/Iw+qgDUgxhEh4V2hRHEu8NJwhlAXD6LPRA7wzs7Opw7Bjxr/jpAbwKRRGaFN0UtRK0DjQJogK2+1H1K/Ct7C7rM+xA8Ej3NQAeCRMQ+hPIFA8TaA80CtYD+vx99iDxW+2C6w7shu/89ZD+ewfNDkATmhRVEwsQJAsABTz+rfce8hTu5esA7OnuzPT6/NYFdQ1tElQUhxOcEAUMHwZ5/+D4JfPZ7ljsB+xn7rfzdvs0BBAMgxH1E6ITGxHXDDIHsAAV+jP0qO/Y7CLs/+2/8gj6mAKgCoMQfROoE4gRmQ05COEBS/tI9YLwZ+1Q7LHt4/Gx+AQBJgluD+4SmBPjEUsOMgkKA3/8YfZm8QLuj+x57SHxb/d7/6gHSA5GEnITKRLsDh4KKgSy/YH3U/Kp7t7sWO168Ef2//0nBhANiRE0E1wSfA/7CkAF4f6k+EjzXO8+7Uzt7O829ZP8pwTMC7UQ4BJ7EvsPygtMBgsAyPlG9Brwq+1U7XfvP/Q4+yoDfArND3UShRJnEIgMSgcvAe36SvXk8Cfubu0a72Hz7/mzASQJ0g70EXoSwhA4DT4ITQIT/FT2t/Gw7prt1O6b8rr4RQDGB8cNXRFaEgoR1w0kCWMDOP1i95PyRu/Y7aPu7vGa9+L+ZQasDLEQJRI/EWYO/QlwBFn+dfh48+jvJe6H7ljxkfaL/QMFhAvzD9sRYRHlDsgKcgV2/4n5ZPSV8IHufu7Z8J31QvyjA1IKIA98EXARUQ+DC2oGjgCf+lf1TvHs7ojucfC/9An7RwIYCT0OCRFrEa0PMAxXB6ABtvtR9hDyY++k7h7w+PPi+fIA1wdKDYEQURH3D84MOAirAsv8T/fb8ujv0O7h70fzzPim/5IGSQznDyURLxBcDQsJrgPf/VL4sPN58Azvtu+r8sn3Y/5MBTsLOg/lEFUQ2g3SCakE7/5W+Yz0FvFY76DvJvLa9iz9BwQkCnwOkhBoEEcOigqYBfz/Xfpv9b7xsu+b77Xx//UD/MQCBAmuDSsQaRCkDjULfgYCAWb7WfZx8hrwp+9Y8Tj16fqGAd0H0AyxD1YQ8A7RC1kHAgJt/Ef3LPOP8MXvD/GG9N75TgCzBucLJw8yECsPXgwnCPsCc/06+PHzEPHy79rw5/Pk+CD/hgXxCosO+w9UD9sM6QjsA3b+Mfm99J3xL/C38Fzz+vf7/VkE8QneDbIPbA9JDZ4J1AR2/yn6kfU28nnwpfDl8iT34fwsA+kIJA1YD3IPpw1GCrMFcQAi+2r22PLS8KXwgfJf9tP7BALbB1sM7A5nD/UN4AqHBmYBG/xK94TzN/G08C/yrPXU+uEAxwaGC3AOSw8yDmsLUAdWAhT9Lfg59Krx0/Dw8Qz14/nF/7EFpQrjDR0PXw7oCw0IPgMK/hT59fQn8gLxwvF+9AH5sP6aBLsJSA3eDnwOVgy+CB4E//7/+br1sPI+8aXxAvQv+Kb9hAPJCJ4Mjw6IDrYMYwn1BO//6vqF9kTzifGa8Zjzbfel/G8C0AfoCy8Ogw4FDfsJwwXYANb7Vvfh8+HxnfE/87z2sftfAdIGJQvADW4ORQ2FCoYGvgHB/Cr4iPRF8rDx+PIb9sn6UwDRBVgKQg1JDnYNAQs+B50CrP0D+Tb1tfLT8cLyi/Xu+VD/zwSCCbYMFA6XDW8L6wd1A5T+3/nr9S/zAvKc8g31IvlT/swDpAgcDM8NqA3PC4wIRAR4/736p/a180DyhvKe9GT4YP3KAr8Hdwt7DaoNIQwiCQsFWACb+2n3Q/SK8n/yQfS293f8ywHVBsYKGA2cDWMMqgnIBTQBevww+Nv04PKH8vPzFveZ+9EA5wULCqcMfw2YDCYKfAYJAln9+/h79ULznfK284b2xvrc//cERgkpDFMNvAyTCiQH2QI1/sr5I/aw88LyiPMG9gD67f4GBHoInwsYDdMM9QrDB6EDDv+a+tD2J/Tz8mnzlfVH+Qb+FgOoBwgLzgzaDEcLVQhgBOT/bPuF96n0MfNZ8zP1nPgo/SgCzwZnCncM0wyMC9sIGAW1AD78Pvgz9XvzV/Ph9P/3VPw9AfQFvAkSDL0MwwtVCcYFggEQ/fz4xfXR82PznfRv94n7VQAVBQgJoQuZDOwLwwlqBkkC4v29+V/2MvR982j07vbK+nX/NQRNCCQLZwwHDCQKBQcKA7D+gfoA95z0o/NC9Hv2Fvqa/lYDjAecCigMFAx4CpQHwwN9/0b7p/cQ9dbzKvQX9m/5x/13AsUGCgrcCxMMvwoYCHMEQwAM/FP4jvUV9CD0wfXV+Pz8mgH5BW0JggsEDPkKkQgcBQcB0/wE+RT2X/Qj9Hj1R/g6/MEAKwXJCB0L6AslC/4IvAXGAZn9ufmh9rT0M/Q+9cb3gvvt/1oEHQisCr4LRAtfCVIGfgJd/nD6NfcS9U/0EvVS99T6Hv+KA2sHMQqIC1YLtAneBjADH/8p+8/3e/V49PP07PYx+lX+ugKzBqwJRQtbC/wJYAfbA93/5Ptv+Oz1rPTh9JP2mvmU/esB9wUeCfYKUgs4CtcHfgSXAJ/8E/ll9uv03PRI9g/52vwfATgFiAidCj0LaApDCBkFTQFa/bv55vY19eP0CfaP+Cn8VgB2BOoHOAocC4sKpAirBf8BFP5n+m73iPX39Nf1G/iC+5P/tANGB8gJ7gqiCvoINAapAsz+FPv89+b1F/Wz9bT35PrV/vECnQZQCbQKqwpECbMGTgOB/8T7kPhL9kH1mvVZ91D6HP4wAu8FzghwCqkKgQkoB+wDMgB0/Cj5ufZ29Y71C/fH+Wv9cAE+BUYIIAqaCrQJlAeCBOAAJP3E+S73tfWO9cj2SfnB/LMAigS1B8UJgAraCfQHDwWJAdT9Zfqr9/71mfWT9tf4IPz7/9UDHwdiCVoK9QlJCJUFLgKC/gf7LfhQ9rD1afZv+If7Rv8fA4IG9QgpCgMKlAgQBswCL/+s+7b4q/bS9Uv2E/j4+pf+agLiBX8I7QkGCtQIhAZkA9j/UfxD+Q73/vU59sP3cvru/bYBPgUCCKcJ/gkICe0G9AN9APj81Pl59zP2MvZ+9/f5S/0EAZcEfgdWCeoJMglOB34EHgGd/Wn66vdz9jb2RPeF+bD8VQDuA/QG/QjLCU8Jogf/BLwBQv4B+2L4vPZG9hf3Hvkd/Kv/RQNkBpsIogliCe4HeQVUAuX+m/vf+Az3X/b09sL4kvsE/5oC0AUwCG8JawkvCOoF5gKH/zf8Yvll94L23PZv+A/7ZP7yATgFvgcxCWgJZghSBnIDIwDT/On5xfev9s/2KfiW+sj9SwGdBEYH6ghaCZIIsQb3A74Ab/1z+i345vbN9u33J/oz/aYAAATHBpoIQgmzCAYHdQRUAQv+Afua+CX31va798D5pfwEAGIDQwZCCCAJyghSB+sE5gGl/pH7Dflt9+j2lfdk+R/8Z//DAroF4Qf0CNYIkwdaBXMCPv8i/IX5vPcE93j3Evmh+83+JAItBXoHvwjZCMwHwAX5AtT/tfwC+hP4Kfdm98r4K/s5/ocBngQMB4EI0Aj5Bx0GeQNmAEj9gvpx+Ff3XveL+L36qv3sAAwElwY5CL4IHQhxBvQD9gDb/Qb71PiO92D3V/hY+iP9UwB4Ax4G6gejCDgIvQZmBIIBbf6M+z75zfdt9y34/Pmg/L7/5AKgBZMHfghICAAH0gQIAv7+FPys+RT4gvcN+Kr5Jvwt/08CHwU2B1AITwg5BzYFigKM/578H/ph+J/39vdh+bP7n/67AZkE0QYZCEwIaQeSBQYDFwAp/Zb6tvjH9+r3IflI+xf+KQESBGcG2gc/CI8H5gV8A6EAs/0Q+xD59ffm9+v45fqU/ZkAiAP3BZQHKgitBzIG7AMmAT3+jftx+Sz47fe++Ir6F/0LAP0ChAVGBwwIwQd1BlUEpwHF/gz81flq+Pz3m/g4+qH8gv9zAgwF8QbkB8wHrwa2BCQCTf+N/D/6sPgT+IH47/ky/Pv+6AGQBJYGtQfNB+AGEQWbAtL/D/2t+vz4M/hv+K75yft5/l4BEwQ2Bn4HxgcJB2MFDQNUAJH9HvtN+Vv4aPh2+Wj7+/3WAJMDzwU/B7YHKQeuBXkD0wAT/pP7pfmK+Gj4R/kP+4T9UAARA2QF+QadB0AH8QXfA04BlP4K/AL6wPhx+CH5vfoS/c7/kAL2BK0GfQdOBywGPwTGARX/gvxj+v74gvgD+XT6pvxO/w4ChARbBlQHVAdfBpcEOQKT//z8yPpB+Zz47vgy+kD80v6MAQ8EAgYjB1EHiQboBKYCDwB2/TH7jPm9+OL4+vni+1r+CwGYA6UF7AZGB6sGMwUPA4cA8P2d+9v55fje+Mn5ivvn/Y0AHwNDBa4GMwfFBnYFcgP9AGr+DPww+hX54vig+Tr7ef0RAKYC3QRpBhgH1gaxBc8DcAHk/nz8ifpM+e74gPnw+hH9mP8tAnQEHwb1BuAG5AUlBN4BW//t/Ob6iPkC+Wj5r/qv/CL/swEIBM8FywbhBhAGdQRIAtH/YP1H+8v5HflY+XX6Uvyv/jkBmQN5BZsG2wY0Br4ErQJDANP9qvsS+kD5UPlD+vz7Qf7CACkDHwVjBswGUAYBBQwDtABG/hH8X/po+U/5Gfqt+9j9TQC4AsIEJga3BmUGPQVnAyIBuP56/LH6mPlW+fb5Zftz/dr/RQJgBOMFmgZxBnAFuwOLASr/5PwG+875Zfnc+ST7FP1r/9QB/QOaBXYGdgadBQkE8QGa/1D9X/sJ+nv5yPnq+rr8/f5iAZYDTQVLBnMGwwVSBFMCBgC7/bv7SvqY+b35t/pn/JT+8QAuA/oEGwZqBuEFkwSuAnIAKP4b/JD6uvm4+Yv6Gfwv/oIAxAKlBOQFWQb4Bc8EBgPaAJT+fPza+uT5u/lm+tL7zv0VAFkCSwSnBUEGBwYDBVgDPwH//t/8KPsT+sX5SfqR+3L9q//uAe4DZgUjBhAGMQWlA6EBaf9E/Xr7R/rV+TT6V/sb/UP/hAGPAx8F/gURBlcF7AP+AdH/qf3Q+4L67fkk+iP7yfze/hoBLwPUBNMFCwZ3BS0EWAI2AA7+KPzB+gr6HPr2+n38ff6wAMwChgSjBf8FkAVnBK0CmgB1/oL8BPsu+hz60fo3/CD+SQBoAjMEbAXsBaIFnAT8AvoA2f7e/Ez7WPoh+rH69/vH/eX/BALeAzEF0gWtBcoERwNYAT3/PP2Y+4b6LfqZ+r37c/2C/6ABhgPxBLMFsgXyBI0DsgGg/5v95vu6+kD6h/qJ+yT9Iv88ASwDrQSNBbAFEwXMAwgCAQD7/Tf88/pY+nz6XPva/MX+2QDQAmUEYgWoBS4FBwRaAl8AWv6L/DD7d/p4+jX7lfxs/ncAcwIZBDIFmQVCBTsEpwK8ALn+4fxy+5v6evoU+1b8Fv4XABYCywP9BIQFUAVqBPACFQEY/zj9tvvE+oL6+voc/MX9u/+4AXoDwwRpBVcFkgQ0A2wBdv+R/f778vqQ+ub66ft5/V//WgEmA4UESQVZBbQEcgO+AdH/6v1K/CX7pPrY+rv7MP0G//0A0QJDBCMFUwXQBKsDDQIrAET+l/xc+7760fqU++78sf6gAHoC/wP4BEgF5wTgA1gCgwCe/uf8mPvd+s/6cfuv/F/+RQAjArYDyQQ4BfYEDgSfAtgA9/44/db7AfvT+lX7d/wR/u3/ywFrA5UEIgUBBTgE4QIrAU//i/0Z/Cr73vpA+0P8xv2W/3MBHQNdBAYFBQVaBB4DewGn/979XvxX++36MPsV/ID9Qf8bAc4CIQTmBAMFeARXA8cB/P8y/qX8ifsD+yX77Ps//fD+xAB+AuIDwAT8BJAEigMPAk8Ahv7v/L77Hfsh+8r7Av2h/m4ALAKfA5YE7wSiBLkDVAKhANv+O/34+z37Ivus+8r8Vv4ZANoBWgNnBN0ErgTiA5QC8AAu/4j9NPxh+yn7lfuX/A7+yP+HARMDNATFBLUEBgTQAjwBgf/W/XP8ifs1+4P7afzK/Xf/NQHJAv4DqQS2BCQECAOGAdL/Jf61/LX7Rvt2+0D8i/0p/+IAfgLDA4gEsgQ9BDsDzAEhAHT++vzm+1z7b/sd/E/93v6RADIChwNiBKgEUQRpAw4CbwDD/kD9Gvx3+237//sZ/Zb+QgDlAUcDOQSaBGAEkgNMAroAEv+I/VH8l/tx++b75vxQ/vT/mAEGAwsEhgRpBLYDhwIDAWD/0f2L/Lv7evvS+7j8D/6n/0oBwQLZA24EbATVA70CSgGt/xr+yPzj+4f7w/uP/NH9Xf/9AHwCpQNRBGsE7wPvAo4B+f9k/gf9Dvya+7r7a/yX/RX/sAA1Am0DMARkBAQEHQPOAUIAr/5I/T38sPu2+0z8Yf3P/mUA7QEzAwsEWQQVBEYDCgKKAPn+i/1v/Mv7t/sy/C/9jf4bAKUB9gLiA0oEIARqA0MC0ABD/879pPzr+7z7HfwC/U7+0/9cAbgCtgM1BCYEigN4AhMBjP8T/tz8DvzG+w382fwR/oz/FAF4AoYDHAQnBKYDqQJUAdT/Wf4W/TX81fsB/LX82f1G/8wANgJTA/8DIwS8A9cCkgEZAJ/+Uv1g/Oj7+/uW/KT9BP+EAPMBHgPeAxsEzQP/As0BXgDl/pD9jfz/+/n7e/x0/cT+PQCuAeYCugMPBNoDJAMEAqEAKv/P/b78G/z7+2T8R/2I/vn/awGsApED/QPiA0QDOALhAG//D/7x/Dr8A/xT/B/9Tv62/ycBcAJnA+kD5gNgA2gCIAGz/1D+Jv1d/A/8Rfz6/Bb+dP/iADMCOAPPA+QDdwOUAlsB9v+R/l79g/we/D382vzj/TX/nwD1AQcDsgPfA4kDvAKUATYA0/6X/a38Mvw5/L/8tP33/lwAtQHUApED1gOYA+ECyQF2ABX/0v3Y/Er8Ofyo/Ij9vf4bAHYBngJuA8gDogMBA/wBtABV/w3+B/1l/D38lPxg/YT+3P82AWcCRwO2A6cDHQMrAvAAl/9L/jn9hfxG/Ib8PP1Q/p3/9gAuAh0DoAOpAzUDVwIpAdX/h/5r/af8U/x8/Bz9Hv5g/7cA9QHwAocDpgNJA34CYAETAMX+oP3M/GP8dfwA/fD9Jv94ALoBwQJqA58DWQOiApMBUAAD/9f99Px4/HT85/zE/e3+OQB+AZACSgOUA2QDwwLEAYoAQP8P/h79kPx2/NP8nf24/v3/QgFdAicDhQNsA98C8gHDAHz/R/5L/av8fPzE/Hn9hf7C/wYBKAIBA3IDbwP4AhwC+gC5/4D+ev3K/Ib8t/xZ/VT+iP/KAPMB2AJcA28DDQNEAi8B9P+6/qv96/yT/LD8PP0n/lD/jwC8Aa0CQgNqAx0DZwJhAS0A9P7d/Q/9pfys/CT9/P0a/1UAhAGAAicDYQMqA4gCkQFlAC7/Ef42/br8rPwO/db95v4bAEwBUQIHA1YDMwOkAr4BnABn/0X+X/3S/LD8/vyz/bX+4/8UASEC5AJGAzgDvgLmAdAAoP97/or97fy3/PH8k/2G/qz/2wDvAcACMwM5A9MCDQIDAdf/sf63/Qv9wvzn/HX9Wv52/6MAvAGYAhwDNwPlAjECMwEOAOj+5v0r/dH84vxd/TH+Q/9sAIgBbwIDAzED8gJRAmEBQwAe/xb+Tv3j/OD8R/0L/hH/NgBUAUQC5wInA/0CbgKMAXcAVP9G/nP99/zh/DX96P3h/gAAHwEXAsgCGwMEA4cCtQGqAIr/ef6b/Q/95/wn/cj9tP7M/+oA6QGnAgoDBwOdAtoB2gC//6v+xP0q/e/8Hf2s/Yn+mf+1ALoBgwL3AgYDrwL9AQkB8v/e/vD9SP37/BX9kv1h/mj/gQCKAV4C4QICA74CHQI1ASUAEf8c/mf9Cv0R/Xz9PP44/00AWAE2AsgC+wLJAjkCXwFXAET/Sf6J/Rz9Ef1q/Rr+Cv8aACcBDQKtAvEC0QJTAocBhwB2/3f+rf0x/RT9Wv36/d/+6f/2AOIBjgLjAtYCaQKrAbUAqP+n/tL9Sf0b/U/93v21/rn/xAC2AW0C0gLXAnwCzQHhANr/1v76/WP9JP1G/cX9j/6K/5MAiQFLAr8C1gKMAuwBDAEJAAb/I/6A/TH9Qf2u/Wr+W/9iAFsBJwKpAtACmAIIAjUBOAA2/03+nv1A/T/9m/1J/jD/MQAtAQECkALIAqICIgJbAWYAZf94/r/9Uv1A/Yv9Kv4G/wIA/wDaAXUCvAKnAjkCfwGTAJX/pf7i/Wf9Rf1//Q3+3v7V/9EAsQFXAq4CqgJMAqABvgDE/9H+B/5//Uz9df30/bn+qP+iAIcBOAKdAqoCXQK/AecA8v/+/iz+mP1W/W793v2V/nz/dABdARcCigKnAmoC3AEOAR4AK/9T/rT9Y/1r/cr9dP5S/0YAMgH0AXQCoAJ0AvUBMwFKAFf/e/7S/XP9a/26/Vb+Kv8aAAcB0AFcApcCewILAlYBdACE/6T+8v2G/W79rP06/gT/7//bAKsBQQKLAn8CHwJ2AZ0AsP/N/hP+mv1y/aH9If7f/sT/rwCEASUCfQKAAjAClQHEANv/9/42/rH9e/2a/Qr+vP6a/4MAXAEHAmwCfwI+ArEB6gAFACL/Wv7L/Yb9lf32/Zz+cv9ZADQB5wFZAnsCSQLKAQ4BLwBL/3/+5v2T/ZP95f1//kv/LgAMAcUBQwJ0AlEC4AEwAVgAdf+l/gL+o/2U/df9Y/4m/wQA4wCjASsCagJXAvQBUAF/AJ//y/4h/rX9mP3L/Ur+A//c/7oAfwERAl4CWQIFAm0BpQDJ//P+Qf7K/Z79w/00/uL+tf+RAFoB9gFPAlkCFAKIAckA8f8a/2L+4P2n/b39IP7C/o7/aQA1AdkBPgJWAiACogHsABgAQv+E/vn9sv26/Q/+pf5p/0AADwG7ASoCUQIpArgBDQE/AGn/p/4T/sD9uf3//Yr+Rf8ZAOkAmgEVAkkCLwLLASsBZACQ/8v+L/7Q/bv99P1y/iT/8//CAHkB/gE/AjMC3QFIAYkAuP/w/kz+4v3A/er9W/4E/83/nQBYAeUBMgI0AuwBYwGsAN7/Ff9r/vb9x/3j/Ub+5P6o/3YANQHLASMCMwL5AXwBzAADADr/iv4N/tH93/02/sn+hf9QABIBrwESAi8CAwKSAewAKABf/6v+JP7c/d39Jv6u/mL/KgDtAJEB/wEpAgoCpgEKAUwAhP/M/j3+6/3e/Rn+lf5C/wYAygBzAesBIQIPArcBJgFvAKn/7v5Y/vv94f0P/n/+Iv/j/6YAVAHUARYCEQLHAUEBkADN/xH/dP4M/ub9B/5s/gX/wP+CADMBvAEJAhEC1AFYAbAA8f80/5L+IP7u/QL+Wv7p/p7/XgASAaIB+gEPAt4BbgHOABMAVv+v/jX++P3//Ur+z/59/zoA8QCHAekBCwLnAYIB7AA2AHr/z/5N/gT+//0+/rj+Xv8YANAAawHXAQQC7QGUAQcBVwCc/+7+Zf4S/gD+Mv6i/j//9v+tAE4BwwH7AfABpAEgAXYAvv8O/37+Iv4E/ir+jv4j/9X/jAAwAa0B8AHxAbEBOAGVAOD/L/+Z/jP+Cv4k/n3+CP+0/2oAEgGVAeMB8AG8AU4BswAAAE//tf5G/hL+IP5s/u/+lf9JAPMAfQHUAe0BxQFhAc4AIQBw/9L+XP4d/h7+X/7X/nf/KADTAGMBwwHoAcwBcwHpAEEAkf/v/nL+Kf4f/lT+wv5a/wYAswBIAbEB4AHQAYIBwgD0/+D/DAACAP3/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'
let wakeChimeCtx = null
let wakeChimeBuf = null
let wakeChimeDecoding = null
const WAKE_CHIME_URL = 'data:audio/wav;base64,' + WAKE_CHIME_B64
function wakeChimeBytes() {
  const bin = atob(WAKE_CHIME_B64)
  const u = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i)
  return u
}
function getChimeCtx() {
  if (!wakeChimeCtx) {
    const AC = window.AudioContext || window.webkitAudioContext
    wakeChimeCtx = new AC()
  }
  return wakeChimeCtx
}
function preloadWakeChime() {
  try {
    const ctx = getChimeCtx()
    if (!wakeChimeDecoding) {
      const u = wakeChimeBytes()
      wakeChimeDecoding = ctx.decodeAudioData(u.buffer.slice(0)).then((b) => { wakeChimeBuf = b; return b }).catch((e) => { console.log('[chime] decode failed: ' + String(e?.message || e)); return null })
    }
  } catch (e) { console.log('[chime] preload failed: ' + String(e?.message || e)) }
}
function chimeAck() { try { window.dspa.wakeChimeAck?.() } catch {} }
function chimeMainFallback() { try { window.dspa.wakeChimeFallback?.() } catch {} }
function wakeChimeAudioElement() {
  try {
    const a = new Audio(WAKE_CHIME_URL)
    a.volume = 1
    a.onerror = () => { console.log('[chime] audio element error'); chimeMainFallback() }
    const p = a.play()
    if (p && typeof p.then === 'function') {
      p.then(() => { console.log('[chime] audio element'); chimeAck() }).catch((e) => { console.log('[chime] audio element failed: ' + String(e?.message || e)); chimeMainFallback() })
    } else { console.log('[chime] audio element (sync)'); chimeAck() }
  } catch (e) { console.log('[chime] audio element err: ' + String(e?.message || e)); chimeMainFallback() }
}
let wakeChimeSynthBuf = null
let wakeChimeSynthRendering = null
function wakeChimeSynthGraph(ac, dest) {
  const master = ac.createGain()
  master.gain.value = 0.85
  let out = master
  const lp = ac.createBiquadFilter()
  lp.type = 'lowpass'; lp.frequency.value = 7000; lp.Q.value = 0.7
  master.connect(lp); out = lp
  const comp = ac.createDynamicsCompressor()
  comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 4
  comp.attack.value = 0.002; comp.release.value = 0.12
  out.connect(comp); comp.connect(dest)
  return master
}

function renderWakeChimeSynth() {
  if (wakeChimeSynthBuf) return Promise.resolve(wakeChimeSynthBuf)
  if (wakeChimeSynthRendering) return wakeChimeSynthRendering
  try {
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext
    const sr = 48000, dur = 0.55
    const ac = new OAC(1, Math.ceil(sr * dur), sr)
    const master = wakeChimeSynthGraph(ac, ac.destination)
    const bell = (freq, at, d, vol) => {
      const partials = [[1, 1], [2, 0.22], [3, 0.09]]
      for (const [mult, amp] of partials) {
        const o = ac.createOscillator()
        const g = ac.createGain()
        o.type = 'sine'
        o.frequency.value = freq * mult
        g.gain.setValueAtTime(0.0001, at)
        g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol * amp), at + 0.006)
        g.gain.exponentialRampToValueAtTime(0.0001, at + d * (mult === 1 ? 1 : 0.55))
        o.connect(g); g.connect(master)
        o.start(at); o.stop(at + d + 0.03)
      }
    }
    bell(1046.5, 0.01, 0.13, 0.32)
    bell(1396.9, 0.10, 0.18, 0.28)
    wakeChimeSynthRendering = ac.startRendering().then((b) => {
      wakeChimeSynthBuf = b
      wakeChimeSynthRendering = null
      console.log('[chime] synth pre-rendered ' + Math.round(b.duration * 1000) + 'ms')
      return b
    }).catch((err) => {
      wakeChimeSynthRendering = null
      console.log('[chime] offline render failed: ' + String(err?.message || err))
      return null
    })
    return wakeChimeSynthRendering
  } catch (err) {
    console.log('[chime] offline setup failed: ' + String(err?.message || err))
    return Promise.resolve(null)
  }
}
function playWakeChimeSynthBuffer(ctx) {
  try {
    if (!wakeChimeSynthBuf) return false
    const src = ctx.createBufferSource()
    src.buffer = wakeChimeSynthBuf
    const g = ctx.createGain(); g.gain.value = 1
    src.connect(g); g.connect(ctx.destination)
    src.start(0)
    console.log('[chime] synth buffer')
    chimeAck()
    return true
  } catch (err) { console.log('[chime] synth buffer failed: ' + String(err?.message || err)); return false }
}
function wakeChime() {
  try {
    const ctx = getChimeCtx()
    const play = () => {
      if (playWakeChimeSynthBuffer(ctx)) return
      const p = renderWakeChimeSynth()
      if (p && typeof p.then === 'function') {
        p.then((b) => { if (b && playWakeChimeSynthBuffer(ctx)) return; wakeChimeAudioElement() }).catch(() => wakeChimeAudioElement())
        return
      }
      wakeChimeAudioElement()
    }
    if (ctx.state === 'running') { play(); return }
    const p = ctx.resume()
    if (p && typeof p.then === 'function') {
      p.then(() => { if (ctx.state === 'running') play(); else wakeChimeAudioElement() }).catch(() => wakeChimeAudioElement())
    } else play()
  } catch (err) {
    console.log('[chime] webaudio err: ' + String(err?.message || err))
    wakeChimeAudioElement()
  }
}
try { preloadWakeChime() } catch {}
try { renderWakeChimeSynth() } catch {}
try { preloadWakeChime() } catch {}

try {
  const unlock = () => { try { getChimeCtx().resume() } catch {} }
  window.addEventListener('pointerdown', unlock, { passive: true })
  window.addEventListener('keydown', unlock, { passive: true })
} catch {}

window.dspa.onWake((ev) => {
  if (!wakeEnabled) return

  wakeChime()
  const st = state
  if (st !== 'idle' && st !== 'done' && st !== 'error') {
    console.log('[wake] chime only, state=' + st)
    return
  }
  console.log('[wake] hit: ' + (ev?.keyword || ''))
  summonFx()

  setTimeout(() => { try { startListening({ wake: ev?.keyword || '' }) } catch {} }, 80)
})

window.dspa.onAssistantName?.((n) => applyAssistantName(n))
window.dspa.onUiSize?.((s) => applyUiSize(s))
window.dspa.onVolume?.((v) => { assistantVolume = Math.max(0, Math.min(1, Number(v) / 100 || 0)); if (audioEl) { try { audioEl.volume = assistantVolume } catch {} } })
window.dspa.onManual?.(() => onManual())
window.dspa.onSilent?.(() => onSilent())
window.dspa.onTestChime?.(() => {
  console.log('[chime-test] play')
  wakeChime()
})
window.dspa.onWakeEnabled((e) => {
  wakeEnabled = !!e?.enabled
  wakeReady = !!e?.ready
  defaultIdleHint()
  if (wakeEnabled && wakeReady && !wakeTestMode) startWakeLoop()
  else stopWakeLoop()
})
window.dspa.onEnrollStart(() => {
  startEnroll()
})
window.dspa.onEnrollResult((res) => {
  onEnrollResult(res)
})
els.orbMini.addEventListener('click', onOrbClick)
els.orb.addEventListener('click', onOrbClick)
els.hideBtn.addEventListener('click', onHide)
for (const b of [els.gearBtn, els.gearBtn2]) {
  if (b) b.addEventListener('click', () => { try { window.dspa.openSettings() } catch {} })
}
if (window.dspa.onDock) window.dspa.onDock((d) => applyDock(d))
if (window.dspa.onHotkeyChanged) {
  window.dspa.onHotkeyChanged((hk) => {
    if (hk) hotkeyLabel = fmtHotkey(hk)
    defaultIdleHint()
  })
}
els.replayBtn.addEventListener('click', () => {
  if (!lastSegments.length) return
  ensureActive()
  pendingSegs = new Map(lastSegments.map((b, i) => [i, b]))
  nextPlayIndex = 0
  audioPlaying = false
  resultReceived = true
  setState('speaking')
  playNextAudio()
  scheduleCollapse()
})
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (state === 'enroll') cancelEnroll('已取消训练')
    else if (state === 'listening') cancelListening('已取消')
    else if (state === 'speaking') stopSpeakingOnly('esc')
    else if (state === 'done' || state === 'error') collapse()
  }
})
window.addEventListener('beforeunload', () => {
  try {
    stopBargeIn()
    stopAudio()
    cleanupRec(true)
    stopWakeLoop()
    stopEnrollAudio()
  } catch {}
})

setupIslandObserver()
setupBannerObserver()
init()
