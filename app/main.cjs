const { app, BrowserWindow, Tray, Menu, globalShortcut, ipcMain, nativeImage, screen, session, shell, dialog, clipboard } = require('electron')
const path = require('node:path')
const http = require('node:http')
const fs = require('node:fs')
const os = require('node:os')
const { execFile, execFileSync, spawn } = require('node:child_process')
const { pathToFileURL } = require('node:url')

const APP_DIR = __dirname
const ROOT = path.resolve(APP_DIR, '..')
const DATA = path.join(ROOT, 'data')
const LOG_DIR = path.join(DATA, 'logs')
const TMP_DIR = path.join(DATA, 'tmp')
const CONFIG_FILE = path.join(ROOT, 'config.json')
const APP_NAME = 'DHV'
const APP_VERSION = '0.9.7'

const DOCK_SIZES = {

  bottom: { compact: [260, 88], expanded: [380, 120] },
  top: { compact: [260, 88], expanded: [380, 120] },

  'top-left': { compact: [380, 340], expanded: [380, 340] },
  'top-right': { compact: [380, 340], expanded: [380, 340] },
  'bottom-left': { compact: [380, 340], expanded: [380, 340] },
  'bottom-right': { compact: [380, 340], expanded: [380, 340] },
}
const DOCK_IDS = Object.keys(DOCK_SIZES)
const UI_SCALE = { small: 0.88, medium: 1, large: 1.15, xlarge: 1.3 }
const UI_SIZE_IDS = Object.keys(UI_SCALE)
let uiSize = 'medium'
let uiRects = []
let mouseInsideUi = false
let mouseThroughTimer = null
const EDGE_DOCKS = ['bottom', 'top']
const selftestAudio = process.env.DHV_SELFTEST_AUDIO || ''
const selftestMic = process.env.DHV_SELFTEST_MIC === '1'
const selftestVad = process.env.DHV_SELFTEST_VAD || ''
const selftestWake = process.env.DHV_SELFTEST_WAKE || ''
const selftestEnroll = process.env.DHV_ENROLL_SELFTEST || ''
const shotAfter = String(process.env.DHV_SHOT_AFTER || '')
  .split(',')
  .map(Number)
  .filter((n) => n > 0)
const shotMainAfter = String(process.env.DHV_SHOT_MAIN_AFTER || '')
  .split(',')
  .map(Number)
  .filter((n) => n > 0)
const selftestPreview = process.env.DHV_SELFTEST_PREVIEW === '1'
const uiDemo = process.env.DHV_UI_DEMO === '1'
const quitAfter = Number(process.env.DHV_QUIT_AFTER || 0)

for (const d of [DATA, LOG_DIR, TMP_DIR, path.join(DATA, 'audio'), path.join(DATA, 'shots')]) fs.mkdirSync(d, { recursive: true })
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion')
app.setName('DHV')
try {
  app.setAppUserModelId('com.dhv.desktop')
} catch {}

function applyAppDetails(w) {
  try {
    if (process.platform !== 'win32' || !w || w.isDestroyed()) return
    const relaunch = `"${process.execPath}" "${APP_DIR}"`
    w.setAppDetails({
      appId: 'com.dhv.desktop',
      appIconPath: path.join(APP_DIR, 'assets', 'dhv.ico'),
      appIconIndex: 0,
      relaunchCommand: relaunch,
      relaunchDisplayName: 'DHV',
    })
  } catch (e) { log('setAppDetails 失败：' + String(e?.message || e)) }
}

let win = null
let mainWin = null
let tray = null
let dock = 'top-right'
let movingByCode = 0
let snapTimer = null
let forceSetup = false
let mainShown = false
let actualHotkey = ''
let actualStopHotkey = ''
let actualAliasHotkey = ''
let actualRelistenHotkey = ''
let actualSendNowHotkey = ''
let actualManualHotkey = ''
let actualSilentHotkey = ''
let cfg = null
let pipelineMod = null
let memoryMod = null
let wakeMod = null
let wakeReady = false

const WAKE_RING_N = 16000 * 8
const wakeRing = new Float32Array(WAKE_RING_N)
let wakeRingPos = 0
let wakeRingFilled = 0
let wakeRingAt = 0
let quitting = false
let currentMode = 'idle'
let bannerH = 100
let boundsAnim = null
let pendingBoundsTarget = null
let bannerHTimer = null
let bannerHPending = null
let fgWatchProc = null
let wakeSuppressed = false
let wakeGuardReason = ''

let lastFgRecord = null
const logFile = path.join(LOG_DIR, 'dspa-electron.log')
function log(line) {
  const s = `[${new Date().toISOString()}] ${line}`
  try {
    fs.appendFileSync(logFile, s + '\n', 'utf8')
  } catch {}
  console.log(s)
}

function getWorkArea() {
  const d = screen.getPrimaryDisplay()
  return d.workArea || d.bounds
}

function dockBounds(dockId, mode) {
  const wa = getWorkArea()
  const M = { x: 16, top: 20, bottom: 54 }
  const us = UI_SCALE[uiSize] || 1
  if (EDGE_DOCKS.includes(dockId)) {

    const AW = Math.round(380 * us)
    const EH = Math.round(230 * us)
    const x = Math.round(wa.x + (wa.width - AW) / 2)
    const y = dockId === 'top' ? Math.round(wa.y + M.top) : Math.round(wa.y + wa.height - EH - M.bottom)
    return { x, y, width: AW, height: EH }
  }

  const sizes = DOCK_SIZES[dockId] || DOCK_SIZES['top-right']
  const base = mode === 'active' ? sizes.expanded : sizes.compact
  const w = Math.round(base[0] * us)
  const h = Math.round(base[1] * us)
  let x = Math.round(wa.x + (wa.width - w) / 2)
  let y = Math.round(wa.y + (wa.height - h) / 2)
  if (dockId === 'top-left') {
    x = Math.round(wa.x)
    y = Math.round(wa.y)
  } else if (dockId === 'top-right') {
    x = Math.round(wa.x + wa.width - w)
    y = Math.round(wa.y)
  } else if (dockId === 'bottom-left') {
    x = Math.round(wa.x)
    y = Math.round(wa.y + wa.height - h)
  } else if (dockId === 'bottom-right') {
    x = Math.round(wa.x + wa.width - w)
    y = Math.round(wa.y + wa.height - h)
  }
  return { x, y, width: w, height: h }
}

let dragging = false
let dragEndTimer = null
function assertOnTop(why = '', move = true) {
  if (dragging) return
  if (!win || win.isDestroyed()) return
  try {
    if (!win.isVisible() || win.isMinimized()) return
    const was = win.isAlwaysOnTop()
    win.setAlwaysOnTop(true, 'screen-saver')
    if (move) { try { win.moveTop() } catch {} }
    if (!was) log('置顶：已重新压到最上层（' + why + '）')
  } catch {}
}

function placeWindow(mode) {
  if (!win || win.isDestroyed()) return
  const b = dockBounds(dock, mode)
  movingByCode = Date.now()
  win.setBounds(b)
}

const sameRect = (a, b) => !!a && !!b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height

function animateBounds(to, ms = 460, done, easing = 'cubic') {
  if (!win || win.isDestroyed()) return
  if (boundsAnim) {
    clearInterval(boundsAnim)
    boundsAnim = null
  }
  const from = win.getBounds()
  const t0 = Date.now()
  movingByCode = Date.now() + ms + 450
  const back = (t) => {
    const c1 = 1.05
    const c3 = c1 + 1
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
  }
  const ease = (t) => (easing === 'back' ? back(t) : 1 - Math.pow(1 - t, 3))
  boundsAnim = setInterval(() => {
    if (!win || win.isDestroyed()) {
      clearInterval(boundsAnim)
      boundsAnim = null
      return
    }
    const k = Math.min(1, (Date.now() - t0) / ms)
    const e = ease(k)
    const b = {
      x: Math.round(from.x + (to.x - from.x) * e),
      y: Math.round(from.y + (to.y - from.y) * e),
      width: Math.round(from.width + (to.width - from.width) * e),
      height: Math.round(from.height + (to.height - from.height) * e),
    }
    try {
      win.setBounds(b)
    } catch {}
    if (k >= 1) {
      clearInterval(boundsAnim)
      boundsAnim = null
      if (typeof done === 'function') {
        try {
          done()
        } catch {}
      }

      if (pendingBoundsTarget && win && !win.isDestroyed()) {
        const pt = pendingBoundsTarget
        pendingBoundsTarget = null
        if (!sameRect(win.getBounds(), pt)) animateBounds(pt, 200)
      }
    }
  }, 16)
}

function setMode(mode) {
  if (mode !== 'active' && mode !== 'idle') return
  if (!win || win.isDestroyed()) return
  pendingBoundsTarget = null
  const edge = EDGE_DOCKS.includes(dock)

  if (mode === 'active') {
    try {
      if (!win.isVisible()) {
        const b = dockBounds(dock, 'active')
        movingByCode = Date.now()
        win.setBounds(b)
        win.showInactive()
        win.setAlwaysOnTop(true, 'screen-saver')
      }
    } catch {}
  }
  if (edge) {

    if (mode === 'active') {
      if (currentMode === 'active') return
      currentMode = 'active'
      const target = dockBounds(dock, 'active')
      try {
        if (!sameRect(win.getBounds(), target)) {
          movingByCode = Date.now()
          win.setBounds(target)
        }
      } catch {}
      try {
        if (!win.isVisible()) {
          win.showInactive()
          win.setAlwaysOnTop(true, 'screen-saver')
        }
      } catch {}
      log('mode → active（固定窗口，内容内部动画）bounds=' + JSON.stringify(target))
      return
    }
    if (currentMode === 'idle') return
    currentMode = 'idle'
    log('mode → idle（内容淡出后由 renderer 隐藏窗口）')
    return
  }

  try {
    if (mode === currentMode) {
      const b = dockBounds(dock, mode)
      if (sameRect(win.getBounds(), b)) return
    }
  } catch {}
  currentMode = mode
  placeWindow(mode)
  try {
    log('mode → ' + mode + ' bounds=' + JSON.stringify(win.getBounds()))
  } catch {}
}

function nearestDock(bounds) {
  const wa = getWorkArea()
  const dL = bounds.x - wa.x
  const dR = wa.x + wa.width - (bounds.x + bounds.width)
  const dT = bounds.y - wa.y
  const dB = wa.y + wa.height - (bounds.y + bounds.height)
  const T = 170
  const nearL = dL < T
  const nearR = dR < T
  const nearT = dT < T
  const nearB = dB < T
  if (nearL && nearT) return 'top-left'
  if (nearR && nearT) return 'top-right'
  if (nearL && nearB) return 'bottom-left'
  if (nearR && nearB) return 'bottom-right'

  return dT <= dB ? 'top' : 'bottom'
}

function applyDock(next, { persist = true, notify = true } = {}) {
  if (!DOCK_IDS.includes(next)) next = 'top-right'
  const changed = next !== dock
  dock = next
  if (win && !win.isDestroyed()) placeWindow(currentMode)
  if (notify && win && !win.isDestroyed()) {
    try {
      win.webContents.send('dhv:dock', dock)
    } catch {}
  }
  if (persist && changed) {
    try {
      writeConfigPatch({ dhvDock: dock })
      log('停靠位置已保存：' + dock)
    } catch (e) {
      log('保存停靠位置失败：' + String(e?.message || e))
    }
  }
}

function snapFromUserMove() {
  if (!win || win.isDestroyed()) return
  const b = win.getBounds()
  const target = nearestDock(b)
  const targetBounds = dockBounds(target, currentMode)
  const dockChanged = target !== dock
  const offAnchor = Math.abs(b.x - targetBounds.x) > 12 || Math.abs(b.y - targetBounds.y) > 12
  if (!dockChanged && !offAnchor) return
  applyDock(target, { persist: true, notify: true })
  log('拖动吸附 → ' + target + ' bounds=' + JSON.stringify(win.getBounds()))
}

function writeConfigPatch(patch) {
  let cur = {}
  try {
    cur = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'))
  } catch {}
  const next = { ...cur, ...patch }
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(next, null, 2) + '\n', 'utf8')

  try {
    if (cfg) Object.assign(cfg, patch)
  } catch {}
  if (rebuildTray) rebuildTray()
}

function readConfigFile() {
  try {
    return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'))
  } catch {
    return {}
  }
}

function isFirstRun() {
  if (process.env.DHV_SKIP_ONBOARD === '1' || process.env.DHV_SETTINGS_SHOT === '1') return false
  return forceSetup || readConfigFile().dhvOnboarded !== true
}

function startMouseThrough() {
  if (mouseThroughTimer) return
  mouseThroughTimer = setInterval(() => {
    if (!win || win.isDestroyed()) return
    let inside = false
    if (win.isVisible() && !win.isMinimized()) {
      try {
        const p = screen.getCursorScreenPoint()
        const b = win.getBounds()
        const lx = p.x - b.x
        const ly = p.y - b.y
        for (const r of uiRects) {
          if (lx >= r.x - 2 && lx <= r.x + r.w + 2 && ly >= r.y - 2 && ly <= r.y + r.h + 2) {
            inside = true
            break
          }
        }
      } catch {}
    }
    if (inside !== mouseInsideUi) {
      mouseInsideUi = inside
      try {
        win.setIgnoreMouseEvents(!inside, { forward: true })
        log('鼠标穿透：' + (inside ? 'UI 可点' : '穿透'))
      } catch {}
    }
  }, 40)
}

ipcMain.on('dspa:ui-rects', (_e, rects) => {
  try {
    if (Array.isArray(rects)) {
      uiRects = rects
        .filter((r) => r && Number.isFinite(Number(r.x)) && Number.isFinite(Number(r.y)) && Number(r.w) > 0 && Number(r.h) > 0)
        .slice(0, 12)
        .map((r) => ({ x: Math.round(Number(r.x)), y: Math.round(Number(r.y)), w: Math.round(Number(r.w)), h: Math.round(Number(r.h)) }))
    }
  } catch {}
})

