import fs from 'node:fs'
import path from 'node:path'
import { DATA_DIR } from './config.mjs'

let cache = null

export function loadHotwords(force = false) {
  if (cache && !force) return cache
  const file = path.join(DATA_DIR, 'hotwords.json')
  let j = {}
  try {
    j = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
  } catch {
    j = {}
  }
  const people = (j.people || []).map(String).filter(Boolean)
  const projects = (j.projects || []).map(String).filter(Boolean)
  const tech = (j.tech || []).map(String).filter(Boolean)
  const places = (j.places || []).map(String).filter(Boolean)
  const daily = (j.daily || []).map(String).filter(Boolean)
  const seen = new Set()
  const all = []
  for (const w of [...people, ...places, ...projects, ...tech, ...daily]) {
    if (!seen.has(w)) {
      seen.add(w)
      all.push(w)
    }
  }

  const nameLine = [
    ...people.slice(0, 8),
    ...places,
    ...projects.slice(0, 13),
    'ASR', 'TTS', 'GitHub', 'README', 'Release',
    'ESP32-S3',
    'OV5640',
    'GPT-Live',
    'Qwen3-ASR',
  ]
  const context =
    '用户在做桌面语音助手 DHV；常涉及这些专名：' +
    nameLine.join('、') +
    '。'
  cache = { file, people, projects, tech, places, daily, all, context, updatedAt: j.updatedAt || '' }
  return cache
}

export function hotwordContext() {
  return loadHotwords().context
}

export function hotwordList() {
  return loadHotwords().all
}

export function hotwordStats() {
  const h = loadHotwords()
  return { file: h.file, count: h.all.length, people: h.people.length, projects: h.projects.length, tech: h.tech.length, places: h.places.length, daily: h.daily.length, updatedAt: h.updatedAt }
}
