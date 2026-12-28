const { contextBridge, ipcRenderer } = require('electron')

function on(channel, cb) {
  const fn = (_e, payload) => {
    try {
      cb(payload)
    } catch {}
  }
  ipcRenderer.on(channel, fn)
  return () => ipcRenderer.removeListener(channel, fn)
}

contextBridge.exposeInMainWorld('dspa', {
  info: () => ipcRenderer.invoke('dspa:info'),
  preview: () => ipcRenderer.invoke('dspa:preview'),

  wakeAudio: (arr) => ipcRenderer.send('dspa:wake-audio', Array.from(arr)),
  wakeDebugSave: () => ipcRenderer.send('dspa:wake-debug-save'),

  wakeChimeAck: () => ipcRenderer.send('dspa:wake-chime-ack'),
  wakeChimeFallback: () => ipcRenderer.send('dspa:wake-chime-fallback'),
  enrollTake: (payload) => ipcRenderer.send('dspa:enroll-take', payload),
  enrollFinish: () => ipcRenderer.send('dspa:enroll-finish'),
  enrollCancel: () => ipcRenderer.send('dspa:enroll-cancel'),
  turn: (audio, mime, extra) => ipcRenderer.invoke('dspa:turn', { audio, mime, ...(extra || {}) }),
  probe: (b64, prefix) => ipcRenderer.invoke('dspa:probe', { b64, prefix }),
  wakePreRoll: () => ipcRenderer.invoke('dspa:wake-preroll'),
  setMode: (mode) => ipcRenderer.send('dspa:mode', mode),
  bannerHeight: (h) => ipcRenderer.send('dspa:banner-height', h),
  summon: () => ipcRenderer.send('dspa:summon'),
  openLogs: () => ipcRenderer.send('dspa:open-logs'),
  openData: () => ipcRenderer.send('dspa:open-data'),
  openSettings: () => ipcRenderer.send('dhv:open-settings'),
  hide: () => ipcRenderer.send('dspa:hide'),
  quit: () => ipcRenderer.send('dspa:quit'),
  onShown: (cb) => on('dspa:shown', cb),
  onHidden: (cb) => on('dspa:hidden', cb),
  onHotkey: (cb) => on('dspa:hotkey', cb),
  onStopSpeaking: (cb) => on('dspa:stop-speaking', cb),
  onRelisten: (cb) => on('dspa:relisten', cb),
  onSendNow: (cb) => on('dspa:send-now', cb),
  onStage: (cb) => on('dspa:stage', cb),
  onAudio: (cb) => on('dspa:audio', cb),
  onAudioEnd: (cb) => on('dspa:audio-end', cb),
  ttsCancel: (payload) => ipcRenderer.invoke('dspa:tts-cancel', payload || {}),
  onResult: (cb) => on('dspa:result', cb),
  onPreview: (cb) => on('dspa:preview', cb),
  verifyBarge: (payload) => ipcRenderer.invoke('dhv:verify-barge', payload),
  onSpeakPreparing: (cb) => on('dspa:speak-preparing', cb),
  onSpeakExternal: (cb) => on('dspa:speak-external', cb),
  onSpeakError: (cb) => on('dspa:speak-error', cb),
  onWake: (cb) => on('dspa:wake', cb),
  onManual: (cb) => on('dspa:manual', cb),
  onSilent: (cb) => on('dspa:silent', cb),
  onVolume: (cb) => on('dspa:volume', cb),
  onUiSize: (cb) => on('dhv:ui-size', cb),
  onAssistantName: (cb) => on('dhv:assistant-name', cb),
  sendUiRects: (rects) => ipcRenderer.send('dspa:ui-rects', rects),
  onTestChime: (cb) => on('dspa:test-chime', cb),
  onWakeEnabled: (cb) => on('dspa:wake-enabled', cb),
  onWakeGuard: (cb) => on('dspa:wake-guard', cb),
  onEnrollStart: (cb) => on('dspa:enroll-start', cb),
  onEnrollResult: (cb) => on('dspa:enroll-result', cb),
  onDock: (cb) => on('dhv:dock', cb),
  onHotkeyChanged: (cb) => on('dhv:hotkey', cb),
})

contextBridge.exposeInMainWorld('dhv', {
  getSettings: () => ipcRenderer.invoke('dhv:get-settings'),
  saveSettings: (patch) => ipcRenderer.invoke('dhv:save-settings', patch),
  finishOnboarding: (patch) => ipcRenderer.invoke('dhv:finish-onboarding', patch),
  testVoice: () => ipcRenderer.invoke('dhv:test-voice'),
  testDsh: () => ipcRenderer.invoke('dhv:test-dsh'),
  listDshSessions: () => ipcRenderer.invoke('dhv:list-dsh-sessions'),
  testAsr: (payload) => ipcRenderer.invoke('dhv:test-asr', payload),
  testLocal: () => ipcRenderer.invoke('dhv:test-local'),
  startEnroll: () => ipcRenderer.invoke('dhv:start-enroll'),
  clearWakeProfile: () => ipcRenderer.invoke('dhv:clear-wake-profile'),
  openData: () => ipcRenderer.invoke('dhv:open-data'),
  openLogs: () => ipcRenderer.invoke('dhv:open-logs'),
  resetOnboarding: () => ipcRenderer.invoke('dhv:reset-onboarding'),
  winMin: () => ipcRenderer.send('dhv:win-min'),
  winMax: () => ipcRenderer.send('dhv:win-max'),
  winClose: () => ipcRenderer.send('dhv:win-close'),
  checkUpdate: () => ipcRenderer.invoke('dhv:check-update'),
  openExternal: (url) => ipcRenderer.invoke('dhv:open-external', url),
  saveVoiceSample: (payload) => ipcRenderer.invoke('dhv:save-voice-sample', payload),
  copyText: (text) => ipcRenderer.invoke('dhv:copy-text', text),
  quit: () => ipcRenderer.send('dhv:quit'),
})