function createWindow() {
  win = new BrowserWindow({
    width: 460,
    height: 104,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,

    resizable: true,
    movable: true,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    show: false,
    title: 'DHV',
    icon: path.join(APP_DIR, 'assets', 'dhv.ico'),
    webPreferences: {
      preload: path.join(APP_DIR, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
    },
  })
  win.setAlwaysOnTop(true, 'screen-saver')
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  try { win.setIgnoreMouseEvents(true, { forward: true }) } catch {}
  startMouseThrough()

  win.on('will-move', () => { dragging = true })
  win.on('move', () => {
    dragging = true
    if (dragEndTimer) clearTimeout(dragEndTimer)
    dragEndTimer = setTimeout(() => { dragging = false; assertOnTop('drag-end') }, 300)
  })
  win.on('show', () => assertOnTop('show'))
  win.on('focus', () => assertOnTop('focus'))
  win.on('restore', () => assertOnTop('restore'))
  win.on('blur', () => setTimeout(() => { if (!dragging) assertOnTop('blur', false) }, 80))
  setInterval(() => {
    if (mainWin && !mainWin.isDestroyed() && mainWin.isVisible() && mainWin.isFocused()) return
    assertOnTop('tick', false)
  }, 2500)
  applyAppDetails(win)
  win.loadFile(path.join(APP_DIR, 'renderer', 'index.html'))
  try {
    win.webContents.on('console-message', (...args) => {
      let level = ''
      let message = ''
      let sourceId = ''
      let line = ''
      if (args[1] && typeof args[1] === 'object' && 'message' in args[1]) {
        const d = args[1]
        level = d.level
        message = d.message
        sourceId = d.sourceId
        line = d.lineNumber
      } else {
        level = args[1]
        message = args[2]
        line = args[3]
        sourceId = args[4]
      }
      log(`renderer[${level}]: ${String(message)} (${sourceId || ''}:${line || ''})`)
    })
    win.webContents.on('did-fail-load', (_e, code, desc) => log(`did-fail-load ${code} ${desc}`))
    win.webContents.on('render-process-gone', (_e, details) => log('render-process-gone ' + JSON.stringify(details)))
    win.webContents.on('preload-error', (_e, preloadPath, error) => log(`preload-error ${preloadPath} ${error?.message || error}`))
  } catch (e) {
    log('renderer 日志挂钩失败：' + String(e?.message || e))
  }
  win.once('ready-to-show', () => {
    placeWindow('idle')

    const showNow =
      process.env.DHV_SHOW_OVERLAY === '1' || uiDemo ||
      selftestAudio || selftestMic || selftestVad || selftestWake || selftestEnroll || selftestPreview ||
      (shotAfter.length && process.env.DHV_SHOW_MAIN !== '1')
    if (showNow) {
      win.show()
      win.setAlwaysOnTop(true, 'screen-saver')
      log('overlay shown, dock=' + dock + ' hotkey=' + (actualHotkey || '(未注册)') + ' bounds=' + JSON.stringify(win.getBounds()) + ' visible=' + win.isVisible() + ' onTop=' + win.isAlwaysOnTop())
    } else {
      log('overlay hidden（默认不显示；等喊他/热键）')
    }
  })
  win.on('close', (e) => {

    if (!quitting) {
      e.preventDefault()
      win.hide()
    }
  })

  let summonPendingShow = false
  win.on('show', () => {
    setMode(currentMode)

    if (!summonPendingShow) {
      try {
        win.webContents.send('dspa:shown')
      } catch {}
    }
  })
  win.on('hide', () => {
    try {
      win.webContents.send('dspa:hidden')
    } catch {}
  })

  win.on('move', () => {
    if (Date.now() - movingByCode < 320) return
    if (snapTimer) clearTimeout(snapTimer)
    snapTimer = setTimeout(() => {
      snapTimer = null
      try {
        snapFromUserMove()
      } catch (e) {
        log('吸附失败：' + String(e?.message || e))
      }
    }, 180)
  })
  win.on('hide', () => {})
  win.on('blur', () => {})
}

function createMainWindow() {
  if (mainWin && !mainWin.isDestroyed()) return mainWin
  mainWin = new BrowserWindow({
    width: 1120,
    height: 740,
    minWidth: 1000,
    minHeight: 680,
    frame: false,
    roundedCorners: true,
    backgroundColor: '#F6F8FC',
    show: false,
    title: 'DHV',
    icon: path.join(APP_DIR, 'assets', 'dhv.ico'),
    webPreferences: {
      preload: path.join(APP_DIR, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
    },
  })
  applyAppDetails(mainWin)
  mainWin.loadFile(path.join(APP_DIR, 'renderer', 'settings.html'))
  try {
    mainWin.webContents.on('console-message', (...args) => {
      let level = ''
      let message = ''
      const d = args[1]
      if (d && typeof d === 'object' && 'message' in d) {
        level = d.level
        message = d.message
      } else {
        level = args[1]
        message = args[2]
      }
      log(`settings[${level}]: ${String(message).slice(0, 400)}`)
    })
    mainWin.webContents.on('did-fail-load', (_e, code, desc) => log(`settings did-fail-load ${code} ${desc}`))
  } catch {}
  mainWin.on('close', (e) => {

    if (quitting) return
    e.preventDefault()
    try {
      if (win && !win.isDestroyed() && win.isVisible()) win.hide()
      mainWin.hide()
      log('设置窗关闭 → 收进托盘，DHV 继续运行（要退出：托盘 → 退出 DHV）')
      scheduleDshRefreshAfterHide()
    } catch {}
  })
  mainWin.on('closed', () => {
    mainWin = null
  })
  mainWin.once('ready-to-show', () => {
    log('mainWin ready-to-show: firstRun=' + isFirstRun() + ' settingsShot=' + (process.env.DHV_SETTINGS_SHOT === '1'))
    if (isFirstRun() || process.env.DHV_SETTINGS_SHOT === '1') {
      mainShown = true
      mainWin.setSkipTaskbar(false)
      mainWin.show()
      mainWin.focus()
      log('settings window shown（' + (isFirstRun() ? '首次引导' : '设置截图') + '）')
    } else {

      mainShown = true
      try {

        const b = mainWin.getBounds()
        const wa = getWorkArea()
        mainWin.setSkipTaskbar(false)
        mainWin.setBounds({ x: Math.round(wa.x + wa.width - 440), y: Math.round(wa.y + wa.height - 360), width: 420, height: 300 })
        mainWin.show()
        setTimeout(() => {
          try {
            if (mainWin && !mainWin.isDestroyed()) {
              mainWin.minimize()
              mainWin.setBounds(b)
              setTimeout(() => {
                try {
                  log('settings window parked in taskbar: minimized=' + mainWin.isMinimized())
                } catch {}
              }, 220)
            }
          } catch (e) {
            log('park: minimize 失败 ' + String(e?.message || e))
          }
        }, 420)
      } catch (e) {
        log('park: show 失败 ' + String(e?.message || e))
      }
    }
  })
  return mainWin
}

function openSettings() {
  const t0 = Date.now()
  try {

    const hadOverlay = !!(win && !win.isDestroyed() && win.isVisible())
    if (hadOverlay) win.hide()
    const w = createMainWindow()
    w.setSkipTaskbar(false)
    if (w.isMinimized()) w.restore()
    w.show()
    w.focus()
    log(`openSettings ${Date.now() - t0}ms（overlay=${hadOverlay}）`)
  } catch (e) {
    log('打开设置失败：' + String(e?.message || e))
  }
}

function showOverlay() {
  if (!win || win.isDestroyed()) return
  try {
    placeWindow(currentMode)
    if (!win.isVisible()) win.show()
    win.setAlwaysOnTop(true, 'screen-saver')
    win.focus()
    assertOnTop('showOverlay')
  } catch (e) {
    log('显示小界面失败：' + String(e?.message || e))
  }
}

let dshCache = { ok: false, base: '', sessionId: '', error: '', at: 0 }
let dshRefreshProc = null
let dshCheckPromise = null

function refreshDshCacheBg() {
  if (dshRefreshProc) return
  try {
    const modUrl = pathToFileURL(path.join(ROOT, 'src', 'dsh.mjs')).href
    const code = `import(${JSON.stringify(modUrl)}).then(async m=>{const r=await m.dshMainInfo();process.stdout.write(JSON.stringify(r||{}))}).catch(e=>{process.stdout.write(JSON.stringify({ok:false,error:String(e&&e.message||e)}))})`
    const t0 = Date.now()
    const child = spawn(process.execPath, ['--input-type=module', '-e', code], {
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    })
    dshRefreshProc = child
    let out = ''
    child.stdout.on('data', (d) => {
      out += d.toString()
      if (out.length > 20000) out = out.slice(-20000)
    })
    child.on('error', (e) => {
      dshRefreshProc = null
      log('dsh 后台刷新启动失败：' + String(e?.message || e))
    })
    child.on('close', () => {
      dshRefreshProc = null
      try {
        const line = out.trim().split(/\r?\n/).pop() || ''
        const r = JSON.parse(line)
        dshCache = { ok: !!r.ok, base: r.base || '', sessionId: r.sessionId || '', error: r.error || '', at: Date.now() }
        log(`dsh 后台刷新 ${Date.now() - t0}ms ok=${dshCache.ok} base=${dshCache.base}`)
      } catch (e) {
        log('dsh 后台刷新结果解析失败：' + String(e?.message || e))
      }
    })
  } catch (e) {
    dshRefreshProc = null
    log('dsh 后台刷新异常：' + String(e?.message || e))
  }
}

async function health(port) {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(900) })
    if (!r.ok) return false
    const j = await r.json()
    return !!j?.ok
  } catch {
    return false
  }
}

async function dshCheck(force = false) {
  if (!force && dshCache.at) return dshCache
  if (dshCheckPromise) return dshCheckPromise
  dshCheckPromise = (async () => {
    try {
      const m = await import(pathToFileURL(path.join(ROOT, 'src', 'dsh.mjs')).href)
      const r = await m.dshMainInfo()
      dshCache = { ok: !!r.ok, base: r.base || '', sessionId: r.sessionId || '', error: r.error || '', at: Date.now() }
    } catch (e) {
      dshCache = { ok: false, base: '', sessionId: '', error: String(e?.message || e), at: Date.now() }
    }
    return dshCache
  })()
  try {
    return await dshCheckPromise
  } finally {
    dshCheckPromise = null
  }
}

function scheduleDshRefreshAfterHide() {
  if (!dshCache.at || Date.now() - dshCache.at < 30000) return
  setTimeout(() => {
    try {
      if (mainWin && !mainWin.isDestroyed() && mainWin.isVisible()) return
    } catch {}
    refreshDshCacheBg()
  }, 1600)
}

function wakeTrainedCount() {
  try {
    const p = JSON.parse(fs.readFileSync(path.join(DATA, 'wake-profile.json'), 'utf8'))
    return Array.isArray(p.templates) ? p.templates.length : 0
  } catch { return 0 }
}

async function settingsPayload({ deep = true } = {}) {
  await ensureModules()
  const c = readConfigFile()
  const merged = { ...cfg, ...c }

  let hasBailianKey = !!(merged.apiKey && String(merged.apiKey).trim())
  if (!hasBailianKey) {
    try {
      const cm = await import(pathToFileURL(path.join(ROOT, 'src', 'config.mjs')).href)
      cm.loadApiKey(merged)
      hasBailianKey = true
    } catch {}
  }

  let hasDeepSeekKey = false
  try {
    const cm = await import(pathToFileURL(path.join(ROOT, 'src', 'config.mjs')).href)
    cm.loadDeepSeekKey(merged)
    hasDeepSeekKey = true
  } catch {}
  const ttsProv = merged.ttsProvider === 'openai' ? 'openai' : merged.ttsProvider === 'deepseek' ? 'deepseek' : 'bailian'
  const dsh = await dshCheck(deep)
  const [asrReady, ttsReady] = await Promise.all([
    merged.asrBackend === 'local' ? health(7789) : false,
    merged.ttsBackend === 'local' ? health(7790) : false,
  ])
  return {
    firstRun: isFirstRun(),
    app: { name: APP_NAME, version: APP_VERSION, packaged: !!app.isPackaged },
    config: {
      hotkey: merged.hotkey || 'Alt+X',
      asrBackend: merged.asrBackend || 'local',
      ttsBackend: merged.ttsBackend || 'cloud',
      edgeVoice: merged.edgeVoice || 'zh-CN-XiaoxiaoNeural',
      brainBackend: merged.brainBackend || 'dsh',
      voice: merged.voice || 'longanhuan_v3.1',
      volume: Number.isFinite(Number(merged.volume)) ? Math.max(0, Math.min(100, Math.round(Number(merged.volume)))) : 100,
      wakeRequireLead: merged.wakeRequireLead === true,
      wakeEnabled: merged.wakeEnabled !== false,
      wakePauseOnFullscreen: merged.wakePauseOnFullscreen === true,
      dhvDock: dock,
      assistantName: (merged.assistantName || '').trim(),
      uiSize: UI_SIZE_IDS.includes(merged.uiSize) ? merged.uiSize : 'medium',
      hasApiKey: hasBailianKey,
      asrProvider: ['deepseek', 'bailian', 'openai'].includes(merged.asrProvider) ? merged.asrProvider : 'bailian',
      asrBaseUrl: merged.asrBaseUrl || 'https://api.openai.com/v1',

      asrCloudModel: merged.asrProvider === 'openai' ? (merged.asrCloudModel || 'whisper-1') : merged.asrProvider === 'deepseek' ? 'deepseek-asr' : (merged.asrModel || 'qwen-audio-3.1-asr-flash'),
      hasAsrApiKey: !!(merged.asrApiKey && String(merged.asrApiKey).trim()),
      ttsProvider: ttsProv,
      ttsBaseUrl: merged.ttsBaseUrl || 'https://api.openai.com/v1',
      ttsCloudModel: ttsProv === 'openai' ? (merged.ttsCloudModel || 'tts-1') : ttsProv === 'deepseek' ? '' : (merged.ttsModel || 'qwen-audio-3.1-tts-plus'),
      ttsCloudVoice: merged.ttsCloudVoice || (ttsProv === 'deepseek' ? 'stella' : 'alloy'),
      hasTtsApiKey: ttsProv === 'deepseek' ? (hasDeepSeekKey || !!(merged.ttsApiKey && String(merged.ttsApiKey).trim())) : !!(merged.ttsApiKey && String(merged.ttsApiKey).trim()),
      dshMainSessionId: merged.dshMainSessionId || '',
      credentials: merged.credentials || '',

      voiceClones: Object.keys(merged.voiceClones || {}),
      voiceNames: merged.voiceNames || {},
    },
    status: {
      dsh: { ok: !!dsh.ok, base: dsh.base || '', sessionId: dsh.sessionId || '', error: dsh.error || '' },
      asr: { backend: merged.asrBackend || 'local', localReady: asrReady },
      tts: { backend: merged.ttsBackend || 'edge', voice: merged.voice || 'longanhuan_v3.1', edgeVoice: merged.edgeVoice || 'zh-CN-XiaoxiaoNeural', localReady: ttsReady },
      wake: { enabled: merged.wakeEnabled !== false, ready: wakeReady, pauseOnFullscreen: merged.wakePauseOnFullscreen === true, trained: wakeTrainedCount() },
      hotkey: actualHotkey || merged.hotkey || '',
      dock,
      configPath: CONFIG_FILE,
      dataDir: DATA,
      logsDir: LOG_DIR,
      localModelDir: path.join(ROOT, 'local-lab'),
    },
  }
}

