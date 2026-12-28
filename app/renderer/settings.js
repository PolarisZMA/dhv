;(function () {
  'use strict'

  const ICONS = {
    ear: '<path d="M6 8.5a6.5 6.5 0 1 1 13 0c0 6-6 6-6 10a3.5 3.5 0 1 1-7 0"/><path d="M15 8.5a2.5 2.5 0 0 0-5 0v1a2 2 0 1 1 0 4"/>',
    speaker:
      '<path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>',
    message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    command: '<path d="M15 6v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3"/>',
    monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    'chevron-down': '<path d="m6 9 6 6 6-6"/>',
    'chevron-right': '<path d="m9 18 6-6-6-6"/>',
    eye: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
    'eye-off':
      '<path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/>',
    'hard-drive':
      '<path d="M22 12H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/><path d="M6 16h.01M10 16h.01"/>',
    cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>',
    globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20M2 12h20"/>',
    mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M12 19v3"/>',
    trash:
      '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M10 11v6M14 11v6"/>',
    folder:
      '<path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"/>',
    file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8M16 13H8M16 17H8"/>',
    rotate: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
    power: '<path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.77.04"/>',
    shield:
      '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4M12 17h.01"/>',
    keyboard:
      '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M6 8h.01M10 8h.01M14 8h.01M18 8h.01M8 12h.01M12 12h.01M16 12h.01M7 16h10"/>',
  }

  function icon(name, size = 18, extra = '') {
    return `<svg class="${extra}" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`
  }

  function orb(size = 'orb-sm') {
    return `<div class="orb ${size}" aria-hidden="true"><span class="bars"><i></i><i></i><i></i><i></i><i></i></span></div>`
  }

  const STEP_IDS = ['hello', 'welcome', 'asr', 'tts', 'dsh', 'name', 'wake', 'done']
  const STEP_LABELS = {
    hello: '欢迎',
    welcome: '开始',
    asr: 'ASR 设置',
    tts: 'TTS 设置',
    dsh: 'DSH 设置',
    name: '助手名字',
    wake: '唤醒设置',
    done: '完成',
  }
  const LAST_STEP = STEP_IDS.length - 1
  const PANELS = [
    { id: 'asr', label: 'ASR 设置', icon: 'ear' },
    { id: 'tts', label: 'TTS 设置', icon: 'speaker' },
    { id: 'dsh', label: 'DSH 设置', icon: 'message' },
    { id: 'wake', label: '唤醒设置', icon: 'command' },
    { id: 'display', label: '显示位置', icon: 'monitor' },
    { id: 'about', label: '关于', icon: 'info' },
  ]
  const VOICES = [
    { value: 'longanhuan_v3.1', label: '龙安欢（百炼预置）' },
    { value: 'longanfengyue_v3.1', label: '龙安风悦（百炼预置）' },
    { value: 'clone', label: '自定义克隆' },
  ]

  const EDGE_VOICES = [
    { value: 'zh-CN-XiaoxiaoNeural', label: '晓晓 · 温柔女声（默认）' },
    { value: 'zh-CN-XiaoyiNeural', label: '晓伊 · 活泼女声' },
    { value: 'zh-CN-YunxiNeural', label: '云希 · 年轻男声' },
    { value: 'zh-CN-YunyangNeural', label: '云扬 · 沉稳男声' },
    { value: 'zh-CN-XiaochenNeural', label: '晓辰 · 自然女声' },
    { value: 'zh-CN-XiaomengNeural', label: '晓梦 · 软萌女声' },
    { value: 'zh-CN-YunjianNeural', label: '云健 · 磁性男声' },
    { value: 'zh-CN-liaoning-XiaobeiNeural', label: '晓北 · 东北女声' },
    { value: 'zh-CN-shaanxi-XiaoniNeural', label: '晓妮 · 陕西女声' },
    { value: 'zh-TW-HsiaoChenNeural', label: '曉臻 · 台湾女声' },
    { value: 'zh-HK-HiuMaanNeural', label: '曉曼 · 粤语女声' },
  ]
  const ASR_PROVIDERS = [
    { value: 'bailian', title: '百炼 Qwen-Audio-ASR', sub: '用共享的百炼 API Key', icon: 'cloud' },
    { value: 'deepseek', title: 'DeepSeek 语音识别', sub: '用 DeepSeek Key（和 TTS 共用）', icon: 'cloud' },
    { value: 'openai', title: '其他 ASR（OpenAI 兼容）', sub: 'baseURL / API Key / 模型', icon: 'globe' },
  ]
  const DEEPSEEK_VOICES = [
    { value: 'stella', label: 'stella · 海星（女声，默认）' },
    { value: 'tide', label: 'tide · 暗潮（男声）' },
  ]
  const TTS_PROVIDERS = [
    { value: 'deepseek', title: 'DeepSeek TTS', sub: '固定音色 stella / tide · 用 DeepSeek Key', icon: 'cloud' },
    { value: 'bailian', title: '千问 TTS（百炼）', sub: '支持克隆声音 · 用共享的百炼 API Key', icon: 'cloud' },
    { value: 'openai', title: 'OpenAI 兼容 TTS', sub: 'baseURL / API Key / 模型 / voice', icon: 'globe' },
  ]
  const DEFAULTS = {
    openaiBase: 'https://api.openai.com/v1',
    asrBailianModel: 'qwen-audio-3.1-asr-flash',
    asrOpenaiModel: 'whisper-1',
    ttsBailianModel: 'qwen-audio-3.1-tts-plus',
    ttsOpenaiModel: 'tts-1',
    ttsOpenaiVoice: 'alloy',
    ttsDeepseekVoice: 'stella',
    edgeVoice: 'zh-CN-XiaoxiaoNeural',
  }

  const UI_SIZE_OPTIONS = [['small', '小'], ['medium', '中'], ['large', '大'], ['xlarge', '特大']]
  const UI_SIZE_IDS = UI_SIZE_OPTIONS.map(([v]) => v)
  const DOCK_LABELS = {
    top: '顶部居中',
    'top-left': '左上角',
    'top-right': '右上角',
    'bottom-left': '左下角',
    'bottom-right': '右下角',
    bottom: '底部居中',
  }

  const DOCK_CELLS = [
    ['top-left', '左上角'],
    ['top', '顶部居中'],
    ['top-right', '右上角'],
    null,
    null,
    null,
    ['bottom-left', '左下角'],
    ['bottom', '底部居中'],
    ['bottom-right', '右下角'],
  ]
  const DEFAULT_CONFIG = {
    hotkey: 'Alt+X',
    asrBackend: 'cloud',
    asrProvider: 'bailian',
    asrBaseUrl: DEFAULTS.openaiBase,
    asrCloudModel: DEFAULTS.asrBailianModel,
    hasAsrApiKey: false,
    ttsBackend: 'cloud',
    edgeVoice: 'zh-CN-XiaoxiaoNeural',
    ttsProvider: 'deepseek',
    ttsBaseUrl: DEFAULTS.openaiBase,
    ttsCloudModel: '',
    ttsCloudVoice: 'stella',
    hasTtsApiKey: false,
    voice: 'longanhuan_v3.1',
    volume: 100,
    uiSize: 'medium',
    assistantName: '',
    wakeEnabled: true,
    wakeRequireLead: false,
    wakePauseOnFullscreen: false,
    dhvDock: 'top-right',
    hasApiKey: false,
    dshMainSessionId: '',
  }
  const APP_FALLBACK = { name: 'DHV', version: '0.9.0', packaged: false }

  const $ = (sel, root = document) => root.querySelector(sel)
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel))

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  }

  function errMsg(e) {
    const s = e && e.message ? e.message : e == null ? '' : String(e)
    return s.trim() || '未知错误'
  }

  function prettyHotkey(s) {
    const raw = String(s || '').trim()
    if (!raw) return ''
    return raw
      .split('+')
      .map((part) => {
        const p = part.trim()
        if (/^control$/i.test(p) || /^commandorcontrol$/i.test(p) || /^cmdorctrl$/i.test(p)) return 'Ctrl'
        if (/^super$/i.test(p) || /^meta$/i.test(p)) return 'Win'
        if (/^space$/i.test(p)) return 'Space'
        return p
      })
      .join('+')
  }

  function normHotkey(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/\s+/g, '')
      .replace(/\bctrl\b/g, 'control')
      .replace(/\bcmd\b/g, 'command')
      .replace(/\bwin\b/g, 'super')
  }

  function stripProto(base) {
    return String(base || '')
      .replace(/^https?:\/\//i, '')
      .replace(/\/+$/, '')
  }

  function shortId(id) {
    const s = String(id || '')
    return s.length > 20 ? s.slice(0, 16) + '…' : s
  }

  function defaultAsrModel(provider) {
    if (provider === 'openai') return DEFAULTS.asrOpenaiModel
    if (provider === 'deepseek') return 'deepseek-asr'
    return DEFAULTS.asrBailianModel
  }

  function defaultTtsModel(provider) {
    return provider === 'openai' ? DEFAULTS.ttsOpenaiModel : provider === 'deepseek' ? '' : DEFAULTS.ttsBailianModel
  }

  function fmtTime(v) {
    if (v == null || v === '') return ''
    let d
    if (v instanceof Date) d = v
    else if (typeof v === 'number') d = new Date(v < 1e12 ? v * 1000 : v)
    else d = new Date(v)
    if (Number.isNaN(d.getTime())) return String(v)
    const now = new Date()
    const p = (n) => String(n).padStart(2, '0')
    const sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()
    const y = new Date(now.getTime() - 86400000)
    const yest = d.getFullYear() === y.getFullYear() && d.getMonth() === y.getMonth() && d.getDate() === y.getDate()
    const hm = p(d.getHours()) + ':' + p(d.getMinutes())
    if (sameDay) return '今天 ' + hm
    if (yest) return '昨天 ' + hm
    return `${d.getMonth() + 1}月${d.getDate()}日 ${hm}`
  }

  function emptySessions() {
    return { status: 'idle', list: [], error: '', loading: false, at: 0 }
  }

  const S = {
    api: null,
    preview: false,
    app: Object.assign({}, APP_FALLBACK),
    config: Object.assign({}, DEFAULT_CONFIG),
    status: normalizeStatus(null),
    firstRun: true,
    step: 0,
    panel: 'asr',
    keyVisible: {},
    draft: { apiKey: '', asrApiKey: '', ttsApiKey: '' },
    results: {},
    busy: {},
    finishState: 'idle',
    sessions: emptySessions(),
    asrTest: { phase: 'idle', text: '', error: '' },
    hotkeyRec: { active: false, hint: '', saving: false, prev: '' },
    confirmReset: false,
    update: { phase: 'idle', current: '', latest: '', hasUpdate: false, url: '', notes: '', error: '', at: 0, repo: '' },
    voiceSample: { path: '', error: '' },
    saveSeq: 0,
    saveApplied: 0,
    toastTimer: null,
    timers: {},
    wakePollTimer: null,
    localPollTimer: null,
  }

  function normalizeStatus(raw) {
    raw = raw || {}
    return {
      dsh: Object.assign({ ok: false }, raw.dsh || {}),
      asr: Object.assign({}, raw.asr || {}),
      tts: Object.assign({}, raw.tts || {}),
      wake: Object.assign({ enabled: true, ready: false, trained: 0 }, raw.wake || {}),
      hotkey: typeof raw.hotkey === 'string' ? raw.hotkey : '',
      dock: typeof raw.dock === 'string' ? raw.dock : '',
      configPath: typeof raw.configPath === 'string' ? raw.configPath : '',
      dataDir: typeof raw.dataDir === 'string' ? raw.dataDir : '',
      logsDir: typeof raw.logsDir === 'string' ? raw.logsDir : '',
    }
  }

  function normalize(raw) {
    raw = raw || {}
    const app = Object.assign({}, APP_FALLBACK, raw.app || {})
    const config = Object.assign({}, DEFAULT_CONFIG, raw.config || {})
    config.asrBackend = ['local', 'cloud'].includes(config.asrBackend) ? config.asrBackend : 'cloud'
    config.ttsBackend = ['local', 'cloud', 'edge'].includes(config.ttsBackend) ? config.ttsBackend : 'cloud'
    config.edgeVoice = EDGE_VOICES.some((v) => v.value === config.edgeVoice) ? config.edgeVoice : DEFAULTS.edgeVoice
    config.asrProvider = ['deepseek', 'bailian', 'openai'].includes(config.asrProvider) ? config.asrProvider : 'bailian'
    config.ttsProvider = ['bailian', 'openai', 'deepseek'].includes(config.ttsProvider) ? config.ttsProvider : 'deepseek'
    config.asrBaseUrl = typeof config.asrBaseUrl === 'string' && config.asrBaseUrl.trim() ? config.asrBaseUrl.trim() : DEFAULTS.openaiBase
    config.ttsBaseUrl = typeof config.ttsBaseUrl === 'string' && config.ttsBaseUrl.trim() ? config.ttsBaseUrl.trim() : DEFAULTS.openaiBase
    config.asrCloudModel = typeof config.asrCloudModel === 'string' && config.asrCloudModel.trim() ? config.asrCloudModel.trim() : defaultAsrModel(config.asrProvider)
    config.ttsCloudModel = config.ttsProvider === 'deepseek' ? '' : (typeof config.ttsCloudModel === 'string' && config.ttsCloudModel.trim() ? config.ttsCloudModel.trim() : defaultTtsModel(config.ttsProvider))

    if (config.asrProvider === 'bailian' && config.asrCloudModel === DEFAULTS.asrOpenaiModel) config.asrCloudModel = DEFAULTS.asrBailianModel
    if (config.asrProvider === 'openai' && config.asrCloudModel === DEFAULTS.asrBailianModel) config.asrCloudModel = DEFAULTS.asrOpenaiModel
    if (config.asrProvider === 'deepseek') config.asrCloudModel = 'deepseek-asr'
    if (config.ttsProvider === 'bailian' && config.ttsCloudModel === DEFAULTS.ttsOpenaiModel) config.ttsCloudModel = DEFAULTS.ttsBailianModel
    if (config.ttsProvider === 'openai' && config.ttsCloudModel === DEFAULTS.ttsBailianModel) config.ttsCloudModel = DEFAULTS.ttsOpenaiModel
    config.ttsCloudVoice = config.ttsProvider === 'deepseek' ? (['stella', 'tide'].includes(config.ttsCloudVoice) ? config.ttsCloudVoice : 'stella') : (typeof config.ttsCloudVoice === 'string' && config.ttsCloudVoice.trim() ? config.ttsCloudVoice.trim() : DEFAULTS.ttsOpenaiVoice)

    for (const k of (Array.isArray(config.voiceClones) ? config.voiceClones : Object.keys(config.voiceClones || {}))) {
      if (k && !VOICES.some((v) => v.value === k)) VOICES.push({ value: k, label: (config.voiceNames && config.voiceNames[k]) || ('自定义克隆：' + k) })
    }
    if (config.voice && !VOICES.some((v) => v.value === config.voice)) VOICES.push({ value: config.voice, label: '自定义：' + config.voice })
    config.voice = VOICES.some((v) => v.value === config.voice) ? config.voice : 'longanhuan_v3.1'
    config.volume = Number.isFinite(Number(config.volume)) ? Math.max(0, Math.min(100, Math.round(Number(config.volume)))) : 100
    config.uiSize = UI_SIZE_IDS.includes(config.uiSize) ? config.uiSize : 'medium'
    config.assistantName = typeof config.assistantName === 'string' ? config.assistantName.trim().slice(0, 20) : ''
    config.dhvDock = DOCK_LABELS[config.dhvDock] ? config.dhvDock : 'top-right'
    config.hotkey = typeof config.hotkey === 'string' ? config.hotkey : 'Alt+X'
    config.wakeRequireLead = config.wakeRequireLead === true
    config.wakeEnabled = config.wakeEnabled !== false
    config.wakePauseOnFullscreen = config.wakePauseOnFullscreen === true
    config.hasApiKey = !!config.hasApiKey
    config.hasAsrApiKey = !!config.hasAsrApiKey
    config.hasTtsApiKey = !!config.hasTtsApiKey
    config.dshMainSessionId = typeof config.dshMainSessionId === 'string' ? config.dshMainSessionId : ''
    return { firstRun: raw.firstRun !== false, app, config, status: normalizeStatus(raw.status) }
  }

  function createRealApi() {
    const names = [
      'getSettings',
      'saveSettings',
      'finishOnboarding',
      'listDshSessions',
      'testAsr',
      'testVoice',
      'testDsh',
      'testLocal',
      'startEnroll',
      'clearWakeProfile',
      'openData',
      'openLogs',
      'resetOnboarding',
      'winMin',
      'winMax',
      'winClose',
      'checkUpdate',
      'openExternal',
      'saveVoiceSample',
      'copyText',
      'quit',
    ]
    const api = {}
    for (const n of names) {
      api[n] = (...args) => {
        const d = window.dhv
        if (!d || typeof d[n] !== 'function') throw new Error('主进程还没提供 ' + n + ' 接口，稍后再试')
        return d[n](...args)
      }
    }
    return api
  }

  async function invoke(name, ...args) {
    const fn = S.api && S.api[name]
    if (typeof fn !== 'function') throw new Error('接口不可用：' + name)
    return await fn(...args)
  }

  function createMock() {
    const q = new URLSearchParams(location.search)
    const fails = new Set(
      String(q.get('fail') || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    )
    const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
    let firstRun = q.get('mode') !== 'settings'
    const app = { name: 'DHV', version: '0.9.0', packaged: false }
    const sessionsSeed = [
      { sessionId: 'session-demo-0001', title: '示例会话 A', updatedAt: '2026-12-20T00:18:00+08:00', running: true },
      { sessionId: 'session-demo-0002', title: '示例会话 B', updatedAt: '2026-12-19T22:40:00+08:00', running: false },
      { sessionId: 'session-demo-0003', title: '示例会话 C', updatedAt: '2026-12-19T21:05:00+08:00', running: false },
      { sessionId: 'session-demo-0004', title: '示例会话 D', updatedAt: '2026-12-18T16:30:00+08:00', running: false },
    ]
    const config = Object.assign({}, DEFAULT_CONFIG, {
      hasApiKey: true,
      dshMainSessionId: sessionsSeed[0].sessionId,
    })
    const status = {
      dsh: { ok: true, base: 'http://127.0.0.1:62093', sessionId: config.dshMainSessionId },
      asr: { backend: config.asrBackend, localReady: true },
      tts: { backend: config.ttsBackend, voice: config.voice },
      wake: { enabled: config.wakeEnabled, ready: true, pauseOnFullscreen: !!config.wakePauseOnFullscreen },
      hotkey: config.hotkey,
      dock: config.dhvDock,
      configPath: 'C:\\Users\\Demo\\DHV\\config.json',
      dataDir: 'C:\\Users\\Demo\\DHV\\data',
      logsDir: 'C:\\Users\\Demo\\DHV\\data\\logs',
    }

    const snap = () => ({
      firstRun,
      app: Object.assign({}, app),
      config: Object.assign({}, config),
      status: {
        dsh: Object.assign({}, status.dsh),
        asr: Object.assign({}, status.asr),
        tts: Object.assign({}, status.tts),
        wake: Object.assign({}, status.wake),
        hotkey: status.hotkey,
        dock: status.dock,
        configPath: status.configPath,
        dataDir: status.dataDir,
        logsDir: status.logsDir,
      },
    })

    function applyPatch(patch) {
      patch = patch || {}
      if (typeof patch.hotkey === 'string' && patch.hotkey.trim()) {
        config.hotkey = patch.hotkey.trim()

        status.hotkey = /(?:^|\+)[Qq]$|nope|bad/i.test(config.hotkey) ? 'Control+Shift+Space' : config.hotkey
      }
      if (patch.asrBackend) {
        config.asrBackend = patch.asrBackend
        status.asr.backend = patch.asrBackend
      }
      if (patch.asrProvider) config.asrProvider = patch.asrProvider
      if (typeof patch.asrBaseUrl === 'string' && patch.asrBaseUrl.trim()) config.asrBaseUrl = patch.asrBaseUrl.trim()
      if (typeof patch.asrCloudModel === 'string' && patch.asrCloudModel.trim()) config.asrCloudModel = patch.asrCloudModel.trim()
      if (typeof patch.asrApiKey === 'string' && patch.asrApiKey.trim()) config.hasAsrApiKey = true
      if (typeof patch.apiKey === 'string' && patch.apiKey.trim()) config.hasApiKey = true
      if (patch.ttsBackend) {
        config.ttsBackend = patch.ttsBackend
        status.tts.backend = patch.ttsBackend
      }
      if (patch.ttsProvider) config.ttsProvider = patch.ttsProvider
      if (patch.edgeVoice) config.edgeVoice = patch.edgeVoice
      if (typeof patch.ttsBaseUrl === 'string' && patch.ttsBaseUrl.trim()) config.ttsBaseUrl = patch.ttsBaseUrl.trim()
      if (typeof patch.ttsCloudModel === 'string' && patch.ttsCloudModel.trim()) config.ttsCloudModel = patch.ttsCloudModel.trim()
      if (typeof patch.ttsCloudVoice === 'string' && patch.ttsCloudVoice.trim()) config.ttsCloudVoice = patch.ttsCloudVoice.trim()
      if (typeof patch.ttsApiKey === 'string' && patch.ttsApiKey.trim()) config.hasTtsApiKey = true
      if (patch.voice) {
        config.voice = patch.voice
        status.tts.voice = patch.voice
      }
      if (patch.wakeEnabled !== undefined) {
        config.wakeEnabled = !!patch.wakeEnabled
        status.wake.enabled = !!patch.wakeEnabled
      }
      if (patch.wakePauseOnFullscreen !== undefined) {
        config.wakePauseOnFullscreen = !!patch.wakePauseOnFullscreen
        status.wake.pauseOnFullscreen = !!patch.wakePauseOnFullscreen
      }
      if (patch.dhvDock) {
        config.dhvDock = patch.dhvDock
        status.dock = patch.dhvDock
      }
      if (typeof patch.dshMainSessionId === 'string') {
        config.dshMainSessionId = patch.dshMainSessionId
        if (patch.dshMainSessionId) status.dsh.sessionId = patch.dshMainSessionId
      }
    }

    const sessionsOut = () =>
      sessionsSeed.map((s) => ({
        sessionId: s.sessionId,
        title: s.title,
        updatedAt: s.updatedAt,
        running: s.running,
        current: s.sessionId === config.dshMainSessionId,
      }))

    return {
      async getSettings() {
        await delay(50)
        return snap()
      },
      async saveSettings(patch) {
        await delay(150)
        if (fails.has('save')) return { ok: false, error: '写入 config.json 失败（预览模拟）' }
        applyPatch(patch)
        return { ok: true, config: Object.assign({}, config), status: snap().status }
      },
      async finishOnboarding(patch) {
        await delay(360)
        if (fails.has('finish')) return { ok: false, error: '保存设置时出错了（预览模拟）' }
        applyPatch(patch)
        firstRun = false
        return { ok: true }
      },
      async listDshSessions() {
        await delay(300)
        if (fails.has('sessions')) return { ok: false, error: '读取 DSH 会话失败：DSH 没在运行（预览模拟）' }
        return { ok: true, sessions: sessionsOut() }
      },
      async testAsr(payload) {
        await delay(900)
        if (fails.has('asr')) return { ok: false, error: '识别失败：本地服务还没就绪或没有收到声音（预览模拟）' }
        if (!payload || !payload.audioBase64) {

        }
        return { ok: true, text: '你好，我是 DHV。', ms: 860 }
      },
      async testVoice() {
        await delay(520)
        if (fails.has('voice')) return { ok: false, error: '云端合成失败：未找到 API Key（预览模拟）' }
        return { ok: true }
      },
      async testDsh() {
        await delay(480)
        if (fails.has('dsh')) {
          status.dsh = { ok: false, error: '连接被拒绝（预览模拟）' }
          return { ok: false, error: '连接被拒绝（预览模拟）' }
        }
        status.dsh = { ok: true, base: 'http://127.0.0.1:62093', sessionId: config.dshMainSessionId || sessionsSeed[0].sessionId }
        return { ok: true, base: status.dsh.base, sessionId: status.dsh.sessionId }
      },
      async testLocal() {
        await delay(400)
        return { ok: true, asr: true, tts: true }
      },
      async startEnroll() {
        await delay(360)
        if (fails.has('enroll')) return { ok: false, error: '没有检测到麦克风（预览模拟）' }
        status.wake.ready = true
        return { ok: true }
      },
      async clearWakeProfile() {
        await delay(240)
        if (fails.has('clear')) return { ok: false, error: '删除唤醒模型失败（预览模拟）' }
        return { ok: true }
      },
      async openData() {},
      async openLogs() {},
      async resetOnboarding() {
        await delay(180)
        if (fails.has('reset')) return { ok: false }
        firstRun = true
        return { ok: true }
      },
      winMin() {},
      winMax() {},
      winClose() {},
      async checkUpdate() {
        await delay(420)
        return { ok: true, current: '0.9.0', latest: '0.9.0', hasUpdate: false, url: '', notes: '', repo: 'PolarisZMA/dhv' }
      },
      async openExternal() { return { ok: true } },
      async saveVoiceSample() { return { ok: true, path: 'data/voice-samples/demo.wav', size: 1 } },
      async copyText() { return { ok: true } },
      quit() {},
    }
  }

  function toast(kind, text, opts = {}) {
    const el = $('#toast')
    if (!el) return
    clearTimeout(S.toastTimer)
    el.className = 'toast ' + kind
    el.textContent = text
    void el.offsetWidth
    el.classList.add('is-show')
    if (!opts.sticky) S.toastTimer = setTimeout(() => el.classList.remove('is-show'), kind === 'err' ? 4200 : 1900)
  }

  function resultNode(name, extra = '') {
    const r = S.results[name]
    const cls = `result${r && r.state ? ' ' + r.state : ''}${extra ? ' ' + extra : ''}`
    return `<span class="${cls}" data-result="${name}">${r && r.text ? esc(r.text) : ''}</span>`
  }

  function applyResultEls(name) {
    const r = S.results[name]
    $$(`[data-result="${name}"]`).forEach((el) => {
      el.className = 'result' + (r && r.state ? ' ' + r.state : '')
      el.textContent = r && r.text ? r.text : ''
    })
  }

  function setResult(name, state, text) {
    if (!text && !state) delete S.results[name]
    else S.results[name] = { state: state || '', text: text || '' }
    applyResultEls(name)
  }

  function dshOk() {
    return !!(S.status.dsh && S.status.dsh.ok)
  }

  function sidebarConnHtml() {
    const ok = dshOk()
    return `<div class="conn${ok ? '' : ' is-off'}"><span class="dot ${ok ? 'ok live' : 'warn'}"></span><span>${ok ? 'DSH 已连接' : 'DSH 未连接'}</span></div>`
  }

  function dshStatusHtml() {
    const d = S.status.dsh || {}
    if (d.ok) {
      const bits = []
      if (d.base) bits.push(stripProto(d.base))
      if (d.sessionId) bits.push(shortId(d.sessionId))
      return `<span class="dot ok"></span><span class="stat-title">DSH 连接</span><span class="stat-text">已连接${bits.length ? ' · ' + esc(bits.join(' · ')) : ''}</span>`
    }
    return `<span class="dot warn"></span><span class="stat-title">DSH 连接</span><span class="stat-text">${d.error ? '未连接：' + esc(d.error) : '未连接'}</span>`
  }

  function keyBadgeHtml(flag, draftKey) {
    if (S.config[flag]) return '<span class="badge ok">已保存</span>'
    if ((S.draft[draftKey] || '').trim()) return '<span class="badge warn">保存后生效</span>'
    return '<span class="badge muted">还没填</span>'
  }

  function wakeReadyHtml() {
    if (!S.config.wakeEnabled) return '<span class="badge muted">语音唤醒已关</span>'
    const ready = !!(S.status.wake && S.status.wake.ready)
    return ready ? '<span class="badge ok">本地唤醒已就绪</span>' : '<span class="badge warn">本地唤醒未就绪</span>'
  }

  function dockCurrentHtml() {
    return `<strong>${esc(DOCK_LABELS[S.config.dhvDock] || DOCK_LABELS['top-right'])}</strong>`
  }

  function dockPreviewInnerHtml() {
    const dock = DOCK_LABELS[S.config.dhvDock] ? S.config.dhvDock : 'top-right'
    return `<div class="preview-screen" aria-hidden="true">
      <div class="preview-taskbar"><span class="tb-orb"></span><span>DHV</span></div>
      <div class="preview-overlay" data-dock="${esc(dock)}">
        <span class="po-orb"><i></i><i></i><i></i></span>
        <span class="po-name">DHV</span>
        <span class="po-sub">语音待命</span>
      </div>
    </div>`
  }

  function hotkeyStatusHtml() {
    if (S.hotkeyRec.active) return ''
    const want = (S.config.hotkey || '').trim()
    const actual = (S.status.hotkey || '').trim()
    if (!want) return `<span class="dot warn"></span><span>还没设置热键，点「改」录一个。</span>`
    if (actual && normHotkey(actual) === normHotkey(want)) {
      return `<span class="dot ok"></span><span>已注册：<kbd>${esc(prettyHotkey(actual))}</kbd></span>`
    }
    if (actual) {
      return `<span class="dot warn"></span><span>已保存，但实际生效的是 <kbd>${esc(prettyHotkey(actual))}</kbd>；新热键可能被占用了，换一个组合试试。</span>`
    }
    return `<span class="dot warn"></span><span>还没有注册成功，可能被占用或写法不对；换一个组合试试。</span>`
  }

  function hotkeyBoxHtml() {
    if (S.hotkeyRec.active) {
      const hint = S.hotkeyRec.hint || '至少带一个修饰键（Ctrl / Alt / Shift / Meta），或 F1–F12；Esc 取消'
      return `<div class="hotkey-box is-recording" id="hotkeyBox">
        <span class="rec-dot" aria-hidden="true"></span>
        <span class="hotkey-rec-text">请按下新的组合键…</span>
        <button type="button" class="btn btn-ghost btn-sm" data-action="hotkey-cancel">取消</button>
        <span class="hotkey-rec-hint" id="hotkeyRecHint">${esc(hint)}</span>
      </div>`
    }
    const label = prettyHotkey(S.config.hotkey) || '未设置'
    return `<div class="hotkey-box" id="hotkeyBox">
      <kbd class="hotkey-kbd">${esc(label)}</kbd>
      <button type="button" class="btn btn-secondary btn-sm" data-action="hotkey-record"${S.hotkeyRec.saving ? ' disabled aria-busy="true"' : ''}>${icon('keyboard', 15)} ${S.hotkeyRec.saving ? '保存中…' : '改'}</button>
    </div>`
  }

  function asrTestHtml() {
    const t = S.asrTest
    if (t.phase === 'recording') {
      return `<button type="button" class="btn btn-primary" data-action="asr-test">停止</button><span class="test-state"><i class="rec-dot" aria-hidden="true"></i>正在录音… 4 秒后自动停</span>`
    }
    if (t.phase === 'processing') {
      return `<button type="button" class="btn btn-secondary" disabled aria-busy="true">识别中…</button><span class="test-state"><i class="spinner" aria-hidden="true"></i>正在识别…</span>`
    }
    if (t.phase === 'done') {
      return `<button type="button" class="btn btn-secondary" data-action="asr-test">${icon('mic', 16)} 测试</button><span class="test-result"><span class="test-result-label">识别结果</span><span class="test-result-text">${esc(t.text)}</span></span>`
    }
    if (t.phase === 'error') {
      return `<button type="button" class="btn btn-secondary" data-action="asr-test">${icon('mic', 16)} 测试</button><span class="result err">${esc(t.error)}</span>`
    }
    return `<button type="button" class="btn btn-secondary" data-action="asr-test">${icon('mic', 16)} 测试</button>`
  }

  function findSessionTitle(sid) {
    if (!sid) return ''
    const hit = (S.sessions.list || []).find((s) => s.sessionId === sid)
    return hit && hit.title ? hit.title : ''
  }

  function summaryHtml() {
    let asr
    if (S.config.asrBackend === 'local') asr = ['本地识别', '千问 ASR（Qwen3-ASR-1.7B）']
    else if (S.config.asrProvider === 'openai') asr = ['云端识别', `OpenAI 兼容 · ${S.config.asrCloudModel}`]
    else if (S.config.asrProvider === 'deepseek') asr = ['云端识别', 'DeepSeek 语音识别（/v1/tools/asr）']
    else asr = ['云端识别', '百炼 Qwen-Audio-ASR']
    let tts
    if (S.config.ttsBackend === 'edge') {
      const ev = EDGE_VOICES.find((v) => v.value === S.config.edgeVoice)
      tts = ['免费线上', 'Edge TTS · ' + (ev ? ev.label.split(' · ')[0] : '晓晓')]
    } else if (S.config.ttsBackend === 'local') tts = ['本地合成', '自备']
    else if (S.config.ttsProvider === 'deepseek') tts = ['云端合成', 'DeepSeek TTS · ' + (S.config.ttsCloudVoice === 'tide' ? 'tide' : 'stella')]
    else if (S.config.ttsProvider === 'openai') tts = ['云端合成', `OpenAI 兼容 · ${S.config.ttsCloudModel}`]
    else tts = ['云端合成', '千问 TTS']
    const sid = (S.config.dshMainSessionId || '').trim()
    const title = findSessionTitle(sid) || shortId(sid) || '还没选'
    const dock = DOCK_LABELS[S.config.dhvDock] || DOCK_LABELS['top-right']
    const rows = [
      ['名字', (S.config.assistantName || '').trim() || '—', '助手名字'],
      ['听', asr[0], asr[1]],
      ['说', tts[0], tts[1]],
      ['会话', title, 'DSH 主会话'],
      ['位置', dock, ''],
    ]
    return rows
      .map(
        ([k, v, sub]) =>
          `<div class="sum-row"><span class="sum-key">${esc(k)}</span><span class="sum-val">${esc(v)}${
            sub ? `<span class="sum-sub">${esc(sub)}</span>` : ''
          }</span></div>`
      )
      .join('')
  }

  function doneNoteHtml() {
    const ok = S.finishState === 'ok'
    if (ok) return `<span class="is-ok">${icon('check', 14)} 之后点任务栏里的 DHV 就能回到设置；改哪一项都即时生效。</span>`
    return '之后点任务栏里的 DHV 就能回到设置；这里改的东西都会即时生效。'
  }

  function confirmResetBannerHtml() {
    if (!S.confirmReset) return ''
    return `<div class="confirm-bar">
      <span class="confirm-text">会切回第一步重新走一遍引导；现有配置不会清空，直到你重新保存。</span>
      <span class="confirm-actions">
        <button type="button" class="btn btn-ghost btn-sm" data-action="reset-cancel">取消</button>
        <button type="button" class="btn btn-primary btn-sm" data-action="reset-confirm">确认重来</button>
      </span>
    </div>`
  }

  function sessionsHtml() {
    const st = S.sessions
    const selected = (S.config.dshMainSessionId || '').trim()
    const anySel = st.list.some((s) => s.sessionId === selected)
    let body = ''
    if (st.loading && !st.list.length) {
      body = `<div class="sessions-state"><i class="spinner" aria-hidden="true"></i>正在读取会话…</div>`
    } else if (st.status === 'error') {
      body = `<div class="sessions-state sessions-error">${icon('alert', 15)}<span>读取会话失败：${esc(st.error || '未知错误')}</span><button type="button" class="btn btn-secondary btn-sm" data-action="refresh-sessions">重试</button></div>`
    } else if (!st.list.length) {
      body = `<div class="sessions-state">DSH 里还没有会话；先在 DSH 里开一个对话，再点「刷新」。</div>`
    } else {
      body = `<div class="session-list" role="radiogroup" aria-label="DSH 会话">${st.list
        .map((s) => {
          const sid = s.sessionId || ''
          const isSel = sid === selected || (!anySel && !!s.current)
          const running = !!s.running
          const title = s.title || '未命名会话'
          const time = fmtTime(s.updatedAt)
          return `<button type="button" class="session-row${isSel ? ' is-selected' : ''}" role="radio" aria-checked="${isSel}" data-action="pick-session" data-value="${esc(sid)}">
            <span class="session-radio" aria-hidden="true"></span>
            <span class="session-body">
              <span class="session-title">${esc(title)}</span>
              ${time ? `<span class="session-meta">${esc(time)}</span>` : ''}
            </span>
            <span class="session-badges">${running ? '<span class="badge ok">正在运行</span>' : ''}${isSel ? '<span class="badge blue">当前</span>' : ''}</span>
          </button>`
        })
        .join('')}</div>`
    }
    return `<div class="sessions-block">
      <div class="sessions-head">
        <div class="sessions-title">DSH 会话</div>
        <button type="button" class="btn btn-ghost btn-sm" data-action="refresh-sessions"${st.loading ? ' disabled aria-busy="true"' : ''}>${icon('rotate', 14)} ${st.loading ? '读取中…' : '刷新'}</button>
      </div>
      ${body}
    </div>`
  }

  function dshBlockHtml() {
    return `<div class="stat-box">
      <div class="stat-row">
        <div class="stat-main" data-slot="dsh-status">${dshStatusHtml()}</div>
        <button type="button" class="btn btn-secondary btn-sm" data-action="test-dsh">检测连接</button>
      </div>
      ${resultNode('dsh')}
    </div>
    ${sessionsHtml()}`
  }

  async function loadDshSessions(force = false) {
    if (S.sessions.loading) return
    if (!force && S.sessions.status === 'ok' && Date.now() - S.sessions.at < 15000) return
    S.sessions.loading = true
    S.sessions.error = ''
    if (dshViewActive()) renderPanelOnly({ keepScroll: true })
    try {
      const res = await invoke('listDshSessions')
      if (!res || res.ok === false) throw new Error((res && res.error) || '读取会话列表失败')
      S.sessions = { status: 'ok', list: Array.isArray(res.sessions) ? res.sessions.slice() : [], error: '', loading: false, at: Date.now() }
      if (S.firstRun && !(S.config.dshMainSessionId || '').trim() && S.sessions.list.length) {
        const cur = S.sessions.list.find((x) => x.current) || S.sessions.list[0]
        if (cur && cur.sessionId) S.config.dshMainSessionId = cur.sessionId
      }
    } catch (e) {
      S.sessions = { status: 'error', list: S.sessions.list, error: errMsg(e), loading: false, at: Date.now() }
    }
    if (dshViewActive()) renderPanelOnly({ keepScroll: true })
  }

  function dshViewActive() {
    if (S.firstRun) return STEP_IDS[S.step] === 'dsh'
    return S.panel === 'dsh'
  }

  function optionHtml({ key, value, iconName, title, sub, specs }) {
    const selected = S.config[key] === value
    return `<button type="button" class="option${selected ? ' is-selected' : ''}" role="radio" aria-checked="${selected}" data-action="set-option" data-key="${esc(key)}" data-value="${esc(value)}">
      <span class="option-icon">${icon(iconName, 18)}</span>
      <span class="option-body">
        <span class="option-title">${esc(title)}</span>
        <span class="option-sub">${esc(sub)}</span>
        <span class="option-spec">${specs
          .map((s, i) => `${i ? '<span class="sep">·</span>' : ''}<span>${esc(s)}</span>`)
          .join('')}</span>
      </span>
      <span class="option-check">${icon('check', 12)}</span>
    </button>`
  }

  function optionsHtml(label, items) {
    return `<div class="options" role="radiogroup" aria-label="${esc(label)}">${items.map(optionHtml).join('')}</div>`
  }

  function asrOptionsHtml() {
    const opts = [{ key: 'asrBackend', value: 'cloud', iconName: 'cloud', title: '云端识别（默认）', sub: '百炼 Qwen-Audio / DeepSeek / 其他兼容服务', specs: ['约 0.5–0.9 秒', '按量计费，很便宜'] }]
    if (S.config.asrBackend === 'local') {
      opts.unshift({ key: 'asrBackend', value: 'local', iconName: 'hard-drive', title: '本地识别（自备）', sub: '千问 ASR（模型不随包）', specs: ['0 元', '约 1 秒', '占 3.9G 显存'] })
    }
    return optionsHtml('转文字引擎', opts)
  }

  function localAsrGuideHtml() {
    return `<div class="notice" style="margin-top:12px">${icon('info', 17)}<div>
      <strong>本地识别（自备，不在包里）</strong><br>
      主包不带本地 ASR 模型与运行环境（0.6B 模型约 1.8GB + 运行环境约 1GB，需要 NVIDIA 显卡与 Python）。想离线跑的话，包里带了接口脚本 <span class="code">tools/local-asr-server.py</span> 和 README「本地 ASR」：在 DSH 里让 DeepSeek 帮你装就行。
      <div style="margin-top:8px"><button type="button" class="btn btn-secondary btn-sm" data-action="copy-local-asr">${icon('file', 15)} 复制给 DeepSeek 的话</button></div>
      <p class="hint">把复制的话粘贴到 DSH 发给 DeepSeek，它会按 README 装模型、建环境、接上 DHV；配好后把 <span class="code">config.json</span> 的 <span class="code">asrBackend</span> 改成 <span class="code">local</span>。硬件不够就用云端。</p>
    </div></div>`
  }

  function ttsOptionsHtml() {
    return optionsHtml('语音引擎', [
      { key: 'ttsBackend', value: 'edge', iconName: 'globe', title: '免费线上', sub: '微软 Edge TTS · 不用 Key', specs: ['0 元', '0 显存', '需联网'] },
      { key: 'ttsBackend', value: 'cloud', iconName: 'cloud', title: '云端合成', sub: 'DeepSeek TTS（默认）/ 千问（支持克隆）/ OpenAI 兼容', specs: ['按量计费', '默认 DeepSeek'] },
    ])
  }

  function providerCardsHtml(kind, current, items) {
    return `<div class="provider-grid" role="radiogroup" aria-label="${kind === 'asr' ? 'ASR 接入方式' : 'TTS 接入方式'}">${items
      .map((it) => {
        const on = current === it.value
        return `<button type="button" class="provider-card${on ? ' is-selected' : ''}" role="radio" aria-checked="${on}" data-action="${kind === 'asr' ? 'set-asr-provider' : 'set-tts-provider'}" data-value="${esc(it.value)}">
          <span class="provider-icon">${icon(it.icon, 16)}</span>
          <span class="provider-body">
            <span class="provider-title">${esc(it.title)}</span>
            <span class="provider-sub">${esc(it.sub)}</span>
          </span>
          <span class="option-check">${icon('check', 11)}</span>
        </button>`
      })
      .join('')}</div>`
  }

  function textFieldHtml({ id, label, value, dataInput, placeholder = '', mono = false }) {
    return `<div class="field">
      <div class="field-head"><label class="field-label" for="${esc(id)}">${esc(label)}</label></div>
      <input id="${esc(id)}" class="input${mono ? ' input-path' : ''}" value="${esc(value || '')}" placeholder="${esc(placeholder)}" spellcheck="false" autocomplete="off" aria-label="${esc(label)}" data-input="${esc(dataInput)}" />
    </div>`
  }

  function keyFieldHtml({ id, field, draftKey, flag, label, placeholder = '留空沿用已有', marginTop = 12, hint = '' }) {
    const visible = !!S.keyVisible[draftKey]
    return `<div class="field" style="margin-top:${marginTop}px">
      <div class="field-head"><label class="field-label" for="${esc(id)}">${esc(label)}</label><span data-slot="${esc(field)}-badge">${keyBadgeHtml(flag, draftKey)}</span></div>
      <div class="input-wrap">
        <input id="${esc(id)}" class="input" type="${visible ? 'text' : 'password'}" value="${esc(S.draft[draftKey] || '')}" placeholder="${esc(placeholder)}" autocomplete="off" spellcheck="false" aria-label="${esc(label)}" data-input="${esc(draftKey)}" />
        <button type="button" class="input-affix" data-action="toggle-key" data-key="${esc(draftKey)}" title="${visible ? '隐藏密钥' : '显示密钥'}" aria-label="${visible ? '隐藏密钥' : '显示密钥'}">${icon(visible ? 'eye-off' : 'eye', 16)}</button>
      </div>
      ${hint ? `<p class="hint">${hint}</p>` : ''}
    </div>`
  }

  function asrEngineHtml() {
    const c = S.config
    let detail = ''
    if (c.asrBackend === 'local') {
      detail = `<div class="notice notice-danger">${icon('alert', 17)}<div><strong>选本地识别前先看硬件。</strong>需要 NVIDIA 显卡：显存 ≥6GB（建议 8GB），模型约占 3.9GB；内存 ≥ 8GB（建议 16GB；加载时至少 4–5GB 空闲）；磁盘 ≥5GB；并装好 CUDA 驱动。不满足请改用云端识别。</div></div>
      <p class="hint hint-inline">本地暂时使用千问 ASR（Qwen3-ASR-1.7B，开源）。</p>`
    } else if (c.asrProvider === 'deepseek') {
      detail = `${providerCardsHtml('asr', 'deepseek', ASR_PROVIDERS)}
      <div class="provider-fields">
        <p class="hint">用 <strong>DeepSeek Key</strong>（和 TTS 共用：TTS 设置里填的那个 / <span class="code">DEEPSEEK_API_KEY</span> / 凭据文件）。调用官方 <span class="code">/v1/tools/asr</span>，按量计费（约 0.39 元/小时）；还没填 Key 的话，在下一步 TTS 设置里填好就能用。</p>
      </div>`
    } else if (c.asrProvider === 'bailian') {
      detail = `${providerCardsHtml('asr', 'bailian', ASR_PROVIDERS)}
      <div class="provider-fields">
        <div class="field-grid">
          ${textFieldHtml({ id: 'asrModelBailian', label: '模型名', value: c.asrCloudModel, dataInput: 'asrCloudModel', placeholder: DEFAULTS.asrBailianModel })}
          ${keyFieldHtml({ id: 'apiKeyAsr', field: 'apikey', draftKey: 'apiKey', flag: 'hasApiKey', label: '百炼 API Key', marginTop: 0 })}
        </div>
        <p class="hint">百炼 key 与 TTS 共用；留空沿用已有。</p>
      </div>`
    } else {
      detail = `${providerCardsHtml('asr', 'openai', ASR_PROVIDERS)}
      <div class="provider-fields">
        <div class="field-grid">
          ${textFieldHtml({ id: 'asrBaseUrl', label: 'baseURL', value: c.asrBaseUrl, dataInput: 'asrBaseUrl', placeholder: DEFAULTS.openaiBase, mono: true })}
          ${textFieldHtml({ id: 'asrModelOpenai', label: '模型', value: c.asrCloudModel, dataInput: 'asrCloudModel', placeholder: DEFAULTS.asrOpenaiModel })}
        </div>
        <p class="hint">OpenAI / Groq / 硅基流动等兼容 <span class="code">/audio/transcriptions</span> 的都能用。</p>
        ${keyFieldHtml({ id: 'asrKey', field: 'asr-key', draftKey: 'asrApiKey', flag: 'hasAsrApiKey', label: 'API Key', marginTop: 12, hint: '留空沿用已有。' })}
      </div>`
    }
    return `${asrOptionsHtml()}${detail}${c.asrBackend === 'local' ? '' : localAsrGuideHtml()}`
  }

  function asrTestRowHtml() {
    return `<div class="test-row" data-slot="asr-test">${asrTestHtml()}</div>`
  }

  function cloneBoxHtml() {
    const p = (S.voiceSample && S.voiceSample.path) || ''
    return `<div class="notice" style="margin-top:12px">${icon('info', 17)}<div>
      <strong>克隆声音（千问 TTS 支持）</strong><br>
      把一段 <b>10–20 秒</b> 的纯净人声存到本地：安静环境、无背景音乐/杂音、只一个人说话、<b>语气平静自然</b>（不要喊、不要笑、不要刻意念稿）。<br>
      点下面按钮选音频保存（也可以自己放好文件；wav / mp3），然后把保存路径发给 DSH 里的 DeepSeek，说「帮我用这个音频克隆千问 TTS 音色」；它会自己调百炼的克隆接口帮你克隆，克隆好的音色会出现在下方音色下拉里。
      <div style="margin-top:8px;display:flex;align-items:center;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn btn-secondary btn-sm" data-action="pick-voice-sample">${icon('file', 15)} 选择克隆样本音频…</button>
        <span class="hint" data-slot="voice-sample">${p ? '已保存：' + esc(p) : 'wav / mp3；会保存到 data/voice-samples/'}</span>
      </div>
      <input type="file" id="voiceSampleFile" accept="audio/*" style="display:none">
      <p class="hint">需要百炼 API Key；能不能克隆取决于百炼账号的权限/额度。</p>
    </div></div>`
  }

  function ttsEngineHtml() {
    const c = S.config
    let detail = ''
    if (c.ttsBackend === 'edge') {
      detail = `<div class="notice notice-amber">${icon('info', 17)}<div><strong>免费线上（微软 Edge TTS）：</strong>不用 API Key、不占显存，需要联网；微软偶尔限流时会自动回退云端 TTS。首次使用需要 Python 包 <span class="code">edge-tts</span> 和 <span class="code">ffmpeg</span>。</div></div>`
    } else if (c.ttsBackend === 'local') {
      detail = `<div class="notice notice-amber">${icon('info', 17)}<div>默认包不再带本地 TTS（TTS 默认走 DeepSeek 云端）；本地合成仅保留给自备环境，第三方发布版不打包模型。</div></div>`
    } else if (c.ttsProvider === 'deepseek') {
      detail = `${providerCardsHtml('tts', 'deepseek', TTS_PROVIDERS)}
      <div class="provider-fields">
        ${keyFieldHtml({ id: 'ttsKeyDeepseek', field: 'deepseek-key', draftKey: 'ttsApiKey', flag: 'hasTtsApiKey', label: 'DeepSeek API Key', marginTop: 10 })}
        <p class="hint">留空沿用已有（DSH 凭据里的 DEEPSEEK_API_KEY）。固定音色，不支持克隆和语气调节；3 元/万字符（5 折 1.5，汉字×2）。</p>
      </div>`
    } else if (c.ttsProvider === 'bailian') {
      detail = `${providerCardsHtml('tts', 'bailian', TTS_PROVIDERS)}
      <div class="provider-fields">
        <div class="field-grid">
          ${textFieldHtml({ id: 'ttsModelBailian', label: '模型名', value: c.ttsCloudModel, dataInput: 'ttsCloudModel', placeholder: DEFAULTS.ttsBailianModel })}
          ${keyFieldHtml({ id: 'apiKeyTts', field: 'apikey', draftKey: 'apiKey', flag: 'hasApiKey', label: '百炼 API Key', marginTop: 0 })}
        </div>
        <p class="hint">百炼 key 与 ASR 共用；留空沿用已有。</p>
      </div>
      ${cloneBoxHtml()}`
    } else {
      detail = `${providerCardsHtml('tts', 'openai', TTS_PROVIDERS)}
      <div class="provider-fields">
        <div class="field-grid">
          ${textFieldHtml({ id: 'ttsBaseUrl', label: 'baseURL', value: c.ttsBaseUrl, dataInput: 'ttsBaseUrl', placeholder: DEFAULTS.openaiBase, mono: true })}
          ${textFieldHtml({ id: 'ttsModelOpenai', label: '模型', value: c.ttsCloudModel, dataInput: 'ttsCloudModel', placeholder: DEFAULTS.ttsOpenaiModel })}
        </div>
        <div class="field-grid" style="margin-top:10px">
          ${textFieldHtml({ id: 'ttsCloudVoice', label: 'voice', value: c.ttsCloudVoice, dataInput: 'ttsCloudVoice', placeholder: DEFAULTS.ttsOpenaiVoice })}
          ${keyFieldHtml({ id: 'ttsKey', field: 'tts-key', draftKey: 'ttsApiKey', flag: 'hasTtsApiKey', label: 'API Key', marginTop: 0 })}
        </div>
        <p class="hint">兼容 OpenAI <span class="code">/audio/speech</span> 的服务都能用；voice 如 <span class="code">alloy</span>、<span class="code">nova</span>、<span class="code">shimmer</span>。留空沿用已有。</p>
      </div>`
    }
    return `${ttsOptionsHtml()}${detail}`
  }

  function voiceRowHtml() {
    const edge = S.config.ttsBackend === 'edge'
    const ds = S.config.ttsBackend === 'cloud' && S.config.ttsProvider === 'deepseek'
    const list = edge ? EDGE_VOICES : ds ? DEEPSEEK_VOICES : VOICES
    const cur = edge ? S.config.edgeVoice : ds ? (['stella', 'tide'].includes(S.config.ttsCloudVoice) ? S.config.ttsCloudVoice : 'stella') : S.config.voice
    const key = edge ? 'edgeVoice' : ds ? 'ttsCloudVoice' : 'voice'
    return `<div class="voice-row">
      <span class="select-wrap">
        <select class="select" id="voiceSelect" aria-label="音色" data-select="${key}">
          ${list.map((v) => `<option value="${esc(v.value)}"${v.value === cur ? ' selected' : ''}>${esc(v.label)}</option>`).join('')}
        </select>
        ${icon('chevron-down', 16, 'select-chevron')}
      </span>
      <button type="button" class="btn btn-secondary" data-action="test-voice">${icon('speaker', 16)} 试听</button>
      ${resultNode('voice')}
    </div>`
  }

  function volumeFieldHtml(marginTop = 16) {
    const v = S.config.volume
    return `<div class="field" style="margin-top:${marginTop}px">
      <div class="field-head"><label class="field-label" for="volumeRange">助手音量</label><span class="field-value" data-slot="volume-val">${v}%</span></div>
      <input type="range" id="volumeRange" class="range" min="0" max="100" step="5" value="${v}" aria-label="助手音量">
    </div>`
  }

  function voiceHintHtml() {
    if (S.config.ttsBackend === 'edge') return '免费线上：微软 Edge TTS 音色（晓晓默认，也可换晓伊/云希等）；不用 Key、不占显存。'
    if (S.config.ttsBackend === 'local') return '本地合成仅自备环境；默认包不打包本地 TTS。'
    if (S.config.ttsProvider === 'deepseek') return 'DeepSeek TTS：stella（海星·女，默认）/ tide（暗潮·男）；固定音色，不支持克隆和语气调节。'
    return '云端音色：龙安欢 / 龙安风悦 开箱即用；千问 TTS 支持克隆声音，克隆好的音色会出现在这里。'
  }

  function voiceFieldHtml(marginTop = 20) {
    return `<div class="field" style="margin-top:${marginTop}px">
      <div class="field-head"><label class="field-label" for="voiceSelect">音色</label></div>
      ${voiceRowHtml()}
      <p class="hint">${voiceHintHtml()}</p>
    </div>`
  }

  function assistantNameFieldHtml() {
    return `<div class="field">
      <div class="field-head"><label class="field-label" for="assistantNameSettings">助手名字</label></div>
      <input class="input" id="assistantNameSettings" type="text" maxlength="16" placeholder="比如：小七" value="${esc(S.config.assistantName || '')}" data-input="assistantName" autocomplete="off" spellcheck="false">
      <p class="hint">改完按回车或点一下别处保存；改名后要重新训练唤醒词，新名字才会被认。</p>
    </div>`
  }

  function wakeLeadHtml() {
    return `<div class="setting-row" style="margin-top:10px">
      <div class="setting-text">
        <div class="setting-name">只在名字在句首时唤醒</div>
      </div>
      <button type="button" class="toggle" role="switch" aria-checked="${S.config.wakeRequireLead ? 'true' : 'false'}" aria-label="只在名字在句首时唤醒" data-action="toggle-wake-lead"></button>
    </div>
    <p class="hint">开：更防视频误触，但唤醒要多等一次云端复核（约慢半秒）；关：唤醒更快，视频里相近的声音可能误醒。</p>`
  }

  function wakeToggleHtml() {
    return `<div class="setting-row">
      <div class="setting-text">
        <div class="setting-name">语音唤醒 <span data-slot="wake-ready">${wakeReadyHtml()}</span></div>
      </div>
      <button type="button" class="toggle" role="switch" aria-checked="${S.config.wakeEnabled ? 'true' : 'false'}" aria-label="语音唤醒" data-action="toggle-wake"></button>
    </div>`
  }

  function fullscreenPauseHtml() {
    const on = !!S.config.wakePauseOnFullscreen
    return `<div class="setting-row" style="margin-top:10px">
      <div class="setting-text">
        <div class="setting-name">有程序全屏时暂停唤醒</div>
        <p class="hint" style="margin-top:2px">有程序全屏（看视频、演示等）的时候先不听唤醒词，退出全屏自动恢复。默认关。</p>
      </div>
      <button type="button" class="toggle" role="switch" aria-checked="${on ? 'true' : 'false'}" aria-label="有程序全屏时暂停唤醒" data-action="toggle-wake-fullscreen"></button>
    </div>`
  }

  function enrollFieldHtml(marginTop = 18) {
    return `<div class="field" style="margin-top:${marginTop}px">
      <div class="field-head"><span class="field-label">训练我的唤醒词</span></div>
      <p class="hint" style="margin-top:0">按小界面上的 5 条提示读一遍，大约 40 秒；小界面会提示每一步和结果。</p>
      <div class="actions-row">
        <button type="button" class="btn btn-soft btn-sm" data-action="start-enroll">${icon('mic', 15)} 训练我的唤醒词</button>
        <button type="button" class="btn btn-ghost btn-sm" data-action="clear-wake">${icon('trash', 15)} 清除训练</button>
        ${resultNode('enroll')}
      </div>
    </div>`
  }

  function hotkeyBlockHtml() {
    return `<div class="hotkey-box-wrap" data-slot="hotkey-box">${hotkeyBoxHtml()}</div>
    <div class="hotkey-state" data-slot="hotkey-status">${hotkeyStatusHtml()}</div>
    <div class="hotkey-extra">
      <div class="hotkey-extra-title">固定快捷键（不在这里改）</div>
      <div class="hotkey-extra-row"><kbd>Alt+X</kbd><span>唤醒 / 在听时退出 / 在说时停读（连按两下＝停读并退出）</span></div>
      <div class="hotkey-extra-row"><kbd>Alt+Z</kbd><span>长按式说话：按一下一直听，再按一下发送（不做语句是否完成的判定）</span></div>
    </div>`
  }

  function dockSectionHtml() {
    const cells = DOCK_CELLS.map((cell) => {
      if (!cell) return `<div class="dock-center" aria-hidden="true"><span class="screen-glyph"></span><span>小屏</span></div>`
      const [value, label] = cell
      const on = S.config.dhvDock === value
      return `<button type="button" class="dock-cell${on ? ' is-selected' : ''}" data-action="set-dock" data-value="${esc(value)}" aria-pressed="${on}" title="${esc(label)}" aria-label="停靠在${esc(label)}"><span class="dock-bar"><i class="b-orb"></i><i class="b-line"></i></span></button>`
    }).join('')
    return `<div class="dock-layout">
      <div class="dock-side">
        <div class="dock-grid" role="group" aria-label="小界面停靠位置">${cells}</div>
        <p class="dock-caption">当前停靠：<span data-slot="dock-current">${dockCurrentHtml()}</span></p>
      </div>
      <div class="dock-side">
        <div class="dock-preview" data-slot="dock-preview">${dockPreviewInnerHtml()}</div>
        <p class="preview-caption">${icon('shield', 13)} 白 + DeepSeek 蓝，和设置页同一套配色。</p>
      </div>
    </div>`
  }

  function uiSizeHtml() {
    const cur = S.config.uiSize || 'medium'
    const curLabel = (UI_SIZE_OPTIONS.find(([v]) => v === cur) || ['', '中'])[1]
    return `<div class="ui-size-block">
      <div class="section-head">
        <h2 class="section-title">界面大小</h2>
        <p class="section-desc">胶囊和卡片整体多大；选档位就行，不用手动拖。</p>
      </div>
      <div class="size-options" role="group" aria-label="界面大小">
        ${UI_SIZE_OPTIONS.map(([v, label]) => `<button type="button" class="size-btn${cur === v ? ' is-selected' : ''}" data-action="set-ui-size" data-value="${v}" aria-pressed="${cur === v}">${label}</button>`).join('')}
      </div>
      <p class="hint">当前：<strong data-slot="ui-size-current">${esc(curLabel)}</strong>；改完小界面马上跟着变大/变小。</p>
    </div>`
  }

  function panelHead(title, desc) {
    return `<div class="panel-head"><h1 class="panel-title">${esc(title)}</h1>${desc ? `<p class="panel-desc">${esc(desc)}</p>` : ''}</div>`
  }

  function stepHelloHtml() {
    return `<div class="wizard-scroll welcome-scroll">
      <div class="welcome">
        <div class="welcome-orb-wrap">${orb('orb-xl')}</div>
        <div class="welcome-hello">欢迎使用 DHV</div>
      </div>
    </div>`
  }

  function stepWelcomeHtml() {
    return `<div class="wizard-scroll welcome-scroll">
      <div class="welcome">
        <div class="welcome-orb-wrap">${orb('orb-xl')}</div>
        <div class="welcome-wordmark">DHV</div>
        <p class="welcome-tagline">Deep Seek Harness 实时语音唤醒与回应</p>
        <div class="welcome-privacy">${icon('lock', 13)} 所有设置都存在本机；主包不带任何个人密钥或声音样本。</div>
      </div>
    </div>`
  }

  function stepAsrHtml() {
    return `<div class="step-head">
      <h1 class="step-title">ASR 设置</h1>
      <p class="step-desc">把你的声音转换成文字</p>
    </div>
    <div class="step-body">
      ${asrEngineHtml()}
      <div class="test-wrap">${asrTestRowHtml()}</div>
    </div>`
  }

  function stepTtsHtml() {
    return `<div class="step-head">
      <h1 class="step-title">TTS 设置</h1>
      <p class="step-desc">回复会念出来。默认 DeepSeek TTS；也可换免费线上、千问（支持克隆声音）或 OpenAI 兼容。</p>
    </div>
    <div class="step-body">
      ${ttsEngineHtml()}
      ${voiceFieldHtml(10)}
    </div>`
  }

  function stepDshHtml() {
    return `<div class="step-head">
      <h1 class="step-title">DSH 设置</h1>
      <p class="step-desc">选哪个会话，语音就绑到哪个会话——就像这个会话有了嘴和耳朵。</p>
    </div>
    <div class="step-body">
      ${dshBlockHtml()}
    </div>`
  }

  function stepNameHtml() {
    const name = S.config.assistantName || ''
    return `<div class="step-head">
      <h1 class="step-title">给你的助手取个名字吧</h1>
    </div>
    <div class="step-body">
      <div class="field">
        <input class="input" id="assistantName" type="text" maxlength="16" placeholder="比如：小七" value="${esc(name)}" data-input="assistantName" autocomplete="off" spellcheck="false" autofocus>
      </div>
    </div>`
  }

  function stepWakeHtml() {
    return `<div class="step-head">
      <h1 class="step-title">唤醒设置</h1>
    </div>
    <div class="step-body">
      ${wakeToggleHtml()}
      ${enrollFieldHtml(18)}
      <div class="test-wrap">
        <div class="field-head"><span class="field-label">全局热键</span></div>
        ${hotkeyBlockHtml()}
      </div>
    </div>`
  }

  function stepDisplayHtml() {
    return `<div class="step-head">
      <h1 class="step-title">显示位置</h1>
      <p class="step-desc">选一个停靠位置。小界面和这里一样是白底蓝字，不挡你干活。</p>
    </div>
    <div class="step-body">
      ${dockSectionHtml()}
      ${uiSizeHtml()}
    </div>`
  }

  function stepDoneHtml() {
    const ok = S.finishState === 'ok'
    return `<div class="wizard-scroll">
      <div class="wizard-inner is-done">
        <div class="done">
          <div class="done-orb">${orb('orb-md')}</div>
          <h1 class="done-title">都设好了</h1>
          <p class="done-desc">${
            ok ? '设置已保存，小界面已经弹出来了；现在可以直接说话。' : '最后看一眼。点「保存并开始使用」，主进程会把设置窗收进任务栏，并弹出小界面。'
          }</p>
          <div class="done-summary" data-slot="summary">${summaryHtml()}</div>
          <p class="done-note" data-slot="finish-note">${doneNoteHtml()}</p>
        </div>
      </div>
    </div>`
  }

  function wizardDotsHtml(step) {
    return STEP_IDS.map((_, i) => `<span class="dot-step${i === step ? ' is-active' : i < step ? ' is-done' : ''}"></span>`).join('')
  }

  function stepGate(id) {
    if (S.preview) return ''
    const c = S.config
    const hasBailian = !!c.hasApiKey || !!(S.draft.apiKey || '').trim()
    if (id === 'asr') {
      return ''
    }
    if (id === 'tts') {
      if (c.ttsBackend === 'cloud') {
        if (c.ttsProvider === 'deepseek') return c.hasTtsApiKey || (S.draft.ttsApiKey || '').trim() ? '' : '先填 DeepSeek API Key，或改用免费线上'
        if (c.ttsProvider === 'bailian') return hasBailian ? '' : '先填百炼 API Key，或改用免费线上'
        return c.hasTtsApiKey || (S.draft.ttsApiKey || '').trim() ? '' : '先填 TTS API Key，或改用免费线上'
      }
      return ''
    }
    if (id === 'dsh') {
      if (!dshOk()) return 'DSH 还没连上：点「检测连接」'
      if (!(c.dshMainSessionId || '').trim()) return '先选一个 DSH 会话'
      return ''
    }
    if (id === 'name') {
      const n = (c.assistantName || '').trim()
      if (!n) return '先给你的助手取个名字'
      return ''
    }
    if (id === 'wake') {
      if (!(S.status.wake && Number(S.status.wake.trained) > 0)) return '先完成唤醒词训练（点「训练我的唤醒词」）'
      return ''
    }
    return ''
  }

  function updateGateUi() {
    try {
      if (!S.firstRun) return
      const id = STEP_IDS[S.step] || 'hello'
      const gate = stepGate(id)
      const btn = document.querySelector('[data-action="next-step"]')
      if (btn) {
        if (gate) { btn.disabled = true; btn.title = gate } else { btn.disabled = false; btn.removeAttribute('title') }
      }
      const slot = document.querySelector('[data-slot="wizard-gate"]')
      if (slot) slot.textContent = gate || ''
    } catch {}
  }

  function wizardFooterHtml() {
    const step = S.step
    const id = STEP_IDS[step] || 'hello'
    const gate = stepGate(id)
    let label = ''
    if (id === 'hello') label = '欢迎'
    else if (id === 'welcome') label = `共 ${STEP_IDS.length} 步，约 2 分钟`
    else label = `第 ${step + 1} 步，共 ${STEP_IDS.length} 步 · ${STEP_LABELS[id] || ''}`
    const left = `<div class="progress"><div class="dots" aria-hidden="true">${wizardDotsHtml(step)}</div><span class="progress-label">${esc(label)}</span></div>`
    let error = `<div class="wizard-gate" data-slot="wizard-gate">${esc(gate)}</div>`
    let right = ''
    if (id === 'hello') {
      right = `<button type="button" class="btn btn-primary btn-lg" data-action="next-step">开始</button>`
    } else if (id === 'welcome') {
      right = `<button type="button" class="btn btn-ghost" data-action="prev-step">上一步</button><button type="button" class="btn btn-primary btn-lg" data-action="next-step">开始设置</button>`
    } else if (step < LAST_STEP) {
      right = `<button type="button" class="btn btn-ghost" data-action="prev-step">上一步</button><button type="button" class="btn btn-primary btn-lg" data-action="next-step"${gate ? ' disabled' : ''}>${id === 'name' ? '下一步' : '下一步'}</button>`
    } else {
      error = `<div class="wizard-error">${resultNode('finish')}</div>`
      if (S.finishState === 'ok') {
        right = `<button type="button" class="btn btn-primary btn-lg" data-action="to-settings">打开设置</button>`
      } else {
        right = `<button type="button" class="btn btn-ghost" data-action="prev-step">上一步</button><button type="button" class="btn btn-primary btn-lg" data-action="finish"${S.busy.finish ? ' disabled aria-busy="true"' : ''}>${S.busy.finish ? '正在保存…' : '保存并开始使用'}</button>`
      }
    }
    return `<footer class="wizard-footer">${left}${error}<div class="wizard-actions">${right}</div></footer>`
  }

  function renderWizard() {
    const id = STEP_IDS[S.step] || 'welcome'
    let body = ''
    let innerClass = 'wizard-inner'
    if (id === 'hello') body = stepHelloHtml()
    else if (id === 'welcome') body = stepWelcomeHtml()
    else if (id === 'asr') body = stepAsrHtml()
    else if (id === 'tts') body = stepTtsHtml()
    else if (id === 'dsh') body = stepDshHtml()
    else if (id === 'name') body = stepNameHtml()
    else if (id === 'wake') body = stepWakeHtml()
    else body = stepDoneHtml()
    const wrapped = id === 'hello' || id === 'welcome' || id === 'done' ? body : `<div class="wizard-scroll"><div class="${innerClass}">${body}</div></div>`
    return `<div class="wizard">${wrapped}${wizardFooterHtml()}</div>`
  }

  function renderSidebar() {
    return `<aside class="sidebar" aria-label="设置导航">
      <div class="brand">
        ${orb('orb-sm')}
        <div class="brand-text">
          <span class="brand-name">DHV</span>
          <span class="brand-sub">语音助手</span>
        </div>
      </div>
      <nav class="nav" aria-label="设置分区">
        ${PANELS.map(
          (p) =>
            `<button type="button" class="nav-item${S.panel === p.id ? ' is-active' : ''}" data-action="nav" data-value="${esc(p.id)}"${S.panel === p.id ? ' aria-current="page"' : ''}>${icon(p.icon, 18)}<span>${esc(p.label)}</span></button>`
        ).join('')}
      </nav>
      <div class="sidebar-foot">
        <div data-slot="sidebar-conn">${sidebarConnHtml()}</div>
        <div class="sidebar-version">DHV v${esc(S.app.version || '0.9.0')}</div>
        <div class="sidebar-savehint">改动即时保存</div>
      </div>
    </aside>`
  }

  function panelAsr() {
    return `${panelHead('ASR 设置', '你说话之后，先由它把声音转成文字。')}
    <section class="section">
      ${asrEngineHtml()}
    </section>
    <section class="section">
      ${asrTestRowHtml()}
    </section>`
  }

  function panelTts() {
    return `${panelHead('TTS 设置', '回复会念出来。默认 DeepSeek TTS；也可换免费线上、千问（支持克隆声音）或 OpenAI 兼容。')}
    <section class="section">
      ${ttsEngineHtml()}
    </section>
    <section class="section">
      <div class="section-head"><h2 class="section-title">音色</h2></div>
      ${voiceRowHtml()}
      <p class="hint">${voiceHintHtml()}</p>
      ${volumeFieldHtml(14)}
    </section>`
  }

  function panelDsh() {
    return `${panelHead('DSH 设置', '选哪个会话，语音就绑到哪个会话——就像这个会话有了嘴和耳朵。')}
    <section class="section">
      ${dshBlockHtml()}
    </section>`
  }

  function panelWake() {
    return `${panelHead('唤醒设置', '')}
    <section class="section">
      <div class="section-head"><h2 class="section-title">助手名字</h2></div>
      ${assistantNameFieldHtml()}
    </section>
    <section class="section">
      ${wakeToggleHtml()}
      ${wakeLeadHtml()}
      ${fullscreenPauseHtml()}
      ${enrollFieldHtml(18)}
    </section>
    <section class="section">
      <div class="section-head"><h2 class="section-title">热键</h2></div>
      ${hotkeyBlockHtml()}
    </section>`
  }

  function panelDisplay() {
    return `${panelHead('显示位置', '小界面停在哪、长什么样。选一个位置，它马上挪过去。')}
    <section class="section">
      <div class="section-head">
        <h2 class="section-title">停靠位置</h2>
        <p class="section-desc">白 + DeepSeek 蓝，和这里同一套配色；停靠到不同位置，小界面用对应的布局。</p>
      </div>
      ${dockSectionHtml()}
    </section>
    <section class="section">
      ${uiSizeHtml()}
    </section>`
  }

  function updateNoteText() {
    const u = S.update || {}
    const cur = (S.app && S.app.version) || '0.9.0'
    if (u.phase === 'checking') return '正在检查 GitHub 上的最新版本…'
    if (u.phase === 'done') {
      if (u.hasUpdate) return `发现新版本 v${u.latest}（当前 v${u.current || cur}）。`
      return `当前 v${u.current || cur}，已是最新（GitHub 最新 v${u.latest}）。`
    }
    if (u.phase === 'error') return `检查失败：${u.error || '未知错误'}（当前 v${cur}）`
    return `当前 v${cur}；点一下检测 GitHub 上有没有新版本。`
  }

  function updateActionsHtml() {
    const u = S.update || {}
    if (u.phase === 'done' && u.hasUpdate && u.url) {
      return `<div style="margin-top:10px"><button type="button" class="btn btn-primary btn-sm" data-action="open-release">${icon('globe', 15)} 打开发布页 v${esc(u.latest)}</button>${u.notes ? `<p class="hint" style="margin-top:8px;white-space:pre-wrap">${esc(u.notes)}</p>` : ''}</div>`
    }
    return ''
  }

  function refreshUpdateUi() {
    try {
      const n = document.querySelector('[data-slot="update-note"]')
      if (n) n.textContent = updateNoteText()
      const a = document.querySelector('[data-slot="update-actions"]')
      if (a) a.innerHTML = updateActionsHtml()
      const btn = document.querySelector('[data-action="check-update"]')
      if (btn) btn.disabled = (S.update && S.update.phase) === 'checking'
    } catch {}
  }

  async function runUpdateCheck() {
    if (S.update && S.update.phase === 'checking') return
    if (S.preview) {
      toast('info', '预览模式：这里会去 GitHub 检查新版本')
      return
    }
    S.update = Object.assign({}, S.update, { phase: 'checking', at: Date.now(), error: '' })
    refreshUpdateUi()
    try {
      const res = await S.api.checkUpdate()
      if (!res || !res.ok) throw new Error((res && res.error) || '检测失败')
      S.update = { phase: 'done', current: res.current || (S.app && S.app.version) || '', latest: res.latest || '', hasUpdate: !!res.hasUpdate, url: res.url || '', notes: res.notes || '', error: '', at: Date.now(), repo: res.repo || '' }
    } catch (e) {
      S.update = { phase: 'error', current: (S.app && S.app.version) || '', latest: '', hasUpdate: false, url: '', notes: '', error: String(e?.message || e), at: Date.now(), repo: '' }
    }
    refreshUpdateUi()
  }

  function panelAbout() {
    const ver = S.app.version || '0.9.0'
    const dataDir = S.status.dataDir || '—'
    const logsDir = S.status.logsDir || '—'
    const configPath = S.status.configPath || '—'
    return `${panelHead('关于', '版本、文件位置。')}
    <section class="section">
      <div class="about-brand">
        ${orb('orb-sm')}
        <div class="about-wordmark">
          <span class="about-name">DHV</span>
          <span class="about-ver">v${esc(ver)}${S.app.packaged ? ' · 便携版' : ''}</span>
        </div>
      </div>
      <p class="about-lead">DHV 是 DeepSeek Harness 的语音前端。</p>
      <div class="info-list">
        <div class="info-row">
          <span class="info-key">数据目录</span>
          <span class="info-val path">${esc(dataDir)}</span>
          <button type="button" class="btn btn-secondary btn-sm" data-action="open-data">${icon('folder', 15)} 打开数据目录</button>
        </div>
        <div class="info-row">
          <span class="info-key">日志</span>
          <span class="info-val path">${esc(logsDir)}</span>
          <button type="button" class="btn btn-secondary btn-sm" data-action="open-logs">${icon('file', 15)} 打开日志</button>
        </div>
        <div class="info-row">
          <span class="info-key">配置文件</span>
          <span class="info-val path">${esc(configPath)}</span>
        </div>
      </div>
      <div class="about-actions">
        <div class="action-row">
          <div class="action-text">
            <div class="action-name">退出 DHV</div>
            <p class="action-note">小界面和语音服务一起停掉。</p>
          </div>
          <button type="button" class="btn btn-danger" data-action="quit">${icon('power', 15)} 退出 DHV</button>
        </div>
        <div class="action-row">
          <div class="action-text">
            <div class="action-name">检测当前版本</div>
            <p class="action-note" data-slot="update-note">${esc(updateNoteText())}</p>
            <div data-slot="update-actions">${updateActionsHtml()}</div>
          </div>
          <button type="button" class="btn btn-secondary" data-action="check-update"${S.update && S.update.phase === 'checking' ? ' disabled' : ''}>${icon('rotate', 15)} 检测当前版本</button>
        </div>
      </div>
    </section>`
  }

  function renderPanel() {
    switch (S.panel) {
      case 'tts':
        return panelTts()
      case 'dsh':
        return panelDsh()
      case 'wake':
        return panelWake()
      case 'display':
        return panelDisplay()
      case 'about':
        return panelAbout()
      case 'asr':
      default:
        return panelAsr()
    }
  }

  function renderSettings() {
    return `<section class="sheet" aria-label="DHV 设置">
      <div class="panel-scroll">
        <div class="panel">${renderPanel()}</div>
      </div>
    </section>`
  }

  function currentViewKey() {
    return S.firstRun ? 'onb:' + S.step : 'set:' + S.panel
  }

  function render() {
    const app = $('#app')
    const stage = $('#stage')
    if (!app || !stage) return
    app.dataset.view = S.firstRun ? 'onboarding' : 'settings'
    const ctx = $('#titlebarContext')
    if (ctx) ctx.textContent = S.firstRun ? '首次设置' : '设置'
    document.title = 'DHV'
    if (S.firstRun) {
      stage.innerHTML = `<section class="sheet" aria-label="DHV 首次设置">${renderWizard()}</section>`
    } else {
      stage.innerHTML = `${renderSidebar()}${renderSettings()}`
    }
    if (dshViewActive() && S.sessions.status === 'idle' && !S.sessions.loading) {
      setTimeout(() => loadDshSessions(), 0)
    }
  }

  function updateNavActive() {
    $$('.nav-item').forEach((b) => {
      const on = b.dataset.value === S.panel
      b.classList.toggle('is-active', on)
      if (on) b.setAttribute('aria-current', 'page')
      else b.removeAttribute('aria-current')
    })
  }

  function renderPanelOnly({ keepScroll = false } = {}) {
    if (S.firstRun) return render()
    const stage = $('#stage')
    const scroller = stage && stage.querySelector('.panel-scroll')
    const panel = scroller && scroller.querySelector('.panel')
    if (!stage || !scroller || !panel || !stage.querySelector('.sidebar')) return render()
    const t0 = performance.now()
    const oldTop = scroller.scrollTop
    panel.innerHTML = renderPanel()
    scroller.scrollTop = keepScroll ? oldTop : 0
    updateNavActive()
    syncSlots()
    if (dshViewActive() && S.sessions.status === 'idle' && !S.sessions.loading) {
      setTimeout(() => loadDshSessions(), 0)
    }
    const ms = performance.now() - t0
    if (ms > 40) console.log(`[settings] renderPanel ${Math.round(ms)}ms`)
  }

  function renderBootError(err) {
    const stage = $('#stage')
    if (!stage) return
    stage.innerHTML = `<div class="boot-error">
      <div class="boot-error-title">设置没能打开</div>
      <div class="boot-error-text">${esc(errMsg(err))}</div>
      <button type="button" class="btn btn-primary" data-action="retry-boot">再试一次</button>
    </div>`
  }

  function abortAsrTest() {
    asrRunSeq++
    clearTimeout(asrAutoTimer)
    asrAutoTimer = null
    try {
      if (asrRecorder) {
        asrRecorder.onstop = null
        if (asrRecorder.state !== 'inactive') asrRecorder.stop()
      }
    } catch {}
    try {
      if (asrStream) asrStream.getTracks().forEach((t) => t.stop())
    } catch {}
    asrRecorder = null
    asrStream = null
    asrChunks = []
    S.asrTest = { phase: 'idle', text: '', error: '' }
  }

  function goStep(n) {
    if (n < 0 || n > LAST_STEP || n === S.step) return
    abortAsrTest()
    S.hotkeyRec.active = false
    S.hotkeyRec.hint = ''
    if (n === LAST_STEP) S.finishState = S.finishState === 'ok' ? 'ok' : 'idle'
    const enteringDsh = STEP_IDS[n] === 'dsh'
    S.step = n
    S.results = {}
    S.busy.finish = false
    S.confirmReset = false
    if (enteringDsh && S.sessions.status === 'ok' && Date.now() - S.sessions.at > 30000) S.sessions = emptySessions()
    render()
    if (S.firstRun && STEP_IDS[n] === 'dsh' && S.sessions.status === 'idle') {
      loadDshSessions(true).then(() => {
        if (S.firstRun && STEP_IDS[S.step] === 'dsh') render()
      })
    }
  }

  function goPanel(id) {
    if (!PANELS.some((p) => p.id === id)) return
    abortAsrTest()
    S.hotkeyRec.active = false
    S.hotkeyRec.hint = ''
    const enteringDsh = id === 'dsh'
    S.panel = id
    S.results = {}
    S.confirmReset = false
    S.keyVisible = {}
    if (enteringDsh && S.sessions.status === 'ok' && Date.now() - S.sessions.at > 30000) S.sessions = emptySessions()
    renderPanelOnly()
    if (id === 'about' && Date.now() - ((S.update && S.update.at) || 0) > 5 * 60 * 1000) {
      setTimeout(() => { if (S.panel === 'about') runUpdateCheck() }, 250)
    }
  }

  function echoStatusFromPatch(patch) {
    if (patch.hotkey !== undefined) S.status.hotkey = patch.hotkey
    if (patch.dhvDock !== undefined) S.status.dock = patch.dhvDock
    if (patch.asrBackend !== undefined) S.status.asr = Object.assign({}, S.status.asr, { backend: patch.asrBackend })
    if (patch.ttsBackend !== undefined) S.status.tts = Object.assign({}, S.status.tts, { backend: patch.ttsBackend })
    if (patch.voice !== undefined) S.status.tts = Object.assign({}, S.status.tts, { voice: patch.voice })
    if (patch.wakeEnabled !== undefined) S.status.wake = Object.assign({}, S.status.wake, { enabled: !!patch.wakeEnabled })
    if (patch.dshMainSessionId) S.status.dsh = Object.assign({}, S.status.dsh, { sessionId: patch.dshMainSessionId })
    if (patch.apiKey) S.config.hasApiKey = true
    if (patch.asrApiKey) S.config.hasAsrApiKey = true
    if (patch.ttsApiKey) S.config.hasTtsApiKey = true
  }

  async function savePatch(patch, opts = {}) {
    const seq = ++S.saveSeq
    try {
      const res = await invoke('saveSettings', patch)
      if (!res || res.ok === false) throw new Error((res && res.error) || '保存失败')
      if (seq >= S.saveApplied) {
        S.saveApplied = seq
        if (res.config && typeof res.config === 'object') {
          for (const f of ['hasApiKey', 'hasAsrApiKey', 'hasTtsApiKey']) {
            if (typeof res.config[f] === 'boolean') S.config[f] = res.config[f]
          }
        }
        if (res.status) {
          S.status = normalizeStatus(res.status)
        } else {
          echoStatusFromPatch(patch)
          if (!S.preview) {
            clearTimeout(S.statusTimer)
            S.statusTimer = setTimeout(() => { refreshStatus().catch(() => {}) }, 350)
          }
        }
        syncSlots()
      }
      toast('ok', opts.okText || '已保存')
      return true
    } catch (err) {
      if (typeof opts.onError === 'function') {
        try {
          opts.onError(err)
        } catch {}
      }
      toast('err', '保存失败：' + errMsg(err), { sticky: true })
      return false
    }
  }

  async function changeConfig(patch, opts = {}) {
    const prev = {}
    let changed = false
    for (const k of Object.keys(patch)) {
      prev[k] = S.config[k]
      if (S.config[k] !== patch[k]) changed = true
    }
    if (!changed) return true
    Object.assign(S.config, patch)
    if (opts.rerender !== false) renderPanelOnly({ keepScroll: true })
    if (S.firstRun) {
      syncSlots()
      return true
    }
    return await savePatch(patch, {
      onError: () => {
        Object.assign(S.config, prev)
        if (opts.rerender !== false) renderPanelOnly({ keepScroll: true })
        syncSlots()
      },
    })
  }

  function defaultFieldValue(key) {
    const c = S.config
    if (key === 'asrBaseUrl' || key === 'ttsBaseUrl') return DEFAULTS.openaiBase
    if (key === 'asrCloudModel') return defaultAsrModel(c.asrProvider)
    if (key === 'ttsCloudModel') return defaultTtsModel(c.ttsProvider)
    if (key === 'ttsCloudVoice') return DEFAULTS.ttsOpenaiVoice
    return ''
  }

  function scheduleSave(key, patch, delay = 320) {
    clearTimeout(S.timers[key])
    S.timers[key] = setTimeout(() => {
      S.timers[key] = null
      savePatch(patch)
    }, delay)
  }

  async function switchProvider(kind, value) {
    const c = S.config
    if (kind === 'asr') {
      if (c.asrProvider === value) return
      const patch = { asrProvider: value, asrCloudModel: defaultAsrModel(value) }
      if (value === 'openai' && !(c.asrBaseUrl || '').trim()) patch.asrBaseUrl = DEFAULTS.openaiBase
      await changeConfig(patch)
    } else {
      if (c.ttsProvider === value) return
      const patch = { ttsProvider: value, ttsCloudModel: defaultTtsModel(value) }
      if (value === 'deepseek') patch.ttsCloudVoice = 'stella'
      if (value === 'openai') {
        if (!(c.ttsBaseUrl || '').trim()) patch.ttsBaseUrl = DEFAULTS.openaiBase
        if (!(c.ttsCloudVoice || '').trim()) patch.ttsCloudVoice = DEFAULTS.ttsOpenaiVoice
      }
      await changeConfig(patch)
    }
  }

  async function persistForKind(kind) {
    const c = S.config
    const patch = {}
    if (kind === 'asr') {
      Object.assign(patch, {
        asrBackend: c.asrBackend,
        asrProvider: c.asrProvider,
        asrBaseUrl: (c.asrBaseUrl || '').trim() || DEFAULTS.openaiBase,
        asrCloudModel: (c.asrCloudModel || '').trim() || defaultAsrModel(c.asrProvider),
      })
      const k = (S.draft.apiKey || '').trim()
      if (k && c.asrProvider === 'bailian') patch.apiKey = k
      const k2 = (S.draft.asrApiKey || '').trim()
      if (k2 && c.asrProvider === 'openai') patch.asrApiKey = k2
    } else {
      const prov = c.ttsProvider
      Object.assign(patch, {
        ttsBackend: c.ttsBackend,
        ttsProvider: prov,
        ttsCloudVoice: prov === 'deepseek' ? (['stella', 'tide'].includes(c.ttsCloudVoice) ? c.ttsCloudVoice : 'stella') : ((c.ttsCloudVoice || '').trim() || DEFAULTS.ttsOpenaiVoice),
        edgeVoice: c.edgeVoice || DEFAULTS.edgeVoice,
        voice: c.voice,
      })
      if (prov !== 'deepseek') {
        patch.ttsBaseUrl = (c.ttsBaseUrl || '').trim() || DEFAULTS.openaiBase
        patch.ttsCloudModel = (c.ttsCloudModel || '').trim() || defaultTtsModel(prov)
      }
      const k = (S.draft.apiKey || '').trim()
      if (k && prov === 'bailian') patch.apiKey = k
      const k2 = (S.draft.ttsApiKey || '').trim()
      if (k2 && (prov === 'openai' || prov === 'deepseek')) patch.ttsApiKey = k2
    }
    const res = await invoke('saveSettings', patch)
    if (!res || res.ok === false) throw new Error((res && res.error) || '保存设置失败')
    if (res.config && typeof res.config === 'object') {
      for (const f of ['hasApiKey', 'hasAsrApiKey', 'hasTtsApiKey']) {
        if (typeof res.config[f] === 'boolean') S.config[f] = res.config[f]
      }
    }
    if (patch.apiKey) S.config.hasApiKey = true
    if (patch.asrApiKey) S.config.hasAsrApiKey = true
    if (patch.ttsApiKey) S.config.hasTtsApiKey = true
    syncSlots()
    return true
  }

  const DRAFT_KEYS = ['apiKey', 'asrApiKey', 'ttsApiKey']
  const CONFIG_TEXT_KEYS = ['asrBaseUrl', 'asrCloudModel', 'ttsBaseUrl', 'ttsCloudModel', 'ttsCloudVoice']

  function onVolumeInput(el) {
    const v = Math.max(0, Math.min(100, Math.round(Number(el.value) || 0)))
    S.config.volume = v
    const slot = $('[data-slot="volume-val"]')
    if (slot) slot.textContent = v + '%'
  }

  async function onVolumeChange(el) {
    const v = Math.max(0, Math.min(100, Math.round(Number(el.value) || 0)))
    S.config.volume = v
    const slot = $('[data-slot="volume-val"]')
    if (slot) slot.textContent = v + '%'
    if (S.firstRun) { syncSlots(); return }
    await savePatch({ volume: v }, { okText: '音量已保存' })
  }

  function onInput(el) {
    const key = el.dataset.input
    const value = el.value
    if (key === 'assistantName') {
      S.config.assistantName = String(value).slice(0, 16)
      updateGateUi()
      return
    }
    if (DRAFT_KEYS.includes(key)) {
      S.draft[key] = value
      if (S.firstRun) {
        syncSlots()
        updateGateUi()
      } else {
        clearTimeout(S.timers[key])
        const trimmed = value.trim()
        if (trimmed) {
          S.timers[key] = setTimeout(() => {
            S.timers[key] = null
            savePatch({ [key]: trimmed }, { okText: '密钥已保存' })
          }, 650)
        }
      }
      return
    }
    S.config[key] = value
    if (!S.firstRun && CONFIG_TEXT_KEYS.includes(key)) {
      clearTimeout(S.timers[key])
      if (value.trim()) {
        S.timers[key] = setTimeout(() => {
          S.timers[key] = null
          savePatch({ [key]: value.trim() })
        }, 320)
      }
    }
  }

  async function onChange(el) {
    if (el.dataset.input === 'assistantName') {
      const value = String(el.value || '').trim().slice(0, 16)
      S.config.assistantName = value
      if (S.firstRun) { syncSlots(); updateGateUi(); return }
      if (!value) { toast('warn', '名字不能为空'); el.value = S.config.assistantName || ''; return }
      await savePatch({ assistantName: value }, { okText: '名字已保存（记得重新训练唤醒词）' })
      return
    }
    if (el.dataset.select === 'edgeVoice') {
      const value = el.value
      if (S.config.edgeVoice === value) return
      const prev = S.config.edgeVoice
      S.config.edgeVoice = value
      if (S.firstRun) {
        syncSlots()
        return
      }
      await savePatch({ edgeVoice: value }, { onError: () => { S.config.edgeVoice = prev; renderPanelOnly({ keepScroll: true }); syncSlots() } })
      return
    }
    if (el.dataset.select === 'ttsCloudVoice') {
      const value = ['stella', 'tide'].includes(el.value) ? el.value : 'stella'
      if (S.config.ttsCloudVoice === value) return
      const prev = S.config.ttsCloudVoice
      S.config.ttsCloudVoice = value
      if (S.firstRun) { syncSlots(); updateGateUi(); return }
      await savePatch({ ttsCloudVoice: value }, { onError: () => { S.config.ttsCloudVoice = prev; renderPanelOnly({ keepScroll: true }); syncSlots() } })
      return
    }
    if (el.dataset.select === 'voice') {
      const value = el.value
      if (S.config.voice === value) return
      const prev = S.config.voice
      S.config.voice = value
      if (S.firstRun) {
        syncSlots()
        return
      }
      await savePatch({ voice: value }, { onError: () => { S.config.voice = prev; renderPanelOnly({ keepScroll: true }); syncSlots() } })
      return
    }
    const key = el.dataset.input
    if (!key || S.firstRun) return
    if (DRAFT_KEYS.includes(key)) {
      clearTimeout(S.timers[key])
      const v = el.value.trim()
      if (!v) {
        syncSlots()
        return
      }
      const ok = await savePatch({ [key]: v }, { okText: '密钥已保存' })
      if (ok) {
        S.draft[key] = ''
        if (el.isConnected) el.value = ''
        syncSlots()
      }
      return
    }
    if (CONFIG_TEXT_KEYS.includes(key)) {
      clearTimeout(S.timers[key])
      let v = el.value.trim()
      if (!v) {
        v = defaultFieldValue(key)
        if (el.isConnected) el.value = v
      }
      S.config[key] = v
      await savePatch({ [key]: v })
      return
    }
  }

  function accelMainKey(e) {
    const code = e.code || ''
    const key = e.key || ''
    if (/^F([1-9]|1[0-2])$/.test(key)) return key
    if (/^Key[A-Z]$/.test(code)) return code.slice(3)
    if (/^Digit[0-9]$/.test(code)) return code.slice(5)
    if (/^Numpad[0-9]$/.test(code)) return key
    const map = {
      Space: 'Space',
      Enter: 'Enter',
      Tab: 'Tab',
      Backspace: 'Backspace',
      Delete: 'Delete',
      Insert: 'Insert',
      Home: 'Home',
      End: 'End',
      PageUp: 'PageUp',
      PageDown: 'PageDown',
      ArrowUp: 'Up',
      ArrowDown: 'Down',
      ArrowLeft: 'Left',
      ArrowRight: 'Right',
      Minus: '-',
      Equal: '=',
      BracketLeft: '[',
      BracketRight: ']',
      Backslash: '\\',
      Semicolon: ';',
      Quote: "'",
      Comma: ',',
      Period: '.',
      Slash: '/',
      Backquote: '`',
    }
    if (map[code]) return map[code]
    if (key.length === 1 && key !== ' ') return key.toUpperCase()
    return ''
  }

  function startHotkeyRecord() {
    S.hotkeyRec = { active: true, hint: '', saving: false, prev: S.config.hotkey || '' }
    renderPanelOnly({ keepScroll: true })
    const box = $('#hotkeyBox')
    if (box && box.focus) {
      try {
        box.focus()
      } catch {}
    }
  }

  function cancelHotkeyRecord() {
    S.hotkeyRec = { active: false, hint: '', saving: false, prev: '' }
    render()
  }

  async function finishHotkeyRecord(value) {
    const prev = S.hotkeyRec.prev
    S.hotkeyRec = { active: false, hint: '', saving: true, prev }
    S.config.hotkey = value
    render()
    await savePatch({ hotkey: value }, {
      okText: '热键已保存',
      onError: () => {
        S.config.hotkey = prev
      },
    })
    S.hotkeyRec.saving = false
    render()
  }

  function onHotkeyKeydown(e) {
    if (!S.hotkeyRec.active) return
    e.preventDefault()
    e.stopPropagation()
    if (e.repeat) return
    if (e.key === 'Escape') {
      cancelHotkeyRecord()
      return
    }
    const isModOnly = ['Control', 'Alt', 'Shift', 'Meta', 'OS'].includes(e.key) || /^(Control|Alt|Shift|Meta)(Left|Right)$/.test(e.code || '')
    if (isModOnly) {
      const hint = $('#hotkeyRecHint')
      if (hint) hint.textContent = '再按一个主键（如 K、Space）；Esc 取消'
      S.hotkeyRec.hint = '再按一个主键（如 K、Space）；Esc 取消'
      return
    }
    const main = accelMainKey(e)
    const parts = []
    if (e.ctrlKey) parts.push('Control')
    if (e.altKey) parts.push('Alt')
    if (e.shiftKey) parts.push('Shift')
    if (e.metaKey) parts.push('Super')
    const isFn = /^F([1-9]|1[0-2])$/.test(main)
    if (!main || (parts.length === 0 && !isFn)) {
      const hint = $('#hotkeyRecHint')
      const msg = '至少带一个修饰键（Ctrl / Alt / Shift / Meta），或 F1–F12；Esc 取消'
      if (hint) hint.textContent = msg
      S.hotkeyRec.hint = msg
      return
    }
    const accel = [...parts, main].join('+')
    finishHotkeyRecord(accel)
  }

  let asrRunSeq = 0
  let asrAutoTimer = null
  let asrRecorder = null
  let asrStream = null
  let asrChunks = []

  function setAsrTest(next) {
    S.asrTest = Object.assign({ phase: 'idle', text: '', error: '' }, next)
    syncSlots()
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader()
      fr.onload = () => {
        const s = String(fr.result || '')
        const i = s.indexOf(',')
        resolve(i >= 0 ? s.slice(i + 1) : s)
      }
      fr.onerror = () => reject(new Error('读取录音失败'))
      fr.readAsDataURL(blob)
    })
  }

  async function finishAsrTest(base64, mime) {
    const seq = asrRunSeq
    setAsrTest({ phase: 'processing' })
    try {
      await persistForKind('asr')
      const res = await invoke('testAsr', { audioBase64: base64 || '', mime: mime || 'audio/webm' })
      if (seq !== asrRunSeq) return
      if (res && res.ok) {
        setAsrTest({ phase: 'done', text: res.text || '（识别结果为空）' })
      } else {
        setAsrTest({ phase: 'error', error: '识别失败：' + errMsg((res && res.error) || '没有返回结果') })
      }
    } catch (e) {
      if (seq !== asrRunSeq) return
      setAsrTest({ phase: 'error', error: '识别失败：' + errMsg(e) })
    }
  }

  function stopAsrRecording() {
    if (S.asrTest.phase !== 'recording') return
    clearTimeout(asrAutoTimer)
    asrAutoTimer = null
    if (S.preview || !asrRecorder) {
      asrRunSeq++
      setAsrTest({ phase: 'processing' })
      finishAsrTest('', 'audio/webm')
      return
    }
    try {
      asrRecorder.stop()
    } catch {}
    setAsrTest({ phase: 'processing' })
  }

  async function startAsrTest() {
    if (S.asrTest.phase === 'recording' || S.asrTest.phase === 'processing') return
    abortAsrTest()
    const seq = ++asrRunSeq
    if (S.preview) {
      setAsrTest({ phase: 'recording' })
      asrAutoTimer = setTimeout(() => {
        if (seq === asrRunSeq && S.asrTest.phase === 'recording') stopAsrRecording()
      }, 4000)
      return
    }
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
        throw new Error('这台机器的 Electron 不支持录音')
      }
      asrStream = await navigator.mediaDevices.getUserMedia({ audio: true })
      asrChunks = []
      asrRecorder = new MediaRecorder(asrStream)
      asrRecorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size) asrChunks.push(ev.data)
      }
      asrRecorder.onstop = async () => {
        if (seq !== asrRunSeq) return
        const mime = (asrRecorder && asrRecorder.mimeType) || 'audio/webm'
        const blob = new Blob(asrChunks, { type: mime })
        asrChunks = []
        try {
          if (asrStream) asrStream.getTracks().forEach((t) => t.stop())
        } catch {}
        asrStream = null
        asrRecorder = null
        let b64 = ''
        try {
          b64 = await blobToBase64(blob)
        } catch {}
        if (seq !== asrRunSeq) return
        finishAsrTest(b64, mime)
      }
      asrRecorder.start()
      setAsrTest({ phase: 'recording' })
      asrAutoTimer = setTimeout(() => {
        if (seq === asrRunSeq && S.asrTest.phase === 'recording') stopAsrRecording()
      }, 4000)
    } catch (e) {
      try {
        if (asrStream) asrStream.getTracks().forEach((t) => t.stop())
      } catch {}
      asrStream = null
      asrRecorder = null
      if (seq === asrRunSeq) setAsrTest({ phase: 'error', error: '无法使用麦克风：' + errMsg(e) })
    }
  }

  function toggleAsrTest() {
    if (S.asrTest.phase === 'recording') stopAsrRecording()
    else if (S.asrTest.phase === 'idle' || S.asrTest.phase === 'done' || S.asrTest.phase === 'error') startAsrTest()
  }

  function setActionBusy(action, busy) {
    $$(`[data-action="${action}"]`).forEach((btn) => {
      if (busy) {
        btn.disabled = true
        btn.setAttribute('aria-busy', 'true')
      } else {
        btn.disabled = false
        btn.removeAttribute('aria-busy')
      }
    })
  }

  async function useResult(name, action, pendingText, fn) {
    if (S.busy[name]) return
    S.busy[name] = true
    setActionBusy(action, true)
    const vk = currentViewKey()
    setResult(name, 'pending', pendingText)
    try {
      const out = await fn()
      if (vk !== currentViewKey()) return
      if (!out || out.state === 'clear') delete S.results[name]
      else S.results[name] = { state: out.state || '', text: out.text || '' }
      applyResultEls(name)
    } catch (err) {
      if (vk === currentViewKey()) setResult(name, 'err', '出错了：' + errMsg(err))
    } finally {
      S.busy[name] = false
      setActionBusy(action, false)
    }
  }

  async function runVoiceTest() {
    return useResult('voice', 'test-voice', '正在试听…', async () => {
      try {
        await persistForKind('tts')
      } catch (e) {
        return { state: 'err', text: '试听前保存 TTS 设置失败：' + errMsg(e) }
      }
      const res = await invoke('testVoice')
      if (res && res.ok) return { state: 'ok', text: '已播放。没听到的话，检查一下系统音量。' }
      return { state: 'err', text: '试听失败：' + errMsg((res && res.error) || '合成没有返回') }
    })
  }

  async function runDshTest() {
    return useResult('dsh', 'test-dsh', '正在检测…', async () => {
      const res = await invoke('testDsh')
      if (res && res.ok) {
        S.status.dsh = { ok: true, base: res.base || '', sessionId: res.sessionId || '' }
        syncSlots()
        const bits = []
        if (res.base) bits.push(stripProto(res.base))
        if (res.sessionId) bits.push(shortId(res.sessionId))
        await loadDshSessions(true)
        return { state: 'ok', text: '已连接' + (bits.length ? ' · ' + bits.join(' · ') : '') }
      }
      S.status.dsh = { ok: false }
      syncSlots()
      return { state: 'err', text: '连接失败：' + errMsg((res && res.error) || 'DSH 没有回应') }
    })
  }

  async function runEnroll() {
    return useResult('enroll', 'start-enroll', '正在准备…', async () => {
      const res = await invoke('startEnroll')
      if (res && res.ok) {
        await refreshStatus()
        if (!S.preview) pollWakeStatus()
        syncSlots()
        return { state: 'ok', text: '已开始：按小界面上的 5 条提示读一遍，小界面会提示每一步和结果。' }
      }
      return { state: 'err', text: '无法开始：' + errMsg((res && res.error) || '训练没能启动') }
    })
  }

  async function runClearWake() {
    return useResult('enroll', 'clear-wake', '正在清除…', async () => {
      const res = await invoke('clearWakeProfile')
      if (res && res.ok) {
        if (!S.preview) await refreshStatus()
        syncSlots()
        return { state: 'ok', text: '已清除唤醒词训练；请重新训练唤醒词。' }
      }
      return { state: 'err', text: '清除失败：' + errMsg((res && res.error) || '没有删除成功') }
    })
  }

  async function refreshStatus() {
    try {
      const raw = await invoke('getSettings')
      if (raw && raw.error && !raw.config) return false
      const n = normalize(raw)
      S.status = n.status
      if (n.app && n.app.version) S.app = n.app
      if (raw && raw.config && typeof raw.config === 'object') {
        for (const f of ['hasApiKey', 'hasAsrApiKey', 'hasTtsApiKey']) {
          if (typeof raw.config[f] === 'boolean') S.config[f] = raw.config[f]
        }
      }
      syncSlots()
      return true
    } catch {
      return false
    }
  }

  function pollWakeStatus(tries = 8) {
    if (S.preview) return
    clearTimeout(S.wakePollTimer)
    const tick = async (left) => {
      const ok = await refreshStatus()
      if (ok && S.status.wake && S.status.wake.ready && Number(S.status.wake.trained || 0) > 0) return
      if (left > 1) S.wakePollTimer = setTimeout(() => tick(left - 1), 2500)
    }
    S.wakePollTimer = setTimeout(() => tick(tries), 2200)
  }

  function pollLocalStatus(tries = 6) {
    if (S.preview) return
    clearTimeout(S.localPollTimer)
    const tick = async (left) => {
      const ok = await refreshStatus()
      if (ok) {
        const asrOk = S.config.asrBackend !== 'local' || !!(S.status.asr && S.status.asr.localReady)
        const ttsOk = S.config.ttsBackend !== 'local' || !!(S.status.tts && S.status.tts.localReady)
        if (asrOk && ttsOk) return
      }
      if (left > 1) S.localPollTimer = setTimeout(() => tick(left - 1), 2600)
    }
    S.localPollTimer = setTimeout(() => tick(tries), 2400)
  }

  async function pickSession(sid) {
    if (!sid || S.config.dshMainSessionId === sid) return
    const prev = S.config.dshMainSessionId
    S.config.dshMainSessionId = sid
    renderPanelOnly({ keepScroll: true })
    if (S.firstRun) {
      syncSlots()
      updateGateUi()
      return
    }
    const ok = await savePatch({ dshMainSessionId: sid }, {
      onError: () => {
        S.config.dshMainSessionId = prev
        render()
      },
    })
    if (ok) {
      S.status.dsh = Object.assign({}, S.status.dsh, { sessionId: sid })
      syncSlots()
    }
  }

  function buildFullPatch() {
    const c = S.config
    const hotkey = (c.hotkey || '').trim() || 'Alt+X'
    const patch = {
      hotkey,
      asrBackend: c.asrBackend,
      asrProvider: c.asrProvider,
      asrBaseUrl: (c.asrBaseUrl || '').trim() || DEFAULTS.openaiBase,
      asrCloudModel: (c.asrCloudModel || '').trim() || defaultAsrModel(c.asrProvider),
      ttsBackend: c.ttsBackend,
      ttsProvider: c.ttsProvider,
      ttsBaseUrl: (c.ttsBaseUrl || '').trim() || DEFAULTS.openaiBase,
      ttsCloudModel: (c.ttsCloudModel || '').trim() || defaultTtsModel(c.ttsProvider),
      ttsCloudVoice: (c.ttsCloudVoice || '').trim() || DEFAULTS.ttsOpenaiVoice,
      edgeVoice: c.edgeVoice || DEFAULTS.edgeVoice,
      voice: c.voice,
      assistantName: (c.assistantName || '').trim(),
      wakeEnabled: !!c.wakeEnabled,
      dhvDock: c.dhvDock,
      dshMainSessionId: (c.dshMainSessionId || '').trim(),
    }
    const k1 = (S.draft.apiKey || '').trim()
    if (k1) patch.apiKey = k1
    const k2 = (S.draft.asrApiKey || '').trim()
    if (k2) patch.asrApiKey = k2
    const k3 = (S.draft.ttsApiKey || '').trim()
    if (k3) patch.ttsApiKey = k3
    return patch
  }

  async function doFinish() {
    if (S.busy.finish || S.finishState === 'ok') return
    for (const id of ['asr', 'tts', 'dsh', 'name', 'wake']) {
      const g = stepGate(id)
      if (g) {
        const idx = STEP_IDS.indexOf(id)
        toast('warn', g)
        if (idx >= 0) goStep(idx)
        return
      }
    }
    S.busy.finish = true
    delete S.results.finish
    render()
    const patch = buildFullPatch()
    const hadKeys = { apiKey: !!patch.apiKey, asrApiKey: !!patch.asrApiKey, ttsApiKey: !!patch.ttsApiKey }
    S.config.hotkey = patch.hotkey
    try {
      const res = await invoke('finishOnboarding', patch)
      if (!res || res.ok === false) throw new Error((res && res.error) || '保存失败')
      S.busy.finish = false
      if (hadKeys.apiKey) S.config.hasApiKey = true
      if (hadKeys.asrApiKey) S.config.hasAsrApiKey = true
      if (hadKeys.ttsApiKey) S.config.hasTtsApiKey = true
      S.draft = { apiKey: '', asrApiKey: '', ttsApiKey: '' }
      if (S.preview) {
        S.finishState = 'ok'
        S.status.hotkey = S.status.hotkey || patch.hotkey
        S.status.dock = S.config.dhvDock
        render()
      } else {
        S.finishState = 'idle'
        S.firstRun = false
        S.step = 0
        S.panel = 'asr'
        S.results = {}
        S.busy = {}
        await refreshStatus()
        render()
      }
      toast('ok', '已保存')
    } catch (err) {
      S.busy.finish = false
      S.finishState = 'idle'
      render()
      setResult('finish', 'err', '保存失败：' + errMsg(err))
    }
  }

  async function doReset() {
    if (S.busy.reset) return
    S.busy.reset = true
    S.confirmReset = false
    setResult('reset', 'pending', '正在重置…')
    syncSlots()
    try {
      const res = await invoke('resetOnboarding')
      if (res && res.ok === false) throw new Error('主进程没有允许重置')
      S.busy.reset = false
      S.firstRun = true
      S.step = 0
      S.finishState = 'idle'
      S.results = {}
      S.confirmReset = false
      S.sessions = emptySessions()
      S.hotkeyRec = { active: false, hint: '', saving: false, prev: '' }
      abortAsrTest()
      render()
      toast('ok', '可以从头再设置一遍了')
    } catch (err) {
      S.busy.reset = false
      setResult('reset', 'err', '没能重新运行引导：' + errMsg(err))
      toast('err', '没能重新运行引导：' + errMsg(err), { sticky: true })
    }
  }

  async function handleAction(action, el) {
    switch (action) {
      case 'next-step': {
        const id = STEP_IDS[S.step] || ''
        const g = stepGate(id)
        if (g) { toast('warn', g); updateGateUi(); return }
        if (id === 'name') {
          const nm = (S.config.assistantName || '').trim()
          if (!nm) { toast('warn', '先给你的助手取个名字'); updateGateUi(); return }
          try {
            const r = await invoke('saveSettings', { assistantName: nm })
            if (r && r.ok === false) throw new Error(r.error || '保存名字失败')
          } catch (e) { toast('err', '保存名字失败：' + errMsg(e), { sticky: true }); return }
        }
        goStep(S.step + 1)
        return
      }
      case 'prev-step':
        goStep(S.step - 1)
        return
      case 'finish':
        await doFinish()
        return
      case 'to-settings':
        S.firstRun = false
        S.step = 0
        S.finishState = 'idle'
        S.panel = 'asr'
        S.results = {}
        S.busy = {}
        S.sessions = emptySessions()
        render()
        return
      case 'nav': {
        const id = el.dataset.value
        if (id) goPanel(id)
        return
      }
      case 'set-option': {
        const key = el.dataset.key
        const value = el.dataset.value
        if (!key || !value || S.config[key] === value) return
        const r = await changeConfig({ [key]: value })
        if (r !== false && !S.preview && (key === 'asrBackend' || key === 'ttsBackend')) {
          if (value === 'local') {
            await refreshStatus()
            pollLocalStatus()
          }
        }
        return
      }
      case 'set-asr-provider':
        await switchProvider('asr', el.dataset.value)
        return
      case 'set-tts-provider':
        await switchProvider('tts', el.dataset.value)
        return
      case 'set-dock': {
        const value = el.dataset.value
        if (value) await changeConfig({ dhvDock: value })
        return
      }
      case 'set-ui-size': {
        const value = el.dataset.value
        if (value && UI_SIZE_IDS.includes(value)) await changeConfig({ uiSize: value })
        return
      }
      case 'toggle-wake':
        await changeConfig({ wakeEnabled: !S.config.wakeEnabled })
        return
      case 'toggle-wake-lead':
        await changeConfig({ wakeRequireLead: !S.config.wakeRequireLead })
        return
      case 'toggle-wake-fullscreen':
        await changeConfig({ wakePauseOnFullscreen: !S.config.wakePauseOnFullscreen })
        return
      case 'toggle-key': {
        const k = el.dataset.key
        if (k) {
          S.keyVisible[k] = !S.keyVisible[k]
          renderPanelOnly({ keepScroll: true })
        }
        return
      }
      case 'pick-session':
        await pickSession(el.dataset.value)
        return
      case 'refresh-sessions':
      case 'retry-sessions':
        await loadDshSessions(true)
        return
      case 'hotkey-record':
        startHotkeyRecord()
        return
      case 'hotkey-cancel':
        cancelHotkeyRecord()
        return
      case 'asr-test':
        toggleAsrTest()
        return
      case 'test-voice':
        await runVoiceTest()
        return
      case 'test-dsh':
        await runDshTest()
        return
      case 'start-enroll':
        await runEnroll()
        return
      case 'clear-wake':
        await runClearWake()
        return
      case 'open-data':
      case 'open-logs': {
        const what = action === 'open-data' ? '数据目录' : '日志'
        if (S.preview) {
          toast('info', `预览模式：这里会打开${what}`)
          return
        }
        try {
          const res = await invoke(action === 'open-data' ? 'openData' : 'openLogs')
          if (res === false) toast('err', `没能打开${what}，可以在「关于」里核对一下路径`, { sticky: true })
        } catch (err) {
          toast('err', `打开${what}失败：` + errMsg(err), { sticky: true })
        }
        return
      }
      case 'reset-ask':
        S.confirmReset = true
        syncSlots()
        return
      case 'reset-cancel':
        S.confirmReset = false
        syncSlots()
        return
      case 'reset-confirm':
        await doReset()
        return
      case 'copy-local-asr': {
        const prompt = '帮我按 DHV README 的「本地 ASR」把本地 ASR 配好并接到 DHV：模型 qwen3-asr-1.7b-hf（放 local-lab/asr/models/），Python 环境 local-lab/asr/.venv，服务 tools/local-asr-server.py（127.0.0.1:7789），config.json 的 asrBackend 改成 local。'
        try {
          const r = await S.api.copyText(prompt)
          if (r && r.ok === false) throw new Error(r.error || '复制失败')
          toast('ok', '已复制；去 DSH 里粘贴发给 DeepSeek 就行')
        } catch (err) {
          toast('err', '复制失败：' + errMsg(err), { sticky: true })
        }
        return
      }
      case 'check-update':
        await runUpdateCheck()
        return
      case 'open-release':
        if (S.update && S.update.url) {
          try {
            const r = await S.api.openExternal(S.update.url)
            if (!r || !r.ok) toast('err', (r && r.error) || '打开发布页失败', { sticky: true })
          } catch (err) {
            toast('err', '打开发布页失败：' + errMsg(err), { sticky: true })
          }
        }
        return
      case 'pick-voice-sample': {
        const inp = document.getElementById('voiceSampleFile')
        if (inp) inp.click()
        else toast('err', '找不到样本选择框，刷新一下设置页', { sticky: true })
        return
      }
      case 'quit':
        if (S.preview) {
          toast('info', '预览模式：这里会退出 DHV')
          return
        }
        try {
          S.api.quit()
        } catch (err) {
          toast('err', '退出失败：' + errMsg(err), { sticky: true })
        }
        return
      case 'retry-boot':
        await boot()
        return
      default:
        return
    }
  }

  function bindStatic() {
    const stage = $('#stage')
    if (!stage) return
    document.addEventListener('change', async (e) => {
      const inp = e.target
      if (!inp || inp.id !== 'voiceSampleFile') return
      const file = inp.files && inp.files[0]
      if (!file) return
      if (S.preview) { toast('info', '预览模式：这里会把样本存到本地'); return }
      try {
        if (file.size > 20 * 1024 * 1024) { toast('err', '样本超过 20MB，换一段短一点的', { sticky: true }); return }
        const b64 = await new Promise((resolve, reject) => {
          const fr = new FileReader()
          fr.onload = () => resolve(String(fr.result || ''))
          fr.onerror = () => reject(fr.error || new Error('读取失败'))
          fr.readAsDataURL(file)
        })
        const res = await S.api.saveVoiceSample({ name: file.name, dataBase64: b64 })
        if (!res || !res.ok) throw new Error((res && res.error) || '保存失败')
        S.voiceSample = { path: res.path || '', error: '' }
        const slot = document.querySelector('[data-slot="voice-sample"]')
        if (slot) slot.textContent = '已保存：' + S.voiceSample.path
        toast('ok', '样本已保存：' + S.voiceSample.path + '——把这个路径发给 DSH 里的 DeepSeek，让它帮你克隆。', { sticky: true })
      } catch (err) {
        toast('err', '保存样本失败：' + errMsg(err), { sticky: true })
      }
    })

    stage.addEventListener('click', (e) => {
      const el = e.target && e.target.closest ? e.target.closest('[data-action]') : null
      if (!el || !stage.contains(el)) return
      handleAction(el.dataset.action, el).catch((err) => {
        toast('err', '操作失败：' + errMsg(err), { sticky: true })
      })
    })

    stage.addEventListener('input', (e) => {
      if (e.target && e.target.id === 'volumeRange') { onVolumeInput(e.target); return }
      const el = e.target && e.target.closest ? e.target.closest('[data-input]') : null
      if (el) onInput(el)
    })

    stage.addEventListener('change', (e) => {
      if (e.target && e.target.id === 'volumeRange') { onVolumeChange(e.target).catch((err) => toast('err', '保存失败：' + errMsg(err), { sticky: true })); return }
      const el = e.target && e.target.closest ? e.target.closest('[data-input],[data-select]') : null
      if (el) onChange(el).catch((err) => toast('err', '保存失败：' + errMsg(err), { sticky: true }))
    })

    window.addEventListener('focus', () => {
      if (S.preview) return
      refreshStatus().then(() => { try { syncSlots() } catch {}; try { updateGateUi() } catch {} }).catch(() => {})
    })
    window.addEventListener('keydown', onHotkeyKeydown, true)

    const winMin = $('#winMin')
    const winMax = $('#winMax')
    const winClose = $('#winClose')
    if (winMin) {
      winMin.addEventListener('click', () => {
        if (S.preview) return
        try {
          S.api.winMin()
        } catch (err) {
          toast('err', '最小化失败：' + errMsg(err), { sticky: true })
        }
      })
    }
    if (winMax) {
      winMax.addEventListener('click', () => {
        if (S.preview) return
        try {
          S.api.winMax()
        } catch (err) {
          toast('err', '缩放失败：' + errMsg(err), { sticky: true })
        }
      })
    }
    if (winClose) {
      winClose.addEventListener('click', () => {
        if (S.preview) {
          toast('info', '预览模式：这里会关闭并退出 DHV')
          return
        }
        try {
          S.api.winClose()
        } catch (err) {
          toast('err', '关闭失败：' + errMsg(err), { sticky: true })
        }
      })
    }
  }

  const SLOTS = {
    'sidebar-conn': sidebarConnHtml,
    'dsh-status': dshStatusHtml,
    'hotkey-status': hotkeyStatusHtml,
    'hotkey-box': hotkeyBoxHtml,
    'asr-test': asrTestHtml,
    'apikey-badge': () => keyBadgeHtml('hasApiKey', 'apiKey'),
    'asr-key-badge': () => keyBadgeHtml('hasAsrApiKey', 'asrApiKey'),
    'tts-key-badge': () => keyBadgeHtml('hasTtsApiKey', 'ttsApiKey'),
    'wake-ready': wakeReadyHtml,
    'dock-current': dockCurrentHtml,
    'dock-preview': dockPreviewInnerHtml,
    summary: summaryHtml,
    'finish-note': doneNoteHtml,
    'reset-confirm': confirmResetBannerHtml,
  }

  function syncSlots() {
    $$('[data-slot]').forEach((el) => {
      const fn = SLOTS[el.getAttribute('data-slot')]
      if (fn) el.innerHTML = fn()
    })
    updateGateUi()
  }

  function parseStep(v) {
    if (v == null || v === '') return 0
    const map = {
      hello: 0,
      welcome: 1,
      asr: 2,
      listen: 2,
      tts: 3,
      speak: 3,
      dsh: 4,
      brain: 4,
      name: 5,
      assistant: 5,
      wake: 6,
      hotkey: 6,
      display: 6,
      appearance: 6,
      dock: 6,
      done: 7,
      finish: 7,
      complete: 7,
    }
    if (Object.prototype.hasOwnProperty.call(map, v)) return map[v]
    const n = parseInt(v, 10)
    if (!Number.isNaN(n)) return Math.min(LAST_STEP, Math.max(0, n - 1))
    return 0
  }

  function parsePanel(v) {
    if (v == null || v === '') return 'asr'
    const map = {
      asr: 'asr',
      listen: 'asr',
      tts: 'tts',
      speak: 'tts',
      dsh: 'dsh',
      brain: 'dsh',
      keys: 'dsh',
      wake: 'wake',
      hotkey: 'wake',
      display: 'display',
      appearance: 'display',
      dock: 'display',
      about: 'about',
    }
    return map[v] || 'asr'
  }

  function applyPreviewQuery(q) {
    if (!S.preview) return
    const asr = q.get('asrBackend')
    if (['local', 'cloud'].includes(asr)) {
      S.config.asrBackend = asr
      S.status.asr = Object.assign({}, S.status.asr, { backend: asr })
    }
    const asrP = q.get('asrProvider')
    if (['bailian', 'openai'].includes(asrP)) {
      S.config.asrProvider = asrP
      S.config.asrCloudModel = defaultAsrModel(asrP)
    }
    const tts = q.get('ttsBackend')
    if (['local', 'cloud'].includes(tts)) {
      S.config.ttsBackend = tts
      S.status.tts = Object.assign({}, S.status.tts, { backend: tts })
    }
    const ttsP = q.get('ttsProvider')
    if (['bailian', 'openai'].includes(ttsP)) {
      S.config.ttsProvider = ttsP
      S.config.ttsCloudModel = defaultTtsModel(ttsP)
      if (ttsP === 'openai') S.config.ttsCloudVoice = DEFAULTS.ttsOpenaiVoice
    }
    if (q.get('rec') === '1') {
      S.hotkeyRec = { active: true, hint: '', saving: false, prev: S.config.hotkey }
    }
  }

  async function boot() {
    const stage = $('#stage')
    if (stage && S.api) {
      stage.innerHTML = `<div class="boot-splash">${orb('orb-md')}<span class="boot-text">正在打开设置…</span></div>`
    }
    try {
      const raw = await invoke('getSettings')
      if (raw && raw.error && !raw.config) throw new Error(raw.error)
      const n = normalize(raw)
      S.app = n.app
      S.config = n.config
      S.status = n.status
      S.firstRun = n.firstRun
      S.panel = 'asr'
      S.step = 0
      S.sessions = emptySessions()
      S.hotkeyRec = { active: false, hint: '', saving: false, prev: '' }
      S.asrTest = { phase: 'idle', text: '', error: '' }
      S.draft = { apiKey: '', asrApiKey: '', ttsApiKey: '' }
      const q = new URLSearchParams(location.search)
      if (S.preview) {
        const mode = q.get('mode')
        if (mode === 'onboarding') S.firstRun = true
        else if (mode === 'settings') S.firstRun = false
        if (S.firstRun) {
          S.step = parseStep(q.get('step'))
        } else {
          S.step = 0
          S.panel = parsePanel(q.get('panel'))
        }
        applyPreviewQuery(q)
      }
      render()
      if (S.firstRun && S.step === 6 && S.sessions.status === 'idle') {
        loadDshSessions(true).then(() => {
          if (S.firstRun && S.step === 6) render()
        })
      }
      if (!window.dhv && q.get('preview') !== '1') {
        toast('info', '没有连上主进程，当前是预览数据')
      }
    } catch (err) {
      renderBootError(err)
    }
  }

  function init() {
    const q = new URLSearchParams(location.search)
    if (q.get('still') === '1') document.documentElement.classList.add('no-motion')
    S.preview = q.get('preview') === '1' || !window.dhv
    S.api = S.preview ? createMock() : createRealApi()
    bindStatic()
    boot()
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init)
  else init()
})()