function applySettingsPatch(patch = {}) {
  const p = {}
  const hotkeysAllowed = ['asrBackend', 'ttsBackend', 'brainBackend', 'voice', 'wakeEnabled', 'dhvDock', 'dshMainSessionId', 'credentials', 'apiKey', 'hotkey']
  if (!patch || typeof patch !== 'object') return { ok: false, error: '参数不对' }
  if (typeof patch.hotkey === 'string' && patch.hotkey.trim()) p.hotkey = patch.hotkey.trim()
  if (['local', 'cloud'].includes(patch.asrBackend)) p.asrBackend = patch.asrBackend
  if (['local', 'cloud', 'edge'].includes(patch.ttsBackend)) p.ttsBackend = patch.ttsBackend
  if (typeof patch.edgeVoice === 'string' && patch.edgeVoice.trim()) p.edgeVoice = patch.edgeVoice.trim()
  if (typeof patch.edgeRate === 'string' && patch.edgeRate.trim()) p.edgeRate = patch.edgeRate.trim()
  if (typeof patch.edgePython === 'string') p.edgePython = patch.edgePython.trim()
  if (['dsh', 'cloud'].includes(patch.brainBackend)) p.brainBackend = patch.brainBackend
  if (voiceOptions().some((v) => v.id === patch.voice)) p.voice = patch.voice

  if (['bailian', 'openai', 'deepseek'].includes(patch.asrProvider)) p.asrProvider = patch.asrProvider
  if (typeof patch.asrBaseUrl === 'string') p.asrBaseUrl = patch.asrBaseUrl.trim() || 'https://api.openai.com/v1'

  const effAsr = ['bailian', 'openai', 'deepseek'].includes(patch.asrProvider) ? patch.asrProvider : p.asrProvider || cfg.asrProvider || 'bailian'
  if (typeof patch.asrCloudModel === 'string') {
    const v = patch.asrCloudModel.trim() || (effAsr === 'openai' ? 'whisper-1' : effAsr === 'deepseek' ? '' : 'qwen-audio-3.1-asr-flash')
    if (effAsr === 'bailian') p.asrModel = v
    else if (effAsr === 'openai') p.asrCloudModel = v
    else p.asrCloudModel = 'deepseek-asr'
  }
  if (typeof patch.asrApiKey === 'string' && patch.asrApiKey.trim()) p.asrApiKey = patch.asrApiKey.trim()
  if (['bailian', 'openai', 'deepseek'].includes(patch.ttsProvider)) p.ttsProvider = patch.ttsProvider
  if (typeof patch.ttsBaseUrl === 'string') p.ttsBaseUrl = patch.ttsBaseUrl.trim() || 'https://api.openai.com/v1'
  const effTts = ['bailian', 'openai', 'deepseek'].includes(patch.ttsProvider) ? patch.ttsProvider : p.ttsProvider || cfg.ttsProvider || 'bailian'
  if (typeof patch.ttsCloudModel === 'string') {
    const v = patch.ttsCloudModel.trim() || (effTts === 'openai' ? 'tts-1' : effTts === 'deepseek' ? '' : 'qwen-audio-3.1-tts-plus')
    if (effTts === 'bailian') p.ttsModel = v
    else if (effTts === 'openai') p.ttsCloudModel = v
  }
  if (typeof patch.ttsCloudVoice === 'string') p.ttsCloudVoice = patch.ttsCloudVoice.trim() || (effTts === 'deepseek' ? 'stella' : 'alloy')
  if (typeof patch.ttsApiKey === 'string' && patch.ttsApiKey.trim()) p.ttsApiKey = patch.ttsApiKey.trim()
  if (patch.volume !== undefined && Number.isFinite(Number(patch.volume))) p.volume = Math.max(0, Math.min(100, Math.round(Number(patch.volume))))
  if (typeof patch.wakeEnabled === 'boolean') p.wakeEnabled = patch.wakeEnabled
  if (typeof patch.wakeRequireLead === 'boolean') {
    p.wakeRequireLead = patch.wakeRequireLead
    try { if (wakeMod && wakeMod.setWakeLeadOnly) wakeMod.setWakeLeadOnly(patch.wakeRequireLead) } catch {}
  }
  if (typeof patch.wakePauseOnFullscreen === 'boolean') p.wakePauseOnFullscreen = patch.wakePauseOnFullscreen
  if (DOCK_IDS.includes(patch.dhvDock)) p.dhvDock = patch.dhvDock
  if (UI_SIZE_IDS.includes(patch.uiSize)) p.uiSize = patch.uiSize
  if (typeof patch.assistantName === 'string') p.assistantName = patch.assistantName.trim().slice(0, 20)
  if (typeof patch.dshMainSessionId === 'string') p.dshMainSessionId = patch.dshMainSessionId.trim()
  if (typeof patch.credentials === 'string') p.credentials = patch.credentials.trim()
  if (typeof patch.apiKey === 'string' && patch.apiKey.trim()) p.apiKey = patch.apiKey.trim()
  void hotkeysAllowed

  if (p.hotkey) {
    writeConfigPatch({ hotkey: p.hotkey })
    try {
      globalShortcut.unregisterAll()
      registerHotkeys()
    } catch (e) {
      log('重注册热键失败：' + String(e?.message || e))
    }
    if (win && !win.isDestroyed()) {
      try {
        win.webContents.send('dhv:hotkey', actualHotkey || p.hotkey)
      } catch {}
    }
    delete p.hotkey
  }

  if (p.asrBackend) {
    setBackend('asr', p.asrBackend)
    delete p.asrBackend
  }
  if (p.ttsBackend) {
    setBackend('tts', p.ttsBackend)
    delete p.ttsBackend
  }
  if (p.brainBackend) {
    setBackend('brain', p.brainBackend)
    delete p.brainBackend
  }
  if (p.voice) {
    setVoice(p.voice)
    delete p.voice
  }
  if (typeof p.wakeEnabled === 'boolean') {
    setWakeEnabled(p.wakeEnabled)
    delete p.wakeEnabled
  }
  if (p.dhvDock) {
    writeConfigPatch({ dhvDock: p.dhvDock })
    applyDock(p.dhvDock, { persist: false, notify: true })
    delete p.dhvDock
  }
  const newVolume = p.volume
  if (Object.keys(p).length) writeConfigPatch(p)

  if (p.assistantName !== undefined) {
    try { if (cfg) cfg.assistantName = p.assistantName; if (wakeMod && wakeMod.setWakeExtraNames) wakeMod.setWakeExtraNames([String(p.assistantName || '助手').trim() || '助手']); if (win && !win.isDestroyed()) win.webContents.send('dhv:assistant-name', p.assistantName) } catch {}
  }

  if (p.uiSize !== undefined) {
    try {
      uiSize = p.uiSize
      placeWindow(currentMode)
      if (win && !win.isDestroyed()) win.webContents.send('dhv:ui-size', p.uiSize)
    } catch {}
  }

  if (newVolume !== undefined) {
    try {
      if (cfg) cfg.volume = newVolume
      if (win && !win.isDestroyed()) win.webContents.send('dspa:volume', newVolume)
    } catch {}
  }

  if (typeof patch.wakePauseOnFullscreen === 'boolean') refreshWakeGuard()
  return { ok: true }
}

let rebuildTray = null

function voiceOptions() {
  const list = [
    { id: 'longanhuan_v3.1', label: '龙安欢（百炼预置）' },
    { id: 'longanfengyue_v3.1', label: '龙安风悦（百炼预置）' },
  ]
  const clones = (cfg && cfg.voiceClones) || {}
  const names = (cfg && cfg.voiceNames) || {}
  for (const k of Object.keys(clones)) list.push({ id: k, label: names[k] || ('自定义克隆：' + k) })
  if (cfg && cfg.voice && !list.some((v) => v.id === cfg.voice)) list.push({ id: cfg.voice, label: '自定义：' + cfg.voice })
  list.push({ id: 'clone', label: '自定义克隆（config.clonedVoiceId）' })
  return list
}

function setVoice(voice) {
  try {
    const file = path.join(ROOT, 'config.json')
    const cur = JSON.parse(fs.readFileSync(file, 'utf8'))
    cur.voice = voice
    fs.writeFileSync(file, JSON.stringify(cur, null, 2) + '\n', 'utf8')
    if (cfg) cfg.voice = voice
    if (voice === 'clone' && !(cur.clonedVoiceId || '')) log('警告：voice=clone 但 clonedVoiceId 为空')
    log('音色切换：' + voice)
    if (rebuildTray) rebuildTray()
  } catch (e) {
    log('切换音色失败：' + String(e?.message || e))
  }
}

let prewarmBusy = false
async function prewarmLocal(force = false) {
  if (prewarmBusy) return
  prewarmBusy = true
  try {

    const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
    const free0 = os.freemem() / 1073741824

    const needFreeGB = 3.5
    if (free0 < needFreeGB) {
      log('可用内存仅 ' + free0.toFixed(2) + 'GB（<' + needFreeGB + 'GB）→ 跳过本地模型预热（防挤爆内存拖垮 DSH；语音走云端回退）')
      return
    }
    let asrOk = true

    if (cfg.asrBackend === 'local') {
      const m = await import(pathToFileURL(path.join(ROOT, 'src', 'local-asr.mjs')).href)
      const r = await m.ensureLocalAsr(cfg)
      asrOk = !!r.ok
      log('本地 ASR 预热：' + JSON.stringify({ ok: r.ok, ready: r.ready, already: r.already, waited: r.waited, error: r.error || '' }))
    }
    if (cfg.ttsBackend === 'local') {
      if (cfg.asrBackend === 'local' && !asrOk) {
        log('本地 ASR 没就绪 → 跳过本地 TTS 预热（避免两个模型同时冷启挤爆内存/拖垮 DSH）')
      } else {
        await sleep(1500)
        const freeGB = os.freemem() / 1073741824

        let gpuFreeGB = null
        try {
          const out = execFileSync('nvidia-smi', ['--query-gpu=memory.free', '--format=csv,noheader,nounits'], { encoding: 'utf8', timeout: 4000 }).trim()
          const mb = parseFloat(out.split(/\s+/)[0])
          if (isFinite(mb)) gpuFreeGB = mb / 1024
        } catch {}
        const ramEnough = freeGB >= 4.0
        const gpuEnough = gpuFreeGB == null || gpuFreeGB >= 2.5
        if (!ramEnough || !gpuEnough) {
          log(
            '资源不够（内存可用 ' + freeGB.toFixed(2) + 'GB，显存可用 ' + (gpuFreeGB == null ? '?' : gpuFreeGB.toFixed(2) + 'GB') +
              '；需 ≥4GB 内存 / ≥2.5GB 显存）→ 跳过本地 F5 预热（说话自动回退云端 TTS）',
          )
        } else {
          const m = await import(pathToFileURL(path.join(ROOT, 'src', 'local-tts.mjs')).href)
          const r = await m.ensureLocalTts(cfg)
          log('本地 TTS 预热：' + JSON.stringify({ ok: r.ok, ready: r.ready, already: r.already, waited: r.waited, error: r.error || '' }))
        }
      }
    }
  } catch (e) {
    log('本地服务预热失败：' + String(e?.message || e))
  } finally {
    prewarmBusy = false
  }
}

function stopLocalServices(reason = '', f5Only = false, asrOnly = false) {
  try {
    const ps = 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe'
    const asrMatch = "($_.CommandLine -like '*local-asr-server.py*')"
    const f5Match = "($_.CommandLine -like '*f5_server.py*')"
    const match = f5Only ? f5Match : asrOnly ? asrMatch : "($_.CommandLine -like '*local-asr-server.py*' -or $_.CommandLine -like '*f5_server.py*')"
    const cmd =
      "Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'python.exe' -and " + match + " } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue; $_.ProcessId }"
    const out = execFileSync(ps, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', cmd], { encoding: 'utf8', timeout: 12000, windowsHide: true }).trim()
    const pids = out ? out.split(/\s+/).filter(Boolean) : []
    if (pids.length) log(`本地服务已停（${reason}）：pid=${pids.join(',')}`)
  } catch (e) {
    log('停本地服务失败：' + String(e?.message || e))
  }
}

function setBackend(kind, value) {
  try {
    const file = path.join(ROOT, 'config.json')
    const cur = JSON.parse(fs.readFileSync(file, 'utf8'))
    if (kind === 'asr') cur.asrBackend = value
    else if (kind === 'tts') cur.ttsBackend = value
    else if (kind === 'brain') cur.brainBackend = value
    cur.fallbackToCloud = true
    fs.writeFileSync(file, JSON.stringify(cur, null, 2) + '\n', 'utf8')
    if (cfg) {
      cfg.asrBackend = cur.asrBackend
      cfg.ttsBackend = cur.ttsBackend
      cfg.brainBackend = cur.brainBackend
      cfg.fallbackToCloud = true
    }
    log(`后端切换：${kind}=${value} → asr=${cur.asrBackend} tts=${cur.ttsBackend} brain=${cur.brainBackend}`)
    if (rebuildTray) rebuildTray()

    if (kind === 'asr' && value === 'cloud') stopLocalServices('听切回云', false, true)
    if (kind === 'tts' && value === 'cloud') stopLocalServices('说切回云', true)
    if (kind === 'tts' && value === 'edge') stopLocalServices('说切到免费线上', true)
    if (cur.asrBackend === 'local' || cur.ttsBackend === 'local') prewarmLocal()
    else stopLocalServices('全切云端/线上')
  } catch (e) {
    log('切换后端失败：' + String(e?.message || e))
  }
}

function triggerPreview() {
  if (!win || win.isDestroyed()) return
  if (!win.isVisible()) win.show()
  win.webContents.send('dspa:preview')
}

function createTray() {
  try {
    const icon = nativeImage.createFromPath(path.join(APP_DIR, 'assets', 'tray.png'))
    tray = new Tray(icon)
    tray.setToolTip('DHV（语音助手：叫名字或按热键）')
    rebuildTray = () => {
      const curVoice = (cfg && cfg.voice) || 'longanhuan_v3.1'
      const menu = Menu.buildFromTemplate([
        { label: '打开 DHV 设置', click: () => openSettings() },
        { type: 'separator' },
        {
          label: `说话 / 退出 / 停读并听 / 收起（${actualHotkey || 'Alt+X'}）`,
          click: () => triggerHotkey(),
        },
        { label: `长按式说话：开始 / 发送（${actualManualHotkey || 'Alt+Z'}）`, click: () => triggerManual() },
        { label: `静音说话：只回文字不念（${actualSilentHotkey || 'Alt+C'}）`, click: () => triggerSilent() },
        {
          label: '引擎',
          submenu: [
            {
              label: '听',
              submenu: [
                { label: '本地 Qwen3-ASR-1.7B（0 API 费，3.9G 显存）', type: 'radio', checked: cfg && cfg.asrBackend === 'local', click: () => setBackend('asr', 'local') },
                { label: '云端 Qwen-Audio-3.1-ASR（按量，几分/千次）', type: 'radio', checked: !cfg || cfg.asrBackend !== 'local', click: () => setBackend('asr', 'cloud') },
              ],
            },
            {
              label: '说',
              submenu: [
                { label: 'Edge 免费 TTS（微软晓晓，0 元，联网）', type: 'radio', checked: !cfg || cfg.ttsBackend === 'edge', click: () => setBackend('tts', 'edge') },
                { label: '云端千问 TTS（百炼预置/自定义克隆，按量）', type: 'radio', checked: cfg && cfg.ttsBackend === 'cloud', click: () => setBackend('tts', 'cloud') },
                { label: '本地 F5-TTS（0 API 费，0.9G 显存）', type: 'radio', checked: cfg && cfg.ttsBackend === 'local', click: () => setBackend('tts', 'local') },
              ],
            },
            {
              label: '脑',
              submenu: [
                { label: 'DSH 主会话（直接进当前对话，0 API 费；要 DSH 开着）', type: 'radio', checked: cfg && cfg.brainBackend === 'dsh', click: () => setBackend('brain', 'dsh') },
                { label: '云端 qwen-plus（按量，DSH 不用开）', type: 'radio', checked: !cfg || cfg.brainBackend !== 'dsh', click: () => setBackend('brain', 'cloud') },
              ],
            },
            { type: 'separator' },
            { label: '本地服务预热 / 重连', click: () => prewarmLocal(true) },
            { label: '停止本地服务（释放显存）', click: () => { stopLocalServices('托盘'); } },
          ],
        },
        {
          label: `唤醒词：${cfg && cfg.wakeEnabled !== false ? '开' : '关'}`,
          type: 'checkbox',
          checked: !cfg || cfg.wakeEnabled !== false,
          click: (item) => setWakeEnabled(!!item.checked),
        },
        { label: '训练唤醒词 / 声纹（读几遍，适应你的声音）…', click: () => startEnroll() },
        { label: '清除唤醒词训练（恢复默认）', click: () => clearWakeProfile() },
        { label: '保存唤醒调试录音（最近 8 秒）', click: () => { saveWakeRing('tray') } },
        {
          label: '音色',
          submenu: [
            ...voiceOptions().map((v) => ({
              label: v.label,
              type: 'radio',
              checked: curVoice === v.id,
              click: () => setVoice(v.id),
            })),
            { type: 'separator' },
            { label: '试听当前音色', click: () => triggerPreview() },
            { label: '打开 config.json', click: () => shell.openPath(path.join(ROOT, 'config.json')) },
          ],
        },
        { type: 'separator' },
        { label: '显示 / 隐藏小界面', click: () => (win.isVisible() ? win.hide() : win.show()) },
        { label: '打开日志目录', click: () => shell.openPath(LOG_DIR) },
        { label: '打开数据目录', click: () => shell.openPath(DATA) },
        { type: 'separator' },
        { label: '退出 DHV', click: () => { quitting = true; app.quit() } },
      ])
      tray.setContextMenu(menu)
      return menu
    }
    rebuildTray()
    tray.on('click', () => openSettings())
    tray.on('double-click', () => triggerHotkey())
  } catch (e) {
    log('tray 创建失败：' + String(e?.message || e))
  }
}

function triggerHotkey() {
  if (!win || win.isDestroyed()) return
  const wasHidden = !win.isVisible()
  if (wasHidden) armWakeChimeFallback()
  if (!win.isVisible()) {
    placeWindow(currentMode === 'active' ? 'active' : 'idle')
    win.showInactive()
    win.setAlwaysOnTop(true, 'screen-saver')
  }
  if (win.isMinimized()) win.restore()
  win.webContents.send('dspa:hotkey')
}

function triggerManual() {
  if (!win || win.isDestroyed()) return
  const wasHidden = !win.isVisible()
  if (wasHidden) armWakeChimeFallback()
  if (!win.isVisible()) {
    placeWindow(currentMode === 'active' ? 'active' : 'idle')
    win.showInactive()
    win.setAlwaysOnTop(true, 'screen-saver')
  }
  if (win.isMinimized()) win.restore()
  try {
    win.webContents.send('dspa:manual')
  } catch {}
}

function triggerSilent() {
  if (!win || win.isDestroyed()) return
  if (!win.isVisible()) {
    placeWindow(currentMode === 'active' ? 'active' : 'idle')
    win.showInactive()
    win.setAlwaysOnTop(true, 'screen-saver')
  }
  if (win.isMinimized()) win.restore()
  try {
    win.webContents.send('dspa:silent')
  } catch {}
}

function triggerStopSpeaking() {
  if (!win || win.isDestroyed()) return
  try {
    win.webContents.send('dspa:stop-speaking')
  } catch {}
}

function triggerRelisten() {
  if (!win || win.isDestroyed()) return
  if (!win.isVisible()) {
    placeWindow(currentMode === 'active' ? 'active' : 'idle')
    win.showInactive()
    win.setAlwaysOnTop(true, 'screen-saver')
  }
  if (win.isMinimized()) win.restore()
  try {
    win.webContents.send('dspa:relisten')
  } catch {}
}

function triggerSendNow() {
  if (!win || win.isDestroyed() || !win.isVisible()) return
  try {
    win.webContents.send('dspa:send-now')
  } catch {}
}

function registerHotkeys() {
  actualHotkey = ''
  actualManualHotkey = ''
  actualSilentHotkey = ''
  actualAliasHotkey = ''
  actualStopHotkey = ''
  actualRelistenHotkey = ''
  actualSendNowHotkey = ''
  const wanted = [cfg.hotkey || 'Alt+X', 'Alt+X']
  for (const key of wanted) {
    try {
      if (globalShortcut.register(key, () => triggerHotkey())) {
        actualHotkey = key
        log('全局热键已注册：' + key + '（说话 / 退出 / 念时按=停读并听 / 收起）')
        break
      }
    } catch (e) {
      log(`热键 ${key} 注册异常：${String(e?.message || e)}`)
    }
  }
  if (!actualHotkey) log('全局热键注册失败（可能被占用）：Alt+X')
  for (const key of ['Alt+Z']) {
    try {
      if (globalShortcut.register(key, () => triggerManual())) {
        actualManualHotkey = key
        log('长按式说话热键已注册：' + key + '（开始 / 发送，不判定）')
        break
      }
    } catch (e) {
      log(`长按热键 ${key} 注册异常：${String(e?.message || e)}`)
    }
  }
  if (!actualManualHotkey) log('长按式说话热键注册失败（可能被占用）：Alt+Z')
  for (const key of ['Alt+C']) {
    try {
      if (globalShortcut.register(key, () => triggerSilent())) {
        actualSilentHotkey = key
        log('静音说话热键已注册：' + key + '（正常断句发送，只回文字不念）')
        break
      }
    } catch (e) {
      log(`静音说话热键 ${key} 注册异常：${String(e?.message || e)}`)
    }
  }
  if (!actualSilentHotkey) log('静音说话热键注册失败（可能被占用）：Alt+C')
}

function convertToWav(srcFile, wavFile) {
  const ffmpeg = (cfg && cfg.ffmpeg) || process.env.FFMPEG_PATH || 'ffmpeg'
  return new Promise((resolve, reject) => {
    let err = ''
    let done = false
    let cp
    try {
      cp = spawn(
        ffmpeg,
        ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-threads', '1', '-i', srcFile, '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', wavFile],
        { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] },
      )
    } catch (e) { return reject(new Error('ffmpeg 启动失败：' + String(e?.message || e))) }
    try { os.setPriority(cp.pid, os.constants.priority.PRIORITY_BELOW_NORMAL) } catch {}
    const timer = setTimeout(() => {
      if (done) return
      done = true
      try { cp.kill() } catch {}
      reject(new Error('ffmpeg 转 wav 超时'))
    }, 30000)
    cp.stderr.on('data', (d) => { if (err.length < 1200) err += String(d) })
    cp.on('error', (e) => { if (done) return; done = true; clearTimeout(timer); reject(new Error('ffmpeg 转 wav 失败：' + String(e?.message || e))) })
    cp.on('close', (code) => {
      if (done) return
      done = true
      clearTimeout(timer)
      if (code !== 0) return reject(new Error('ffmpeg 转 wav 失败：' + String(err || ('exit ' + code)).slice(0, 300)))
      resolve(wavFile)
    })
  })
}

function samplesToWav16(samples) {
  const n = samples.length
  const data = Buffer.alloc(n * 2)
  for (let i = 0; i < n; i++) {
    const s = Math.max(-1, Math.min(1, samples[i] || 0))
    data.writeInt16LE(Math.round(s * 32767), i * 2)
  }
  const hdr = Buffer.alloc(44)
  hdr.write('RIFF', 0)
  hdr.writeUInt32LE(36 + data.length, 4)
  hdr.write('WAVE', 8)
  hdr.write('fmt ', 12)
  hdr.writeUInt32LE(16, 16)
  hdr.writeUInt16LE(1, 20)
  hdr.writeUInt16LE(1, 22)
  hdr.writeUInt32LE(16000, 24)
  hdr.writeUInt32LE(32000, 28)
  hdr.writeUInt16LE(2, 32)
  hdr.writeUInt16LE(16, 34)
  hdr.write('data', 36)
  hdr.writeUInt32LE(data.length, 40)
  return Buffer.concat([hdr, data])
}

async function initWakeModule() {
  try {
    await ensureModules()
    if (!wakeMod) wakeMod = await import(pathToFileURL(path.join(ROOT, 'src', 'wake.mjs')).href)
    if (cfg.wakeEnabled === false) {
      wakeReady = false
      return { ok: false, disabled: true }
    }
    try { if (wakeMod.setWakeExtraNames) wakeMod.setWakeExtraNames([String((cfg && cfg.assistantName) || '助手').trim() || '助手']) } catch {}
    const r = wakeMod.initWake(
      cfg,
      (ev) => {
        log('唤醒：' + ev.keyword + (ev.source === 'asr' ? '（ASR复核）' : ev.source === 'personal' ? '（个人模板）' : ev.source === 'oww' ? '（OWW）' : '（KWS）'))
        if (win && !win.isDestroyed()) win.webContents.send('dspa:wake', ev)
        armWakeChimeFallback()
      },
      {

        onSegment: async (samples) => {
          const file = path.join(TMP_DIR, `wake-asr-${Date.now()}.wav`)
          try {
            fs.writeFileSync(file, samplesToWav16(samples))
            const t0 = Date.now()
            const wantLocal = String(cfg.wakeVerify || 'local') !== 'cloud'
            if (wantLocal) {
              try {
                const lm = await import(pathToFileURL(path.join(ROOT, 'src', 'local-asr.mjs')).href)
                try {
                  const h = await lm.asrHealth(cfg)
                  if (!h || !h.ready) await lm.ensureLocalAsr(cfg, { log: false })
                } catch {
                  try {
                    await lm.ensureLocalAsr(cfg, { log: false })
                  } catch {}
                }
                const r = await lm.transcribeLocal(file, { context: '', cfg })
                const text = String(r?.text || '')
                log(`唤醒 ASR 复核(local) ${Date.now() - t0}ms text="${text.slice(0, 60)}"`)
                return text
              } catch (e) {
                log('唤醒本地复核失败，回退云端：' + String(e?.message || e))
              }
            }
            const cr = await import(pathToFileURL(path.join(ROOT, 'src', 'cloud-asr.mjs')).href)
            const ctxHint = [String(cfg.assistantName || '').trim(), cfg.owwEnabled ? String(cfg.owwKeyword || '').trim() : ''].filter(Boolean).join(' ')
            const text = await cr.cloudTranscribe(file, { context: ctxHint, hotwords: [], cfg })
            log(`唤醒 ASR 复核(cloud) ${Date.now() - t0}ms text="${String(text || '').slice(0, 60)}"`)
            return text
          } catch (e) {
            log('唤醒 ASR 复核失败：' + String(e?.message || e))
            return ''
          } finally {
            try {
              fs.rmSync(file, { force: true })
            } catch {}
          }
        },
      },
    )
    wakeReady = !!r.ok
    log('唤醒词初始化：' + JSON.stringify({ ok: r.ok, already: r.already || false, error: r.error || '' }))
    return r
  } catch (e) {
    wakeReady = false
    log('唤醒词初始化异常：' + String(e?.message || e))
    return { ok: false, error: String(e?.message || e) }
  }
}

function applyWakeGuard(sup, reason) {
  if (sup === wakeSuppressed) {
    wakeGuardReason = reason || wakeGuardReason
    return
  }
  wakeSuppressed = !!sup
  wakeGuardReason = reason || ''
  log(wakeSuppressed ? '唤醒监听暂停：' + wakeGuardReason : '唤醒监听恢复')
  try {
    if (wakeMod && typeof wakeMod.setWakeSuppressed === 'function') wakeMod.setWakeSuppressed(wakeSuppressed, wakeGuardReason)
  } catch {}
  try {
    if (win && !win.isDestroyed()) win.webContents.send('dspa:wake-guard', { suppressed: wakeSuppressed, reason: wakeGuardReason })
  } catch {}
}

function refreshWakeGuard() {
  const want = !!(cfg && cfg.wakePauseOnFullscreen === true)
  if (!want) {
    if (fgWatchProc) {
      try {
        fgWatchProc.kill()
      } catch {}
      fgWatchProc = null
    }
    lastFgRecord = null
    applyWakeGuard(false, '')
    return
  }
  if (!fgWatchProc) startForegroundWatch()
  const full = !!(lastFgRecord && lastFgRecord.full)
  applyWakeGuard(full, full ? `全屏（${(lastFgRecord && lastFgRecord.proc) || '?'}）` : '')
}

function startForegroundWatch() {
  if (process.env.DHV_NO_FG_WATCH === '1' || fgWatchProc) return
  try {
    const script = path.join(ROOT, 'app', 'foreground-watch.ps1')
    if (!fs.existsSync(script)) return
    fgWatchProc = spawn(
      'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe',
      ['-NoLogo', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script],
      { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] },
    )
    let buf = ''
    fgWatchProc.stdout.setEncoding('utf8')
    fgWatchProc.stdout.on('data', (chunk) => {
      buf += chunk
      let i
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim()
        buf = buf.slice(i + 1)
        const parts = line.split('|')
        lastFgRecord = { full: parts[0] === '1', proc: String(parts[1] || '').replace(/\.exe$/i, '').trim().toLowerCase() }
        refreshWakeGuard()
      }
    })
    fgWatchProc.on('exit', () => {
      fgWatchProc = null
    })
    fgWatchProc.on('error', (e) => {
      log('前台监视启动失败：' + String(e?.message || e))
      fgWatchProc = null
    })
  } catch (e) {
    log('前台监视启动异常：' + String(e?.message || e))
  }
}

function saveWakeRing(tag = 'manual') {
  try {
    if (wakeRingFilled < 1600) {
      log('唤醒调试录音：缓冲太短（' + wakeRingFilled + ' 样本），先让唤醒监听跑几秒')
      return ''
    }
    const n = wakeRingFilled
    const data = Buffer.alloc(n * 2)
    for (let i = 0; i < n; i++) {
      const v = wakeRing[(wakeRingPos - n + i + WAKE_RING_N) % WAKE_RING_N]
      const s = Math.max(-1, Math.min(1, v))
      data.writeInt16LE(Math.round(s * 32767), i * 2)
    }
    const hdr = Buffer.alloc(44)
    hdr.write('RIFF', 0)
    hdr.writeUInt32LE(36 + data.length, 4)
    hdr.write('WAVE', 8)
    hdr.write('fmt ', 12)
    hdr.writeUInt32LE(16, 16)
    hdr.writeUInt16LE(1, 20)
    hdr.writeUInt16LE(1, 22)
    hdr.writeUInt32LE(16000, 24)
    hdr.writeUInt32LE(32000, 28)
    hdr.writeUInt16LE(2, 32)
    hdr.writeUInt16LE(16, 34)
    hdr.write('data', 36)
    hdr.writeUInt32LE(data.length, 40)
    const file = path.join(TMP_DIR, `wake-capture-${tag}-${Date.now()}.wav`)
    fs.mkdirSync(TMP_DIR, { recursive: true })
    fs.writeFileSync(file, Buffer.concat([hdr, data]))
    log('唤醒调试录音：' + file + `（${(n / 16000).toFixed(1)}s）`)
    return file
  } catch (e) {
    log('保存唤醒调试录音失败：' + String(e?.message || e))
    return ''
  }
}

let enroll = null

function wavBytesToSamples(buf) {
  if (!buf || buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF') return null
  let off = 12
  let channels = 1
  let sr = 16000
  let bits = 16
  while (off + 8 <= buf.length) {
    const id = buf.toString('ascii', off, off + 4)
    const size = buf.readUInt32LE(off + 4)
    if (id === 'fmt ') {
      channels = buf.readUInt16LE(off + 10)
      sr = buf.readUInt32LE(off + 12)
      bits = buf.readUInt16LE(off + 22)
    } else if (id === 'data') {
      if (bits !== 16 || channels !== 1)

        return null
      const n = Math.floor(Math.min(size, buf.length - off - 8) / 2)
      const out = new Float32Array(n)
      for (let i = 0; i < n; i++) out[i] = buf.readInt16LE(off + 8 + i * 2) / 32768
      return { samples: out, sampleRate: sr }
    }
    off += 8 + size + (size % 2)
  }
  return null
}

function startEnroll() {
  try {
    if (!win || win.isDestroyed()) return
    if (!win.isVisible()) showOverlay()
    const ts = Date.now()
    enroll = { dir: path.join(DATA, 'enroll', String(ts)), takes: [] }
    fs.mkdirSync(enroll.dir, { recursive: true })
    log('唤醒词训练开始')
    win.webContents.send('dspa:enroll-start')
  } catch (e) {
    log('开始唤醒词训练失败：' + String(e?.message || e))
  }
}

function clearWakeProfile() {
  try {
    const f = path.join(DATA, 'wake-profile.json')
    if (fs.existsSync(f)) fs.unlinkSync(f)
    const r = wakeMod && wakeMod.reloadProfile ? wakeMod.reloadProfile() : { ok: false }
    log('清除唤醒词训练：' + JSON.stringify(r))
    if (win && !win.isDestroyed()) win.webContents.send('dspa:enroll-result', { ok: false, cleared: true, error: '已清除训练；请重新训练唤醒词' })
  } catch (e) {
    log('清除唤醒词训练失败：' + String(e?.message || e))
  }
}

const ENROLL_KIND_LABEL = { name: 'name', neg: 'daily' }

function setWakeEnabled(on) {
  try {
    const file = path.join(ROOT, 'config.json')
    const cur = JSON.parse(fs.readFileSync(file, 'utf8'))
    cur.wakeEnabled = !!on
    fs.writeFileSync(file, JSON.stringify(cur, null, 2) + '\n', 'utf8')
    if (cfg) cfg.wakeEnabled = !!on
    log('唤醒词：' + (on ? '开' : '关'))
    if (rebuildTray) rebuildTray()
    const notify = () => {
      if (win && !win.isDestroyed()) win.webContents.send('dspa:wake-enabled', { enabled: !!on, ready: wakeReady })
    }
    if (on && !wakeReady) initWakeModule().then(notify)
    else notify()
  } catch (e) {
    log('切换唤醒词失败：' + String(e?.message || e))
  }
}

async function ensureModules() {
  if (!pipelineMod) {
    const p = await import(pathToFileURL(path.join(ROOT, 'src', 'pipeline.mjs')).href)
    pipelineMod = p
  }
  if (!memoryMod) {
    memoryMod = await import(pathToFileURL(path.join(ROOT, 'src', 'memory.mjs')).href)
  }
  if (!cfg) {
    const c = await import(pathToFileURL(path.join(ROOT, 'src', 'config.mjs')).href)
    cfg = c.loadConfig()
  }
}

async function runWavPipeline(wavPath, opts = {}) {
  const t0 = Date.now()
  const turnId = opts.turnId || 0
  const onStage = (s) => {
    if (win && !win.isDestroyed()) win.webContents.send('dspa:stage', { ...s, turnId })
  }
  const onAudio = (a) => {
    if (win && !win.isDestroyed()) win.webContents.send('dspa:audio', { ...a, turnId })
  }
  const onAudioEnd = (d) => {
    if (win && !win.isDestroyed()) win.webContents.send('dspa:audio-end', { ...d, turnId })
  }
  const res = await pipelineMod.runTurn({
    wavPath,
    cfg,
    onStage,
    onAudio,
    onAudioEnd,
    turnId,
    lazyTts: true,
    textPrefix: opts.prefix || '',
    forceComplete: !!(opts.force || opts.manual),
    skipIntent: !!opts.manual,
    silent: !!opts.silent,
  })
  res.turnId = turnId
  log(
    `pipeline done in ${Date.now() - t0}ms ok=${res.ok}${res.incomplete ? ' incomplete' : ''}${res.dismissed ? ' dismissed' : ''} clean="${res.clean || res.raw || ''}" reply="${res.reply || ''}" ${JSON.stringify(res.timings || {})}`,
  )
  return res
}

async function runTextPipeline(text, opts = {}) {
  const t0 = Date.now()
  const turnId = opts.turnId || 0
  const onStage = (s) => {
    if (win && !win.isDestroyed()) win.webContents.send('dspa:stage', { ...s, turnId })
  }
  const onAudio = (a) => {
    if (win && !win.isDestroyed()) win.webContents.send('dspa:audio', { ...a, turnId })
  }
  const onAudioEnd = (d) => {
    if (win && !win.isDestroyed()) win.webContents.send('dspa:audio-end', { ...d, turnId })
  }
  const res = await pipelineMod.runTurn({
    textOnly: String(text || '').trim(),
    cfg,
    onStage,
    onAudio,
    onAudioEnd,
    turnId,
    lazyTts: true,
    forceComplete: true,
    silent: !!opts.silent,
  })
  res.turnId = turnId
  log(`pipeline(text) done in ${Date.now() - t0}ms ok=${res.ok}${res.dismissed ? ' dismissed' : ''} clean="${res.clean || res.raw || ''}" reply="${res.reply || ''}"`)
  return res
}

ipcMain.handle('dspa:tts-cancel', async (_e, payload) => {
  try {
    await ensureModules()
    const id = Number(payload && payload.turnId) || 0
    const ok = !!(pipelineMod && pipelineMod.cancelLazyTts && pipelineMod.cancelLazyTts(id))
    if (ok) log(`TTS 懒分段取消 turn=${id}`)
    return { ok }
  } catch (e) {
    return { ok: false, error: String(e?.message || e) }
  }
})

ipcMain.handle('dspa:info', async () => {
  await ensureModules()
  let mem = null
  try {
    mem = await memoryMod.memoryStats(cfg)
  } catch (e) {
    mem = { error: String(e?.message || e) }
  }
  return {
    app: APP_NAME,
    dock,
    hotkey: actualHotkey || cfg.hotkey,
    configuredHotkey: cfg.hotkey,
    manualHotkey: actualManualHotkey || 'Alt+Z',
    silentHotkey: actualSilentHotkey || 'Alt+C',
    volume: Number.isFinite(Number(cfg.volume)) ? Math.max(0, Math.min(100, Math.round(Number(cfg.volume)))) : 100,
    uiSize,
    assistantName: (cfg && cfg.assistantName) || '助手',
    stopHotkey: '',
    aliasHotkey: '',
    relistenHotkey: '',
    sendNowHotkey: '',
    bargeIn: cfg.bargeInEnabled !== false,
    followUpListen: cfg.followUpListen !== false,
    probeAsrOff: String(cfg.probeAsr || '').toLowerCase() === 'off',
    version: APP_VERSION,
    memory: mem,
    selftestAudio: !!selftestAudio,
    uiDemo: !!uiDemo,
    selftestMic,
    selftestVad: !!selftestVad,
    selftestVadBase64: selftestVad && fs.existsSync(selftestVad) ? fs.readFileSync(selftestVad).toString('base64') : '',
    selftestWake: !!selftestWake,
    selftestWakeBase64: selftestWake && fs.existsSync(selftestWake) ? fs.readFileSync(selftestWake).toString('base64') : '',
    wakeEnabled: cfg.wakeEnabled !== false,
    wakeReady,
    wakeWords: [String((cfg && cfg.assistantName) || '助手').trim() || '助手'],
    wakeSuppressed: !!wakeSuppressed,
    wakeGuardReason: wakeGuardReason || '',
    wakePauseOnFullscreen: !!(cfg && cfg.wakePauseOnFullscreen === true),
    wakeDebug: process.env.DHV_WAKE_DEBUG === '1',
    enrollSelftest: selftestEnroll
      ? selftestEnroll
          .split(',')
          .map((s) => s.trim())
          .filter((f) => f && fs.existsSync(f))
          .map((f) => fs.readFileSync(f).toString('base64'))
      : [],
    noAec: process.env.DHV_TEST_NO_AEC === '1',
    voice: cfg.voice,
    backends: { asr: cfg.asrBackend, brain: cfg.brainBackend, tts: cfg.ttsBackend },
  }
})

const SPEAK_PORT = Number(process.env.DHV_SPEAK_PORT || 7791)
function speakableText(raw) {
  let s = String(raw || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/[^\s)）\]】>，。；、]+/gi, '（链接在屏幕上）')
    .replace(/\bwww\.[^\s)）\]】>，。；、]+/gi, '（链接在屏幕上）')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/[*_#>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const max = Number((cfg && cfg.speakMaxChars) ?? 300)
  const len = s.replace(/\s+/g, '').length
  if (max > 0 && len > max) {
    let cut = s.slice(0, Math.ceil(max * 1.25))
    const ends = [...cut.matchAll(/[。！？!?；;\n]/g)]
    if (ends.length) {
      const pos = ends[ends.length - 1].index + 1
      cut = pos >= max * 0.5 ? cut.slice(0, pos) : cut.replace(/[，,、；;\s]+$/, '') + '。'
    } else {
      const comma = Math.max(cut.lastIndexOf('，'), cut.lastIndexOf(','), cut.lastIndexOf('、'))
      cut = comma >= max * 0.5 ? cut.slice(0, comma) + '。' : cut.trim() + '。'
    }
    s = cut.replace(/[。！？!?；;]+$/, '') + '。后面看屏幕。'
    log('DSH 朗读过长截短：' + len + ' 字 → ' + s.length + ' 字')
  }
  return s
}
let speakServer = null
async function synthForSpeak(text) {
  await ensureModules()
  let buf = null
  let who = ''
  if (cfg.ttsBackend === 'local') {
    const lm = await import(pathToFileURL(path.join(ROOT, 'src', 'local-tts.mjs')).href)
    buf = await lm.synthesizeLocal(text, { cfg })
    who = '本地 F5'
  } else if (cfg.ttsBackend === 'edge') {
    const em = await import(pathToFileURL(path.join(ROOT, 'src', 'edge-tts.mjs')).href)
    buf = await em.synthesizeEdge(text, { cfg })
    who = 'Edge ' + (cfg.edgeVoice || 'zh-CN-XiaoxiaoNeural')
  } else if (cfg.ttsProvider === 'deepseek') {
    const ds = await import(pathToFileURL(path.join(ROOT, 'src', 'deepseek-tts.mjs')).href)
    buf = await ds.deepseekSynthesize(text, { cfg })
    who = 'DeepSeek ' + (cfg.ttsCloudVoice || 'stella')
  } else {
    const qm = await import(pathToFileURL(path.join(ROOT, 'src', 'qwen.mjs')).href)
    buf = await qm.synthesize(text, { cfg })
    who = '云端 ' + cfg.voice
  }
  return { buf, who }
}
function startSpeakServer() {
  if (speakServer) return
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
  speakServer = http.createServer((req, res) => {
    const send = (code, obj) => {
      try { res.writeHead(code, { ...cors, 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)) } catch {}
    }
    if (req.method === 'OPTIONS') { try { res.writeHead(204, cors); res.end() } catch {}; return }
    if (req.method === 'GET' && (req.url === '/health' || req.url === '/')) return send(200, { ok: true, app: 'DHV', port: SPEAK_PORT })
    if (req.method !== 'POST' || !String(req.url || '').startsWith('/speak')) return send(404, { ok: false, error: 'not found' })
    let body = ''
    let n = 0
    req.on('data', (c) => { n += c.length; if (n > 512 * 1024) { try { req.destroy() } catch {}; return } body += c })
    req.on('end', async () => {
      try {
        const j = JSON.parse(body || '{}')
        let text = String(j.text || '').trim()
        if (!text) return send(400, { ok: false, error: 'no text' })
        if (text.length > 6000) text = text.slice(0, 6000)
        const before = text.length
        text = speakableText(text)
        if (!text) return send(400, { ok: false, error: 'no speakable text' })
        if (text.length !== before) log('DSH 朗读净化：' + before + ' 字 → ' + text.length + ' 字（去链接/截长）')
        if (!win || win.isDestroyed()) throw new Error('DHV 窗口不在')

        if (!win.isVisible()) win.show()
        if (win.isMinimized()) win.restore()
        win.webContents.send('dspa:speak-preparing', { text: text.slice(0, 200) })
        log('DSH 朗读准备中：' + text.slice(0, 40).replace(/\n/g, ' '))
        const { buf, who } = await synthForSpeak(text)
        win.webContents.send('dspa:speak-external', { text, audioBase64: buf.toString('base64'), voice: who })
        log('DSH 朗读：' + who + ' · ' + text.slice(0, 40).replace(/\n/g, ' '))
        send(200, { ok: true, voice: who, chars: text.length })
        send(200, { ok: true, voice: who, chars: text.length })
      } catch (e) {
        log('DSH 朗读失败：' + String(e?.message || e))
        try { if (win && !win.isDestroyed()) win.webContents.send('dspa:speak-error', { error: String(e?.message || e) }) } catch {}
        send(500, { ok: false, error: String(e?.message || e) })
      }
    })
  })
  speakServer.on('error', (e) => {
    log('朗读接口监听失败：' + String(e?.message || e))
    if (String(e?.code || '') === 'EADDRINUSE') speakServer = null
  })
  speakServer.listen(SPEAK_PORT, '127.0.0.1', () => log('朗读接口就绪：http://127.0.0.1:' + SPEAK_PORT + '/speak'))
}

ipcMain.handle('dspa:preview', async () => {
  await ensureModules()
  try {
    const text = '在的，你说吧。'
    let buf = null
    let who = ''
    if (cfg.ttsBackend === 'local') {
      const m = await import(pathToFileURL(path.join(ROOT, 'src', 'local-tts.mjs')).href)
      buf = await m.synthesizeLocal(text, { cfg })
      who = '本地 F5'
    } else if (cfg.ttsBackend === 'edge') {
      const m = await import(pathToFileURL(path.join(ROOT, 'src', 'edge-tts.mjs')).href)
      buf = await m.synthesizeEdge(text, { cfg })
      who = 'Edge ' + (cfg.edgeVoice || 'zh-CN-XiaoxiaoNeural')
    } else if (cfg.ttsProvider === 'deepseek') {
      const ds = await import(pathToFileURL(path.join(ROOT, 'src', 'deepseek-tts.mjs')).href)
      buf = await ds.deepseekSynthesize(text, { cfg })
      who = 'DeepSeek ' + (cfg.ttsCloudVoice || 'stella')
    } else {
      const q = await import(pathToFileURL(path.join(ROOT, 'src', 'qwen.mjs')).href)
      buf = await q.synthesize(text, { cfg })
      who = '云端 ' + cfg.voice
    }
    log('试听当前音色：' + who)
    return { ok: true, text, voice: who, audioBase64: buf.toString('base64') }
  } catch (e) {
    return { ok: false, error: String(e?.message || e) }
  }
})

function wakePreRollB64(sec = 2.8) {
  try {
    if (Date.now() - wakeRingAt > 1500) return ''
    const n = Math.min(wakeRingFilled, Math.round(16000 * sec))
    if (n < 1600) return ''
    const arr = new Float32Array(n)
    for (let i = 0; i < n; i++) arr[i] = wakeRing[(wakeRingPos - n + i + WAKE_RING_N * 2) % WAKE_RING_N]
    return Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength).toString('base64')
  } catch {
    return ''
  }
}
ipcMain.handle('dspa:wake-preroll', () => wakePreRollB64(2.8))

let wakeChimeTimer = null
let wakeChimeAckAt = 0
function playNativeWakeChime() {
  try {
    const wav = path.join(DATA, 'audio', 'wake-chime.wav')
    const b64 = path.join(DATA, 'audio', 'wake-chime.b64')
    if (!fs.existsSync(wav) && fs.existsSync(b64)) {
      try {
        fs.mkdirSync(path.dirname(wav), { recursive: true })
        fs.writeFileSync(wav, Buffer.from(fs.readFileSync(b64, 'utf8').trim(), 'base64'))
        log('唤醒音兜底：wav 缺失，已从 wake-chime.b64 还原')
      } catch {}
    }
    const has = fs.existsSync(wav)
    const beep = '[console]::Beep(1046,120); [console]::Beep(1397,150)'
    const cmd = has
      ? `try { (New-Object Media.SoundPlayer '${wav.replace(/'/g, "''")}').PlaySync() } catch { ${beep} }`
      : beep
    spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', cmd], { windowsHide: true, stdio: 'ignore' })
    log(has ? '唤醒音：主进程兜底播放（渲染层未确认）' : '唤醒音：兜底 wav 缺失，改用系统 Beep')
  } catch (e) {
    log('唤醒音兜底失败：' + String(e?.message || e))
    try { spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', '[console]::Beep(1046,120); [console]::Beep(1397,150)'], { windowsHide: true, stdio: 'ignore' }) } catch {}
  }
}
function armWakeChimeFallback() {
  try {
    if (wakeChimeTimer) clearTimeout(wakeChimeTimer)
  } catch {}
  wakeChimeAckAt = 0

  wakeChimeTimer = setTimeout(() => {
    wakeChimeTimer = null
    if (!wakeChimeAckAt) playNativeWakeChime()
  }, 260)
}
ipcMain.on('dspa:wake-chime-ack', () => {
  wakeChimeAckAt = Date.now()
  if (wakeChimeTimer) {
    clearTimeout(wakeChimeTimer)
    wakeChimeTimer = null
  }
  log('唤醒音：渲染层已确认')
})
ipcMain.on('dspa:wake-chime-fallback', () => {
  if (wakeChimeTimer) {
    clearTimeout(wakeChimeTimer)
    wakeChimeTimer = null
  }
  playNativeWakeChime()
})

ipcMain.on('dspa:wake-audio', (_e, data) => {
  if (!wakeReady || !wakeMod) return
  wakeRingAt = Date.now()
  try {

    const arr = data instanceof Float32Array ? data : Array.isArray(data) ? Float32Array.from(data) : new Float32Array(data || [])

    for (let i = 0; i < arr.length; i++) {
      wakeRing[wakeRingPos] = arr[i]
      wakeRingPos = (wakeRingPos + 1) % WAKE_RING_N
      if (wakeRingFilled < WAKE_RING_N) wakeRingFilled++
    }
    wakeMod.feedWake(arr)
  } catch {}
})

ipcMain.on('dspa:wake-debug-save', () => {
  saveWakeRing('auto')
})

ipcMain.on('dspa:enroll-take', (_e, payload) => {
  try {
    if (!enroll) return
    const { seq, kind, label, wavB64, dur } = payload || {}
    const buf = Buffer.from(String(wavB64 || ''), 'base64')
    const parsed = wavBytesToSamples(buf)
    if (!parsed || !parsed.samples.length) {
      log(`训练样本 #${seq} 解析失败（${buf.length} bytes）`)
      return
    }
    const name = `${String(seq).padStart(2, '0')}-${ENROLL_KIND_LABEL[kind] || 'x'}.wav`
    fs.writeFileSync(path.join(enroll.dir, name), buf)
    enroll.takes.push({ seq, kind, label, samples: parsed.samples })
    log(`训练样本 #${seq} ${label || kind}：${(parsed.samples.length / 16000).toFixed(2)}s（${buf.length} bytes）`)
  } catch (e) {
    log('收训练样本失败：' + String(e?.message || e))
  }
})

ipcMain.on('dspa:enroll-cancel', () => {
  enroll = null
  log('唤醒词训练已取消')
})

ipcMain.on('dspa:enroll-finish', async () => {
  try {
    const takes = enroll?.takes || []
    const result = { ok: false, error: '没有收到样本' }
    if (takes.length >= 2) {
      await ensureModules()
      const prof = wakeMod.buildProfileFromTakes(takes, { nameLabel: (cfg && cfg.assistantName) || '助手' })
      if (prof && prof.ok) {
        const file = path.join(DATA, 'wake-profile.json')
        fs.writeFileSync(file, JSON.stringify(prof, null, 1), 'utf8')
        const rp = wakeMod.reloadProfile()
        log(
          `唤醒词训练完成：模板 ${prof.templates.length} 个，阈值 ${prof.threshold}，LOO=${JSON.stringify(prof.stats.loo)}，负样本=${JSON.stringify(prof.stats.negD)}${prof.stats.warn ? '，注意：' + prof.stats.warn : ''}`,
        )
        result.ok = true
        delete result.error
        result.threshold = prof.threshold
        result.templates = prof.templates.length
        result.stats = prof.stats
        result.profile = rp
        try {
          const vpMod = await import(pathToFileURL(path.join(ROOT, 'src', 'voiceprint.mjs')).href)
          const refs = []
          for (const tk of takes) {
            try {
              const e = vpMod.embedSamples(tk.samples)
              if (e) refs.push(e)
            } catch {}
          }
          if (refs.length) {
            let oldRefs = []
            try {
              const cur = JSON.parse(fs.readFileSync(path.join(DATA, 'voiceprint.json'), 'utf8'))
              if (cur && Array.isArray(cur.embeddings)) oldRefs = cur.embeddings
            } catch {}
            const merged = [...refs, ...oldRefs].slice(0, 80)
            const vst = vpMod.saveVoiceprint(merged, { threshold: 0.32 })
            result.voiceprint = { ok: true, count: vst.count, threshold: vst.threshold }
            log('声纹录入完成：新增 ' + refs.length + ' 个，合并后 ' + vst.count + ' 个参考向量（来自本次唤醒训练）')
          } else {
            result.voiceprint = { ok: false, error: '训练样本太短，未生成声纹' }
            log('声纹录入跳过：本次训练样本都太短')
          }
        } catch (e) {
          result.voiceprint = { ok: false, error: String(e?.message || e) }
          log('声纹录入失败（不影响唤醒训练）：' + String(e?.message || e))
        }
      } else result.error = (prof && prof.error) || '建档案失败'
    }
    enroll = null
    if (win && !win.isDestroyed()) win.webContents.send('dspa:enroll-result', result)
  } catch (e) {
    log('唤醒词训练失败：' + String(e?.stack || e?.message || e))
    enroll = null
    if (win && !win.isDestroyed()) win.webContents.send('dspa:enroll-result', { ok: false, error: String(e?.message || e) })
  }
})

ipcMain.on('dspa:mode', (_e, mode) => setMode(mode))

ipcMain.on('dspa:banner-height', (_e, h) => {
  try {
    const v = Math.max(100, Math.min(320, Math.round(Number(h) || 100)))
    bannerH = v
  } catch {}
})
ipcMain.on('dspa:open-logs', () => shell.openPath(LOG_DIR))
ipcMain.on('dspa:open-data', () => shell.openPath(DATA))
app.on('will-quit', () => {
  try {
    if (TURN_TS.proc) TURN_TS.proc.kill()
  } catch {}
  try {
    if (fgWatchProc) fgWatchProc.kill()
  } catch {}
})

ipcMain.on('dspa:quit', () => { quitting = true; app.quit() })
ipcMain.on('dspa:hide', () => { if (win && !quitting) win.hide() })

ipcMain.on('dspa:summon', () => {
  try {
    if (!win || win.isDestroyed()) return
    if (!win.isVisible()) {
      summonPendingShow = true
      placeWindow(currentMode === 'active' ? 'active' : 'idle')
      win.showInactive()
      win.setAlwaysOnTop(true, 'screen-saver')

      setTimeout(() => {
        summonPendingShow = false
        try {
          if (win && !win.isDestroyed()) win.webContents.send('dspa:shown')
        } catch {}
      }, 180)
    } else {

      try {
        win.webContents.send('dspa:shown')
      } catch {}
    }
  } catch {}
})
ipcMain.on('dhv:open-settings', () => openSettings())

ipcMain.handle('dhv:get-settings', async () => {
  const t0 = Date.now()
  try {
    const r = await settingsPayload({ deep: false })
    const ms = Date.now() - t0
    if (ms > 40) log(`getSettings ${ms}ms（dshCache=${dshCache.at ? Math.round((Date.now() - dshCache.at) / 1000) + 's前' : '无'}）`)
    return r
  } catch (e) {
    return { error: String(e?.message || e) }
  }
})
ipcMain.handle('dhv:save-settings', async (_e, patch) => {
  try {
    await ensureModules()
    const r = applySettingsPatch(patch || {})
    if (!r.ok) return r
    return { ok: true }
  } catch (e) {
    log('保存设置失败：' + String(e?.stack || e))
    return { ok: false, error: String(e?.message || e) }
  }
})
ipcMain.handle('dhv:finish-onboarding', async (_e, patch) => {
  try {
    await ensureModules()
    const r = applySettingsPatch(patch || {})
    if (!r.ok) return r
    writeConfigPatch({ dhvOnboarded: true })
    forceSetup = false
    log('首次引导完成 → 设置窗缩进任务栏；小界面会先露 2.6 秒再隐藏（之后喊他/热键才出现）')
    showOverlay()
    setTimeout(() => {
      try {
        if (win && !win.isDestroyed() && win.isVisible() && currentMode === 'idle') win.hide()
      } catch {}
    }, 2600)
    try {
      if (mainWin && !mainWin.isDestroyed()) {
        mainWin.setSkipTaskbar(false)
        if (mainWin.isMaximized()) mainWin.unmaximize()
        mainWin.minimize()
      }
    } catch {}
    return { ok: true }
  } catch (e) {
    log('完成引导失败：' + String(e?.stack || e))
    return { ok: false, error: String(e?.message || e) }
  }
})
ipcMain.handle('dhv:test-voice', async () => {
  try {
    triggerPreview()
    return { ok: true }
  } catch (e) {
    return { ok: false, error: String(e?.message || e) }
  }
})
ipcMain.handle('dhv:test-dsh', async () => {
  try {
    const r = await dshCheck(true)
    return { ok: !!r.ok, base: r.base || '', sessionId: r.sessionId || '', error: r.error || '' }
  } catch (e) {
    return { ok: false, error: String(e?.message || e) }
  }
})
ipcMain.handle('dhv:list-dsh-sessions', async () => {
  try {
    await ensureModules()
    const m = await import(pathToFileURL(path.join(ROOT, 'src', 'dsh.mjs')).href)
    const r = await m.listDshSessions()
    if (r.ok) dshCache = { ok: true, base: r.base || '', sessionId: r.sessionId || '', error: '', at: Date.now() }
    return r
  } catch (e) {
    return { ok: false, error: String(e?.message || e), sessions: [] }
  }
})

ipcMain.handle('dhv:verify-barge', async (_e, payload) => {

  const t0 = Date.now()
  let file = ''
  try {
    const b64 = String(payload?.samplesB64 || '')
    if (!b64) return { ok: false, text: '', ms: 0 }
    const buf = Buffer.from(b64, 'base64')
    const n = Math.floor(buf.length / 4)
    if (n < 800) return { ok: false, text: '', ms: Date.now() - t0 }
    const samples = new Float32Array(n)
    for (let i = 0; i < n; i++) samples[i] = buf.readFloatLE(i * 4)
    fs.mkdirSync(TMP_DIR, { recursive: true })
    file = path.join(TMP_DIR, `barge-${Date.now()}.wav`)
    fs.writeFileSync(file, samplesToWav16(samples))
    const c = { ...cfg, ...readConfigFile() }
    const cr = await import(pathToFileURL(path.join(ROOT, 'src', 'cloud-asr.mjs')).href)
    const text = await cr.cloudTranscribe(file, { context: '', hotwords: [], cfg: c })
    const out = String(text || '').trim()
    log(`[barge] 人声复核 ${Date.now() - t0}ms text="${out.slice(0, 50)}"`)
    return { ok: true, text: out, ms: Date.now() - t0 }
  } catch (e) {
    log('[barge] 人声复核失败：' + String(e?.message || e))
    return { ok: false, text: '', error: String(e?.message || e), ms: Date.now() - t0 }
  } finally {
    try { if (file) fs.rmSync(file, { force: true }) } catch {}
  }
})

ipcMain.handle('dhv:test-asr', async (_e, payload) => {
  const ts = Date.now()
  let webm = ''
  let wav = ''
  try {
    await ensureModules()
    const b64 = String(payload?.audioBase64 || '')
    if (!b64) return { ok: false, error: '没收到录音（麦克风没录到？）' }
    fs.mkdirSync(TMP_DIR, { recursive: true })
    webm = path.join(TMP_DIR, `asr-test-${ts}.webm`)
    wav = path.join(TMP_DIR, `asr-test-${ts}.wav`)
    fs.writeFileSync(webm, Buffer.from(b64.replace(/^data:[^,]+,/, ''), 'base64'))
    await convertToWav(webm, wav)
    const c = { ...cfg, ...readConfigFile() }
    let text = ''
    let used = ''
    if (String(c.asrBackend || 'local') === 'local') {
      const m = await import(pathToFileURL(path.join(ROOT, 'src', 'local-asr.mjs')).href)
      let ready = false
      try {
        const h = await m.asrHealth(c)
        ready = !!h?.ready
      } catch {}
      if (!ready) {
        const r = await m.ensureLocalAsr({ ...c, localAsr: { ...(c.localAsr || {}), startTimeoutMs: 30000 } })
        if (!r.ok) throw new Error('本地 ASR 没就绪：' + String(r.error || '').slice(0, 120))
      }
      const r = await m.transcribeLocal(wav, { context: '', cfg: c })
      text = r.text || ''
      used = 'local'
    } else {
      const cr = await import(pathToFileURL(path.join(ROOT, 'src', 'cloud-asr.mjs')).href)
      const prov = cr.asrProviderOf(c)
      text = await cr.cloudTranscribe(wav, { context: '', hotwords: [], cfg: c })
      used = 'cloud-' + prov
    }
    return { ok: !!String(text || '').trim(), text: String(text || '').trim(), used, ms: Date.now() - ts }
  } catch (e) {
    return { ok: false, error: String(e?.message || e), ms: Date.now() - ts }
  } finally {
    try {
      if (webm) fs.rmSync(webm, { force: true })
    } catch {}
    try {
      if (wav) fs.rmSync(wav, { force: true })
    } catch {}
  }
})

ipcMain.handle('dhv:test-local', async () => {
  try {
    const [asr, tts] = await Promise.all([health(7789), health(7790)])
    return { ok: true, asr, tts }
  } catch (e) {
    return { ok: false, error: String(e?.message || e) }
  }
})
ipcMain.handle('dhv:start-enroll', async () => {
  try {
    startEnroll()
    return { ok: true }
  } catch (e) {
    return { ok: false, error: String(e?.message || e) }
  }
})
ipcMain.handle('dhv:clear-wake-profile', async () => {
  try {
    clearWakeProfile()
    return { ok: true }
  } catch (e) {
    return { ok: false, error: String(e?.message || e) }
  }
})
ipcMain.handle('dhv:open-data', async () => {
  try {
    await shell.openPath(DATA)
    return true
  } catch {
    return false
  }
})
ipcMain.handle('dhv:open-logs', async () => {
  try {
    await shell.openPath(LOG_DIR)
    return true
  } catch {
    return false
  }
})
ipcMain.handle('dhv:reset-onboarding', async () => {
  try {
    forceSetup = true
    dshCache.at = 0
    try {
      if (win && !win.isDestroyed() && win.isVisible()) win.hide()
    } catch {}
    const w = createMainWindow()
    w.setSkipTaskbar(false)
    if (w.isMinimized()) w.restore()
    w.show()
    w.focus()
    w.reload()
    log('重新运行首次引导（小界面先收起）')
    return { ok: true }
  } catch (e) {
    return { ok: false, error: String(e?.message || e) }
  }
})
ipcMain.on('dhv:win-min', () => {
  try {
    if (mainWin && !mainWin.isDestroyed()) mainWin.minimize()
  } catch {}
})
ipcMain.on('dhv:win-max', () => {
  try {
    if (!mainWin || mainWin.isDestroyed()) return
    if (mainWin.isMaximized()) mainWin.unmaximize()
    else mainWin.maximize()
  } catch {}
})
ipcMain.on('dhv:win-close', () => {

  try {
    if (win && !win.isDestroyed() && win.isVisible()) win.hide()
    if (mainWin && !mainWin.isDestroyed()) {
      mainWin.hide()
      log('设置窗关闭 → 收进托盘，DHV 继续运行（要退出：托盘 → 退出 DHV）')
    }
  } catch (e) { log('设置窗关闭处理失败：' + String(e?.message || e)) }
})
ipcMain.handle('dhv:copy-text', async (_e, text) => {
  try {
    clipboard.writeText(String(text || ''))
    return { ok: true }
  } catch (e) { return { ok: false, error: String(e?.message || e) } }
})

ipcMain.on('dhv:quit', () => {
  quitting = true
  app.quit()
})

function cmpVersion(a, b) {
  const pa = String(a || '').replace(/^v/i, '').split(/[.+-]/).map((x) => parseInt(x, 10) || 0)
  const pb = String(b || '').replace(/^v/i, '').split(/[.+-]/).map((x) => parseInt(x, 10) || 0)
  const n = Math.max(pa.length, pb.length)
  for (let i = 0; i < n; i++) {
    const x = pa[i] || 0
    const y = pb[i] || 0
    if (x !== y) return x > y ? 1 : -1
  }
  return 0
}
ipcMain.handle('dhv:check-update', async () => {
  const cur = APP_VERSION
  const repo = String((cfg && cfg.updateRepo) || 'PolarisZMA/dhv').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/^\/+|\/+$/g, '')
  const headers = { 'User-Agent': 'DHV/' + cur, Accept: 'application/vnd.github+json' }
  const base = `https://github.com/${repo}`
  try {
    const r = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, { headers, signal: AbortSignal.timeout(12000) })
    if (r.status === 404) {

      try {
        const tr = await fetch(`https://api.github.com/repos/${repo}/tags?per_page=1`, { headers, signal: AbortSignal.timeout(8000) })
        if (tr.ok) {
          const tags = await tr.json()
          const tag = tags && tags[0] && tags[0].name ? String(tags[0].name) : ''
          if (tag) {
            const latest = tag.replace(/^v/i, '')
            const hasUpdate = cmpVersion(latest, cur) > 0
            return { ok: true, current: cur, latest, hasUpdate, url: base + '/releases', publishedAt: '', notes: '', repo, source: 'tag' }
          }
        }
      } catch {}
      return { ok: false, current: cur, repo, error: 'GitHub 上还没找到发布版本（仓库或 Release 还没建）' }
    }
    if (!r.ok) return { ok: false, current: cur, repo, error: 'GitHub 返回 ' + r.status }
    const j = await r.json()
    const latest = String(j.tag_name || j.name || '').replace(/^v/i, '').trim()
    if (!latest) return { ok: false, current: cur, repo, error: 'Release 里没有版本号' }
    const hasUpdate = cmpVersion(latest, cur) > 0
    log(`检测更新：当前 v${cur}，GitHub 最新 v${latest}，${hasUpdate ? '有新版本' : '已是最新'}`)
    return { ok: true, current: cur, latest, hasUpdate, url: j.html_url || base + '/releases', publishedAt: j.published_at || '', notes: String(j.body || '').slice(0, 1200), name: j.name || '', repo }
  } catch (e) {
    log('检测更新失败：' + String(e?.message || e))
    return { ok: false, current: cur, repo, error: '联网检测失败：' + String(e?.message || e) }
  }
})
ipcMain.handle('dhv:open-external', async (_e, url) => {
  try {
    const u = String(url || '')
    if (!/^https:\/\/(github\.com|api\.github\.com)\//i.test(u)) return { ok: false, error: '只允许打开 GitHub 链接' }
    await shell.openExternal(u)
    return { ok: true }
  } catch (e) {
    return { ok: false, error: String(e?.message || e) }
  }
})
ipcMain.handle('dhv:save-voice-sample', async (_e, payload) => {
  try {
    const b64 = String(payload?.dataBase64 || '').replace(/^data:[^,]+,/, '')
    if (!b64) return { ok: false, error: '没收到音频' }
    const buf = Buffer.from(b64, 'base64')
    if (!buf.length) return { ok: false, error: '音频是空的' }
    if (buf.length > 20 * 1024 * 1024) return { ok: false, error: '样本超过 20MB，换一段短一点的' }
    const dir = path.join(DATA, 'voice-samples')
    fs.mkdirSync(dir, { recursive: true })
    const raw = path.basename(String(payload?.name || 'voice-sample.wav')).replace(/[^\w.\-\u4e00-\u9fa5]+/g, '_').slice(0, 80) || 'voice-sample.wav'
    const file = path.join(dir, `${Date.now()}-${raw}`)
    fs.writeFileSync(file, buf)
    log(`克隆样本已保存：${file}（${Math.round(buf.length / 1024)}KB）`)
    return { ok: true, path: file, size: buf.length }
  } catch (e) {
    return { ok: false, error: String(e?.message || e) }
  }
})

const TURN_TS_DIR = path.join(ROOT, 'local-lab', 'turn', 'turnsense')
const TURN_TS = { proc: null, starting: null, ready: null, url: '', port: 0 }

function turnSenseCfg() {
  const runtimePy = path.join(ROOT, 'local-lab', 'turn', 'runtime', 'python.exe')
  const venvPy = path.join(ROOT, 'local-lab', 'turn', '.venv', 'Scripts', 'python.exe')
  return {
    enabled: cfg.turnSenseEnabled !== false,
    port: Number(cfg.turnSensePort || 7792),

    py: cfg.turnSensePython || (fs.existsSync(runtimePy) ? runtimePy : fs.existsSync(venvPy) ? venvPy : 'python'),
    model: cfg.turnSenseModel || path.join(TURN_TS_DIR, 'models', 'model_int8.onnx'),
    script: path.join(TURN_TS_DIR, 'ts_server.py'),
  }
}

async function ensureTurnSense() {
  const c = turnSenseCfg()
  if (!c.enabled) return null
  if (TURN_TS.ready) return TURN_TS.ready
  if (TURN_TS.ready === false) return null
  if (TURN_TS.starting) return TURN_TS.starting
  if ((c.py !== 'python' && !fs.existsSync(c.py)) || !fs.existsSync(c.script) || !fs.existsSync(c.model)) {
    log('TurnSense: 缺少 Python 或模型，退回规则判断（README 里写了怎么启用）')
    TURN_TS.ready = false
    return null
  }
  TURN_TS.starting = (async () => {
    try {
      const proc = spawn(c.py, [c.script, '--port', String(c.port), '--model', c.model], {
        cwd: TURN_TS_DIR,
        windowsHide: true,
        stdio: ['ignore', 'ignore', 'ignore'],
      })
      TURN_TS.proc = proc
      TURN_TS.port = c.port
      proc.on('exit', () => {
        if (TURN_TS.proc === proc) {
          TURN_TS.proc = null
          TURN_TS.ready = null
          TURN_TS.url = ''
        }
      })
      proc.on('error', (e) => log('TurnSense spawn 失败：' + String(e?.message || e)))
      const url = `http://127.0.0.1:${c.port}`
      for (let i = 0; i < 40; i++) {
        await new Promise((r) => setTimeout(r, 150))
        try {
          const r = await fetch(url + '/health')
          if (r.ok) {
            const j = await r.json()
            if (j && j.ready) {
              TURN_TS.url = url
              TURN_TS.ready = url
              log(`TurnSense 就绪（${j.loadMs}ms，端口 ${c.port}）`)
              return url
            }
          }
        } catch {}
      }
      log('TurnSense: 等待就绪超时，退回规则判断')
      TURN_TS.ready = false
      return null
    } catch (e) {
      log('TurnSense 启动失败：' + String(e?.message || e))
      TURN_TS.ready = false
      return null
    } finally {
      TURN_TS.starting = null
    }
  })()
  return TURN_TS.starting
}

async function turnSenseCheck(samples) {
  try {
    const url = await ensureTurnSense()
    if (!url) return null
    const buf = Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength)
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 1500)
    const t = Date.now()
    const r = await fetch(url + '/turn', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: buf, signal: ctrl.signal })
    clearTimeout(timer)
    if (!r.ok) return null
    const j = await r.json()
    if (!j || !j.ok) return null
    return { label: j.label, probs: j.probs, ms: j.ms ?? Date.now() - t, dur: j.dur }
  } catch (e) {
    if (!TURN_TS.warned) {
      TURN_TS.warned = true
      log('TurnSense 推理失败（后续静默，退回规则）：' + String(e?.message || e))
    }
    return null
  }
}

ipcMain.handle('dspa:probe', async (_e, payload) => {
  const started = Date.now()
  try {
    const b64 = String(payload?.b64 || '')
    if (!b64) return { ok: false, error: '没有音频' }
    const buf = Buffer.from(b64, 'base64')
    const n = Math.floor(buf.length / 4)
    if (n < 1600) return { ok: false, error: '太短' }
    const samples = new Float32Array(n)
    for (let i = 0; i < n; i++) samples[i] = buf.readFloatLE(i * 4)
    const probeMode = String(cfg.probeAsr || '').toLowerCase()
    if (probeMode === 'off' || probeMode === 'ts' || probeMode === 'none') {
      const durS = n / 16000
      const ts = await turnSenseCheck(samples).catch(() => null)
      const tsTxt = ts ? `${ts.label}(${ts.label === 'complete' ? ts.probs.complete : ts.label === 'incomplete' ? ts.probs.incomplete : ts.probs.invalid})` : '-'
      log(`probe TS-only ${Date.now() - started}ms dur=${durS.toFixed(2)}s turn=${tsTxt}`)
      return { ok: true, tsOnly: true, raw: '', intent: 'normal', turn: ts, dur: durS, ms: Date.now() - started }
    }
    const file = path.join(TMP_DIR, `probe-${Date.now()}.wav`)
    fs.writeFileSync(file, samplesToWav16(samples))

    const tsPromise = turnSenseCheck(samples).catch(() => null)
    let raw = ''
    let src = 'cloud'

    if (cfg.asrBackend === 'local' || cfg.probeAsr === 'local') {
      try {
        const m = await import(pathToFileURL(path.join(ROOT, 'src', 'local-asr.mjs')).href)
        let ready = false
        try {
          ready = !!(await m.asrHealth(cfg))?.ready
        } catch {}
        if (!ready) ready = !!(await m.ensureLocalAsr(cfg, { log: false }))?.ok
        if (ready) {
          const r = await m.transcribeLocal(file, { cfg })
          raw = r.text || ''
          src = 'local'
        } else {
          log('probe：本地 ASR 没就绪，回退云端')
        }
      } catch (e) {
        log('probe：本地 ASR 失败，回退云端：' + String(e?.message || e))
      }
    }
    if (src !== 'local') {
      const q = await import(pathToFileURL(path.join(ROOT, 'src', 'qwen.mjs')).href)
      raw = await q.transcribe(file, { cfg })
    }
    try {
      fs.rmSync(file, { force: true })
    } catch {}
    const prefix = String(payload?.prefix || '')
      .trim()
      .replace(/[，,。.!?！？\s]+$/g, '')
    raw = String(raw || '').trim()
    if (prefix && raw) raw = prefix + '，' + raw
    else if (prefix && !raw) raw = prefix
    const ti = await import(pathToFileURL(path.join(ROOT, 'src', 'turn-intent.mjs')).href)
    const intent = ti.classifyTurnText(raw)
    const ts = await tsPromise
    const durS = n / 16000
    const tsTxt = ts ? `${ts.label}(${ts.label === 'complete' ? ts.probs.complete : ts.label === 'incomplete' ? ts.probs.incomplete : ts.probs.invalid})` : '-'
    log(`probe ASR ${Date.now() - started}ms dur=${durS.toFixed(2)}s src=${src} raw="${raw}" rule=${intent} turn=${tsTxt}`)
    return { ok: true, raw, intent, turn: ts, dur: durS, ms: Date.now() - started }
  } catch (e) {
    log('probe failed: ' + String(e?.message || e))
    return { ok: false, error: String(e?.message || e) }
  }
})

ipcMain.handle('dspa:turn', async (_e, payload) => {
  await ensureModules()
  const started = Date.now()
  try {

    if (payload && payload.prefixOnly) {
      const text = String(payload.prefix || '').trim()
      log(`turn(prefixOnly)${payload?.silent ? ' [silent]' : ''}: "${text}"`)
      return await runTextPipeline(text, { turnId: payload?.turnId || 0, silent: !!payload?.silent })
    }
    let bytes
    if (payload && payload.audio) bytes = Buffer.from(payload.audio)
    else if (payload instanceof Uint8Array) bytes = Buffer.from(payload)
    else if (payload && payload.buffer) bytes = Buffer.from(payload.buffer)
    else throw new Error('没有收到录音数据')
    const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
    const webm = path.join(TMP_DIR, `rec-${ts}.webm`)
    const wav = path.join(TMP_DIR, `rec-${ts}.wav`)
    fs.writeFileSync(webm, bytes)
    log(`turn: got audio ${bytes.length} bytes (${payload?.mime || 'unknown mime'})`)
    await convertToWav(webm, wav)
    log('turn: converted wav ' + fs.statSync(wav).size + ' bytes in ' + (Date.now() - started) + 'ms')
    const res = await runWavPipeline(wav, { prefix: payload?.prefix || '', force: !!payload?.force, manual: !!payload?.manual, silent: !!payload?.silent, turnId: payload?.turnId || 0 })

    try {
      for (const f of fs.readdirSync(TMP_DIR).sort()) {
        const full = path.join(TMP_DIR, f)
        if (full !== webm && full !== wav && !f.startsWith('last-')) {
          if (Date.now() - fs.statSync(full).mtimeMs > 10 * 60 * 1000) fs.unlinkSync(full)
        }
      }
    } catch {}

    try {
      fs.copyFileSync(wav, path.join(TMP_DIR, 'last-input.wav'))
      fs.copyFileSync(webm, path.join(TMP_DIR, 'last-input.webm'))
    } catch {}
    return res
  } catch (e) {
    log('turn failed: ' + String(e?.stack || e))
    return { ok: false, error: String(e?.message || e) }
  }
})

async function runSelfTestAudio() {
  await ensureModules()
  if (!fs.existsSync(selftestAudio)) {
    log('selftest: audio not found ' + selftestAudio)
    return
  }
  try {
    log('selftest: start with ' + selftestAudio)
    let wavPath = selftestAudio
    if (!/\.wav$/i.test(wavPath)) {
      const wav = path.join(TMP_DIR, 'selftest.wav')
      await convertToWav(wavPath, wav)
      wavPath = wav
    }
    const res = await runWavPipeline(wavPath)
    if (win && !win.isDestroyed()) win.webContents.send('dspa:result', res)

    setTimeout(async () => {
      try {
        if (win && !win.isDestroyed()) {
          const img = await win.webContents.capturePage()
          const shot = path.join(DATA, 'shots', 'selftest-page.png')
          fs.writeFileSync(shot, img.toPNG())
          log('selftest: page captured ' + shot + ' visible=' + win.isVisible() + ' bounds=' + JSON.stringify(win.getBounds()) + ' onTop=' + win.isAlwaysOnTop())
        }
      } catch (e) {
        log('selftest capture failed: ' + String(e?.message || e))
      }
    }, 900)
  } catch (e) {
    log('selftest audio failed: ' + String(e?.stack || e))
    if (win && !win.isDestroyed()) win.webContents.send('dspa:result', { ok: false, error: String(e?.message || e) })
  }
  if (quitAfter > 0) setTimeout(() => { quitting = true; app.quit() }, quitAfter * 1000)
}

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {

    if (isFirstRun()) openSettings()
    else {
      showOverlay()
      openSettings()
    }
  })
  app.whenReady().then(async () => {
    try {
      await ensureModules()
    } catch (e) {
      log('模块加载失败：' + String(e?.stack || e))
    }
    if (cfg && DOCK_IDS.includes(cfg.dhvDock)) dock = cfg.dhvDock
    startSpeakServer()
  if (cfg && UI_SIZE_IDS.includes(cfg.uiSize)) uiSize = cfg.uiSize
    if (DOCK_IDS.includes(process.env.DHV_TEST_DOCK || '')) dock = process.env.DHV_TEST_DOCK
    if (process.env.DHV_FORCE_ONBOARD === '1') forceSetup = true
    try {
      session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => {
        cb(['media', 'audioCapture', 'microphone', 'speaker-selection'].includes(permission))
      })
      session.defaultSession.setPermissionCheckHandler((_wc, permission) => ['media', 'audioCapture', 'microphone'].includes(permission))
    } catch (e) {
      log('权限处理器失败：' + String(e?.message || e))
    }

    if (cfg.wakeEnabled !== false) await initWakeModule()
    createWindow()

    if (cfg.turnSenseEnabled !== false) setTimeout(() => { ensureTurnSense().catch(() => {}) }, 1200)
    const automation = !!(
      uiDemo || selftestAudio || selftestMic || selftestVad || selftestWake || selftestEnroll || selftestPreview ||
      shotAfter.length || process.env.DHV_NO_MAIN === '1'
    )
    if (!automation || process.env.DHV_SHOW_MAIN === '1') createMainWindow()
    createTray()
    registerHotkeys()
    setTimeout(() => { if (!dshCache.at && !dshRefreshProc) refreshDshCacheBg() }, 1200)

    refreshWakeGuard()
    if (process.env.DHV_TEST_API === '1') {
      setTimeout(async () => {
        try {
          const b64 = fs.readFileSync(path.join(ROOT, 'test', 'fixtures', 'wake-selftest.wav')).toString('base64')
          const js = `(async () => {
            const save = await window.dhv.saveSettings({ ttsProvider: 'bailian', ttsCloudModel: 'qwen-audio-3.1-tts-plus', asrProvider: 'bailian', asrCloudModel: 'qwen-audio-3.1-asr-flash' })
            const [a, b, c] = await Promise.all([
              window.dhv.listDshSessions(),
              window.dhv.testAsr({ audioBase64: ${JSON.stringify(b64)}, mime: 'audio/wav' }),
              window.dhv.getSettings(),
            ])
            return {
              save,
              sessions: (a && a.sessions || []).map((x) => ({ title: x.title, current: x.current, running: x.running })),
              sessionsOk: !!(a && a.ok),
              asr: b,
              firstRun: c && c.firstRun,
              cfg: c && c.config ? { asrBackend: c.config.asrBackend, asrProvider: c.config.asrProvider, asrCloudModel: c.config.asrCloudModel, ttsProvider: c.config.ttsProvider, ttsCloudModel: c.config.ttsCloudModel, hasApiKey: c.config.hasApiKey, hasAsrApiKey: c.config.hasAsrApiKey, hasTtsApiKey: c.config.hasTtsApiKey, dock: c.config.dhvDock } : null,
              dsh: c && c.status ? c.status.dsh : null,
            }
          })()`
          const r = await mainWin.webContents.executeJavaScript(js)
          log('TEST_API: ' + JSON.stringify(r).slice(0, 900))
        } catch (e) {
          log('TEST_API failed: ' + String(e?.message || e))
        }
      }, 4500)
    }
    if (process.env.DHV_TEST_HOTKEY_MS) {
      for (const ms of String(process.env.DHV_TEST_HOTKEY_MS).split(',').map((x) => Number(x)).filter((n) => n > 0)) {
        setTimeout(() => {
          try {
            log('TEST_HOTKEY: triggerHotkey @' + ms)
            triggerHotkey()
          } catch (e) {
            log('TEST_HOTKEY failed: ' + String(e?.message || e))
          }
        }, Math.max(300, ms))
      }
    }
    if (process.env.DHV_TEST_MANUAL_MS) {

      for (const ms of String(process.env.DHV_TEST_MANUAL_MS).split(',').map((x) => Number(x)).filter((n) => n > 0)) {
        setTimeout(() => {
          try {
            log('TEST_MANUAL: triggerManual @' + ms)
            triggerManual()
          } catch (e) {
            log('TEST_MANUAL failed: ' + String(e?.message || e))
          }
        }, Math.max(300, ms))
      }
    }
    if (process.env.DHV_TEST_RELISTEN_MS) {
      setTimeout(() => {
        try {
          log('TEST_RELISTEN: triggerRelisten')
          triggerRelisten()
        } catch (e) {
          log('TEST_RELISTEN failed: ' + String(e?.message || e))
        }
      }, Math.max(300, Number(process.env.DHV_TEST_RELISTEN_MS) || 2000))
    }
    if (process.env.DHV_TEST_SENDNOW_MS) {
      setTimeout(() => {
        try {
          log('TEST_SENDNOW: triggerSendNow')
          triggerSendNow()
        } catch (e) {
          log('TEST_SENDNOW failed: ' + String(e?.message || e))
        }
      }, Math.max(300, Number(process.env.DHV_TEST_SENDNOW_MS) || 2000))
    }
if (process.env.DHV_TEST_CHIME_MS) {
  setTimeout(() => {
    try {
      if (win && !win.isDestroyed()) {
        win.webContents.send('dspa:test-chime')
        armWakeChimeFallback()
      }
    } catch {}
  }, Math.max(500, Number(process.env.DHV_TEST_CHIME_MS) || 2500))
}
if (process.env.DHV_TEST_WIZARD === '1') {
      setTimeout(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
        try {
          const clickSel = async (sel) => {
            const r = await mainWin.webContents.executeJavaScript(
              `(() => { const b = document.querySelector(${JSON.stringify(sel)}); if (!b) return ''; b.click(); return (b.innerText || '').trim(); })()`,
            )
            return r
          }

          let ready = false
          for (let i = 0; i < 24; i++) {
            const has = await mainWin.webContents.executeJavaScript(`!!document.querySelector('[data-action="next-step"]')`).catch(() => false)
            if (has) {
              ready = true
              break
            }
            await sleep(400)
          }
          log('TEST_WIZARD: page ready=' + ready)
          for (let i = 0; i < 10; i++) {
            const t = await clickSel('[data-action="next-step"]')
            if (!t) break
            log('TEST_WIZARD: next-step ' + (i + 1) + ' → ' + t)
            await sleep(560)
          }

          for (let i = 0; i < 12; i++) {
            const hasF = await mainWin.webContents.executeJavaScript(`!!document.querySelector('[data-action="finish"]')`).catch(() => false)
            if (hasF) break
            await sleep(300)
          }
          const f = await clickSel('[data-action="finish"]')
          log('TEST_WIZARD: finish → ' + f)
          await sleep(1800)
          log('TEST_WIZARD done: onboarded=' + readConfigFile().dhvOnboarded + ' overlayVisible=' + (win && win.isVisible()) + ' mainWinMin=' + (mainWin && !mainWin.isDestroyed() ? mainWin.isMinimized() : 'n/a'))
        } catch (e) {
          log('TEST_WIZARD failed: ' + String(e?.message || e))
        }
      }, 2600)
    }

    if (process.env.DHV_TEST_TTS_PANEL === '1') {
      setTimeout(async () => {
        try {
          await mainWin.webContents.executeJavaScript(`(() => { const n = document.querySelector('button[data-action="nav"][data-value="tts"]'); if (n) n.click(); return !!n; })()`)
          await new Promise((res) => setTimeout(res, 900))
          const info = await mainWin.webContents.executeJavaScript(
            `(() => { const b = document.querySelector('[data-action="test-voice"]'); if (b) b.click(); const sel = document.querySelector('[data-select="edgeVoice"]') || document.querySelector('[data-select="voice"]'); return { clicked: !!b, voice: sel ? sel.value : '', cards: document.querySelectorAll('.option-card').length }; })()`,
          )
          await new Promise((res) => setTimeout(res, 6500))
          const resTxt = await mainWin.webContents.executeJavaScript(`(() => { const r = document.querySelector('[data-slot="voice-result"], .test-result, [data-result="voice"]'); return r ? r.textContent.trim() : ''; })()`)
          log('TEST_TTS_PANEL: ' + JSON.stringify({ info, result: resTxt }))
          try {
            const img = await mainWin.webContents.capturePage()
            fs.writeFileSync(path.join(DATA, 'shots', 'settings-tts-edge.png'), img.toPNG())
          } catch {}
        } catch (e) {
          log('TEST_TTS_PANEL failed: ' + String(e?.stack || e))
        }
      }, 4500)
    }

    if (process.env.DHV_TEST_SETTINGS_CLICK) {
      setTimeout(async () => {
        try {
          const val = process.env.DHV_TEST_SETTINGS_CLICK
          await mainWin.webContents.executeJavaScript(`(() => { const n = document.querySelector('button[data-action="nav"][data-value="display"]'); if (n) n.click(); return !!n; })()`)
          await new Promise((res) => setTimeout(res, 700))
          const r = await mainWin.webContents.executeJavaScript(
            `(() => { const b = document.querySelector('button[data-action="set-dock"][data-value=${JSON.stringify(val)}]'); if (!b) return 'no-btn'; b.click(); return b.getAttribute('title') || 'clicked'; })()`,
          )
          await new Promise((res) => setTimeout(res, 1800))
          const c = readConfigFile()
          log('TEST_SETTINGS_CLICK: ' + JSON.stringify({ val, click: r, dock: c.dhvDock, bounds: win && !win.isDestroyed() ? win.getBounds() : null }))
          try {
            const img = await mainWin.webContents.capturePage()
            fs.writeFileSync(path.join(DATA, 'shots', 'settings-dock-' + val + '.png'), img.toPNG())
          } catch {}
        } catch (e) {
          log('TEST_SETTINGS_CLICK failed: ' + String(e?.stack || e))
        }
      }, 4500)
    }

    if (process.env.DHV_TEST_PATCH) {
      setTimeout(() => {
        try {
          const patch = JSON.parse(process.env.DHV_TEST_PATCH)
          const r = applySettingsPatch(patch)
          log('TEST_PATCH: ' + JSON.stringify({ patch, r, dock, bounds: win && !win.isDestroyed() ? win.getBounds() : null }))
        } catch (e) {
          log('TEST_PATCH failed: ' + String(e?.stack || e))
        }
      }, 3600)
    }
    if (process.env.DHV_TEST_STATE === '1') {
      setTimeout(() => {
        try {
          log('TEST_STATE: mainWin min=' + (mainWin ? mainWin.isMinimized() : 'n/a') + ' vis=' + (mainWin ? mainWin.isVisible() : 'n/a') + ' bounds=' + (mainWin ? JSON.stringify(mainWin.getBounds()) : 'n/a') + ' | win vis=' + (win ? win.isVisible() : 'n/a'))
        } catch (e) {
          log('TEST_STATE failed: ' + String(e?.message || e))
        }
      }, 6500)
    }

    if (process.env.DHV_TEST_SNAP === '1') {
      setTimeout(() => {
        try {
          const wa = getWorkArea()
          const b = win.getBounds()
          movingByCode = 0
          win.setBounds({ x: wa.x + 6, y: wa.y + 6, width: b.width, height: b.height })
          setTimeout(() => {
            snapFromUserMove()
            log('TEST_SNAP: dock=' + dock + ' bounds=' + JSON.stringify(win.getBounds()))
          }, 90)
        } catch (e) {
          log('TEST_SNAP 失败：' + String(e?.message || e))
        }
      }, 1600)
    }

    if (process.env.DHV_TEST_FINISH === '1') {
      setTimeout(() => {
        try {
          writeConfigPatch({ dhvOnboarded: true })
          forceSetup = false
          showOverlay()
          if (mainWin && !mainWin.isDestroyed()) {
            mainWin.setSkipTaskbar(false)
            mainWin.minimize()
          }
          log('TEST_FINISH: onboarding 完成 → 小界面显示、设置窗缩到任务栏')
        } catch (e) {
          log('TEST_FINISH 失败：' + String(e?.message || e))
        }
      }, 3200)
    }
    if (process.env.DHV_TEST_CLOSE_MAIN === '1') {
      setTimeout(() => {
        try {
          log('TEST_CLOSE_MAIN: 关闭任务栏里的 DHV（主窗）')
          if (mainWin && !mainWin.isDestroyed()) mainWin.close()
        } catch (e) {
          log('TEST_CLOSE_MAIN 失败：' + String(e?.message || e))
        }
      }, 3800)
    }

    for (const ms of shotMainAfter) {
      setTimeout(async () => {
        try {
          if (!mainWin || mainWin.isDestroyed()) return
          const img = await mainWin.webContents.capturePage()
          const f = path.join(DATA, 'shots', `settings-shot-${ms}.png`)
          fs.writeFileSync(f, img.toPNG())
          log('settings shot saved: ' + f)
        } catch (e) {
          log('settings shot failed: ' + String(e?.message || e))
        }
      }, ms)
    }
    for (const ms of shotAfter) {
      setTimeout(async () => {
        try {
          const img = await win.webContents.capturePage()
          const f = path.join(DATA, 'shots', `ui-shot-${ms}.png`)
          fs.writeFileSync(f, img.toPNG())
          log('shot saved: ' + f)
        } catch (e) {
          log('shot failed: ' + String(e?.message || e))
        }
      }, ms)
    }

    if (process.env.DHV_SKIP_PREWARM !== '1' && (cfg.asrBackend === 'local' || cfg.ttsBackend === 'local' || cfg.wakeVerify === 'local')) setTimeout(() => prewarmLocal(), 300)
    if (selftestMic) {

      setTimeout(() => { quitting = true; app.quit() }, (quitAfter > 0 ? quitAfter : 30) * 1000)
    } else if (selftestVad) {

      setTimeout(() => { quitting = true; app.quit() }, (quitAfter > 0 ? quitAfter : 30) * 1000)
    } else if (selftestAudio) {
      setTimeout(() => runSelfTestAudio(), 1800)
      if (quitAfter <= 0) setTimeout(() => { quitting = true; app.quit() }, 20000)
    } else if (selftestEnroll) {
      setTimeout(() => startEnroll(), 1800)
      setTimeout(() => { quitting = true; app.quit() }, (quitAfter > 0 ? quitAfter : 24) * 1000)
    } else if (selftestWake) {

      setTimeout(() => { quitting = true; app.quit() }, (quitAfter > 0 ? quitAfter : 22) * 1000)
    } else if (selftestPreview) {
      setTimeout(() => triggerPreview(), 1800)
      setTimeout(() => { quitting = true; app.quit() }, (quitAfter > 0 ? quitAfter : 14) * 1000)
    } else if (quitAfter > 0) {

      setTimeout(() => { quitting = true; app.quit() }, quitAfter * 1000)
    }
  })
  app.on('before-quit', () => {
    quitting = true
    if (cfg && (cfg.asrBackend === 'local' || cfg.ttsBackend === 'local' || cfg.wakeVerify === 'local')) stopLocalServices('退出')
  })
  app.on('will-quit', () => { try { globalShortcut.unregisterAll() } catch {} })
  app.on('window-all-closed', () => {

    if (!quitting) {
      quitting = true
      app.quit()
    }
  })
}
