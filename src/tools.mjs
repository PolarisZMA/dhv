import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { ensureDirs, SHOT_DIR, ROOT, appendLog, loadConfig } from './config.mjs'

const PS = 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe'
const HOME = os.homedir()
const ALLOWED_WRITE_ROOTS = [
  path.join(HOME, 'Desktop'),
  path.join(HOME, 'Documents'),
  path.join(HOME, 'Downloads'),
  path.join(ROOT, 'data'),
]
const FORBIDDEN_PATH_RE = /(\.credentials|\.ssh|\\AppData\\|\\Windows\\|Program Files|\\\.dsh\\\.credentials|console-token)/i
const FORBIDDEN_SHELL = [
  /(^|[;&|\s])(rm|rmdir|rd|del|erase|ri)(\s|$)/i,
  /\bRemove-Item\b/i,
  /\b(Format-Volume|Clear-Disk|Initialize-Disk|diskpart|bcdedit|vssadmin)\b/i,
  /\b(shutdown|Restart-Computer|Stop-Computer)\b/i,
  /\b(reg\s+delete|sc\s+delete|net\s+user|takeown|icacls|New-LocalUser|Set-LocalUser|Add-LocalGroupMember)\b/i,
  /\b(Stop-Process|taskkill)\b/i,
  /\b(git\s+(reset|clean|push\s+--force|checkout\s+--))\b/i,
  /\b(Remove-Item|Move-Item|Copy-Item|Set-Content|Out-File)\b.*(credentials|\.ssh|\\\.dsh)/i,
]

function runPwsh(script, { timeoutMs = 25000, cwd } = {}) {
  return new Promise((resolve) => {
    const full = "$ProgressPreference='SilentlyContinue'; [Console]::OutputEncoding=[Text.Encoding]::UTF8; $OutputEncoding=[Text.Encoding]::UTF8; " + script
    const enc = Buffer.from(full, 'utf16le').toString('base64')
    execFile(
      PS,
      ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', enc],
      { timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024, cwd: cwd || HOME, windowsHide: true },
      (err, stdout, stderr) => {
        const out = String(stdout || '').trim()
        const errS = String(stderr || '').trim()
        if (err?.killed) return resolve({ ok: false, out, err: '超时被终止', code: -1 })
        resolve({ ok: !err, out, err: errS, code: typeof err?.code === 'number' ? err.code : 0 })
      },
    )
  })
}

function clip(s, n) {
  const t = String(s || '').trim()
  return t.length > n ? t.slice(0, n) + `…（截断，共 ${t.length} 字）` : t
}

function expandPath(p) {
  let s = String(p || '').trim()
  if (!s) return ''
  s = s.replace(/^~(?=$|[\\/])/, HOME)
  if (!path.isAbsolute(s)) s = path.join(HOME, s)
  return path.resolve(s)
}

function stripHtml(s) {
  return String(s || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&ensp;/g, ' ')
    .replace(/&emsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, ' ')
    .trim()
}

const TOOL_DEFS = [
  {
    type: 'function',
    function: {
      name: 'run_shell',
      description: '在这台 Windows 电脑上运行一条 PowerShell 命令（适合查信息、算东西、看进程/文件、跑脚本）。危险命令（删除、关机、改系统/账号、杀进程等）会被拦截。',
      parameters: {
        type: 'object',
        properties: {
          command: { type: 'string', description: '要执行的 PowerShell 命令' },
          cwd: { type: 'string', description: '工作目录（可选，默认用户主目录）' },
        },
        required: ['command'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'read_file',
      description: '读取一个文本文件的内容（最多 4000 字）。',
      parameters: { type: 'object', properties: { path: { type: 'string', description: '文件路径' } }, required: ['path'] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'write_file',
      description: '把一个文本写入文件（覆盖）。只能写桌面、文档、下载或 DHV 数据目录下的文件。',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: '文件路径' },
          content: { type: 'string', description: '要写入的文本' },
        },
        required: ['path', 'content'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'list_dir',
      description: '列出某个目录里的文件和文件夹。',
      parameters: { type: 'object', properties: { path: { type: 'string', description: '目录路径' } }, required: ['path'] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'screenshot',
      description: '截取当前主屏幕并保存为 PNG，返回图片路径。',
      parameters: { type: 'object', properties: { note: { type: 'string', description: '备注（可选）' } } },
    },
  },
  {
    type: 'function',
    function: {
      name: 'open_url',
      description: '用默认浏览器打开一个 http/https 网址。',
      parameters: { type: 'object', properties: { url: { type: 'string', description: '要打开的网址' } }, required: ['url'] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'open_app',
      description: '打开一个本地应用（支持 notepad、calc、explorer、msedge、mspaint，或一个存在的 exe 路径）。',
      parameters: { type: 'object', properties: { app: { type: 'string', description: '应用名或 exe 路径' } }, required: ['app'] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'clipboard_get',
      description: '读取当前剪贴板里的文字。',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'clipboard_set',
      description: '把一段文字写进剪贴板。',
      parameters: { type: 'object', properties: { text: { type: 'string', description: '要复制的文字' } }, required: ['text'] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'web_fetch',
      description: '抓取一个 http/https 网页的正文（纯文本，最多 3000 字）。',
      parameters: { type: 'object', properties: { url: { type: 'string', description: '网址' } }, required: ['url'] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'web_search',
      description: '用必应搜索关键词，返回前几条结果的标题、链接和摘要。',
      parameters: { type: 'object', properties: { query: { type: 'string', description: '搜索关键词' } }, required: ['query'] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'subagent',
      description: '派一个子智能体去独立完成一件小事（查资料、整理、跑脚本等），返回它的简短结果。适合可以并行/独立的小任务。',
      parameters: {
        type: 'object',
        properties: {
          task: { type: 'string', description: '交给子智能体的小任务，说清楚要做什么、要什么结果' },
          context: { type: 'string', description: '背景信息（可选）' },
        },
        required: ['task'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'remember',
      description: '把一件事记进「共同长期记忆」（DHV 与 DSH 共享；写进共享库，之后两边都能看到）。只用于：用户明确让你记住的事、或重要的事实/偏好/约定。不记寒暄/一次性状态/私事（家里、单位、账号、密码、手机号）。',
      parameters: {
        type: 'object',
        properties: {
          content: { type: 'string', description: '一句话写清「这是什么」，≤30 字；用「他…」第三人称' },
          tier: { type: 'string', enum: ['M1', 'M0'], description: 'M1=普通（默认）；M0=长期重要（稳定偏好/身份/禁忌）' },
          keywords: { type: 'string', description: '1~4 个专有名词（项目名/人名/地点/软件），顿号隔开；没有就不填' },
        },
        required: ['content'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'ask_dsh',
      description: '把重活交给 DSH（DeepSeek Harness）里的 agent 去办：它能用 DSH 的整套工具（文件、命令、网页搜索、编辑代码）和子智能体/工作流。适合复杂多步任务、需要 DSH 项目上下文或多个子智能体的活；简单事别用（慢，通常 10~90 秒）。一次把任务和要的结果说清楚。',
      parameters: {
        type: 'object',
        properties: {
          task: { type: 'string', description: '交给 DSH 的完整任务描述：做什么、做到什么程度、要什么结果（结论/文件路径/数据）' },
        },
        required: ['task'],
      },
    },
  },
]

export const TOOL_NAMES = TOOL_DEFS.map((t) => t.function.name)
export const SUBAGENT_TOOL_NAMES = ['run_shell', 'read_file', 'list_dir', 'write_file', 'web_fetch', 'web_search']

function safeWebUrl(url) {
  try {
    const u = new URL(String(url))
    if (!/^https?:$/.test(u.protocol)) return null
    const h = u.hostname
    if (/^(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|\[::1\])/i.test(h)) return null
    return u
  } catch {
    return null
  }
}

async function webSearch(query) {
  const q = String(query || '').trim()
  if (!q) return '搜索关键词为空。'
  const r = await fetch('https://www.bing.com/search?q=' + encodeURIComponent(q) + '&setlang=zh-CN&count=8', {
    headers: {
      'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
      'accept-language': 'zh-CN,zh;q=0.9',
    },
    signal: AbortSignal.timeout(15000),
  })
  if (!r.ok) return `搜索失败 HTTP ${r.status}`
  const html = await r.text()
  const blocks = html.match(/<li[^>]*class="[^"]*b_algo[^"]*"[\s\S]*?<\/li>/gi) || []
  const out = []
  for (const b of blocks) {
    const a = b.match(/<h2[^>]*>[\s\S]*?<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i)
    if (!a) continue
    const p = b.match(/<p[^>]*>([\s\S]*?)<\/p>/i)
    const title = stripHtml(a[2])
    const snippet = p ? stripHtml(p[1]) : ''
    out.push(`${out.length + 1}. ${title}\n   ${a[1]}\n   ${clip(snippet, 180)}`)
    if (out.length >= 6) break
  }
  return out.length ? out.join('\n') : '没搜到结果。'
}

async function webFetch(url) {
  const u = safeWebUrl(url)
  if (!u) return '只支持公网 http/https 网址。'
  const r = await fetch(u.href, {
    headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36', 'accept-language': 'zh-CN,zh;q=0.9' },
    signal: AbortSignal.timeout(15000),
  })
  if (!r.ok) return `抓取失败 HTTP ${r.status}`
  const html = await r.text()
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || ''
  const body = html.replace(/<head[\s\S]*?<\/head>/i, ' ').replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ')
  return clip(`标题：${stripHtml(title)}\n正文：${stripHtml(body)}`, 3000)
}

export async function executeTool(name, args, ctx = {}) {
  const a = args && typeof args === 'object' ? args : {}
  const onTool = ctx.onTool || (() => {})
  const log = (s) => appendLog(`tool ${name}: ${s}`)
  try {
    let res = ''
    switch (name) {
      case 'run_shell': {
        const cmd = String(a.command || '').trim()
        if (!cmd) return { ok: false, text: '命令为空。' }
        if (FORBIDDEN_SHELL.some((re) => re.test(cmd))) {
          onTool('run_shell 被安全拦截')
          log('blocked: ' + cmd.slice(0, 120))
          return { ok: false, text: '已拦截：这条命令包含删除/关机/改系统/杀进程等危险操作，语音里不自动执行。要做得你自己在电脑上确认着来。' }
        }
        onTool('运行命令：' + clip(cmd, 36))
        log('run: ' + cmd.slice(0, 200))
        const cwd = a.cwd ? expandPath(a.cwd) : undefined
        if (cwd && !fs.existsSync(cwd)) return { ok: false, text: `工作目录不存在：${cwd}` }
        const r = await runPwsh(cmd, { timeoutMs: 25000, cwd })
        res = clip((r.out || '') + (r.err ? `\n[stderr]\n${r.err}` : '') || (r.ok ? '（命令执行完，没有输出）' : `退出码 ${r.code}`), 3000)
        break
      }
      case 'read_file': {
        const p = expandPath(a.path)
        if (!p) return { ok: false, text: '路径为空。' }
        if (FORBIDDEN_PATH_RE.test(p)) return { ok: false, text: '这个路径（凭据/系统目录）不能读。' }
        onTool('读文件：' + path.basename(p))
        if (!fs.existsSync(p)) return { ok: false, text: `文件不存在：${p}` }
        const st = fs.statSync(p)
        if (!st.isFile()) return { ok: false, text: `不是文件：${p}` }
        if (st.size > 2 * 1024 * 1024) return { ok: false, text: `文件太大（${Math.round(st.size / 1024)}KB），先看别的或截取部分。` }
        res = clip(fs.readFileSync(p, 'utf8'), 4000)
        break
      }
      case 'write_file': {
        const p = expandPath(a.path)
        if (!p) return { ok: false, text: '路径为空。' }
        if (FORBIDDEN_PATH_RE.test(p)) return { ok: false, text: '这个路径不能写。' }
        if (!ALLOWED_WRITE_ROOTS.some((root) => p.toLowerCase().startsWith(root.toLowerCase()))) {
          return { ok: false, text: `只能写到桌面、文档、下载或 DHV 数据目录下面；这个路径不允许：${p}` }
        }
        onTool('写文件：' + path.basename(p))
        fs.mkdirSync(path.dirname(p), { recursive: true })
        fs.writeFileSync(p, String(a.content ?? ''), 'utf8')
        log('write: ' + p)
        res = `已写入 ${p}（${Buffer.byteLength(String(a.content ?? ''))} 字节）`
        break
      }
      case 'list_dir': {
        const p = expandPath(a.path || HOME)
        if (FORBIDDEN_PATH_RE.test(p)) return { ok: false, text: '这个路径不能看。' }
        onTool('看目录：' + (path.basename(p) || p))
        if (!fs.existsSync(p)) return { ok: false, text: `目录不存在：${p}` }
        const ents = fs.readdirSync(p, { withFileTypes: true }).slice(0, 80)
        res = ents
          .map((e) => {
            if (e.isDirectory()) return `${e.name}/`
            try {
              const s = fs.statSync(path.join(p, e.name)).size
              return `${e.name}  ${s < 1024 ? s + 'B' : Math.round(s / 1024) + 'KB'}`
            } catch {
              return e.name
            }
          })
          .join('\n') || '（空目录）'
        break
      }
      case 'screenshot': {
        ensureDirs()
        const p = path.join(SHOT_DIR, `shot-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.png`)
        onTool('截屏')

        let ok = false
        let info = ''
        const ffmpegPath = (loadConfig().ffmpeg || process.env.FFMPEG_PATH || 'ffmpeg')
        if (ffmpegPath && (ffmpegPath === 'ffmpeg' || fs.existsSync(ffmpegPath))) {
          const fr = await new Promise((resolve) => {
            execFile(
              ffmpegPath,
              ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'gdigrab', '-i', 'desktop', '-frames:v', '1', p],
              { timeout: 20000, windowsHide: true },
              (err, _o, stderr) => resolve({ ok: !err && fs.existsSync(p), err: String(stderr || err?.message || '') }),
            )
          })
          ok = fr.ok
          info = fr.ok ? 'ffmpeg gdigrab' : fr.err
        }
        if (!ok) {
          const script = `
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
$bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)
$bmp.Save('${p.replace(/'/g, "''")}', [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()
Write-Output ('ok ' + $b.Width + 'x' + $b.Height)
`
          const r = await runPwsh(script, { timeoutMs: 20000 })
          ok = r.ok && fs.existsSync(p)
          info = r.out || r.err
        }
        if (!ok) return { ok: false, text: '截屏失败：' + clip(info, 300) }
        log('shot: ' + p)
        res = `已截屏并保存：${p}`
        break
      }
      case 'open_url': {
        const u = safeWebUrl(a.url)
        if (!u) return { ok: false, text: '只支持公网 http/https 网址。' }
        onTool('打开网页：' + clip(u.hostname, 30))
        const r = await runPwsh(`Start-Process '${u.href.replace(/'/g, "''")}'`)
        res = r.ok ? `已用默认浏览器打开：${u.href}` : '打开失败：' + clip(r.err, 200)
        break
      }
      case 'open_app': {
        const raw = String(a.app || '').trim()
        const map = { notepad: 'notepad.exe', calc: 'calc.exe', explorer: 'explorer.exe', msedge: 'msedge.exe', mspaint: 'mspaint.exe', paint: 'mspaint.exe', cmd: 'cmd.exe' }
        let target = map[raw.toLowerCase()] || raw
        if (!map[raw.toLowerCase()]) {
          target = expandPath(raw)
          if (!fs.existsSync(target) || !/\.(exe|lnk|bat|cmd)$/i.test(target)) {
            return { ok: false, text: `不支持的应用：${raw}。支持 notepad/calc/explorer/msedge/mspaint，或一个存在的 exe 路径。` }
          }
        }
        onTool('打开应用：' + raw)
        const r = await runPwsh(`Start-Process '${target.replace(/'/g, "''")}'`)
        res = r.ok ? `已打开：${raw}` : '打开失败：' + clip(r.err, 200)
        break
      }
      case 'clipboard_get': {
        onTool('看剪贴板')
        const r = await runPwsh('Get-Clipboard -Raw')
        res = clip(r.ok ? r.out : '读取失败：' + r.err, 1200) || '（剪贴板是空的）'
        break
      }
      case 'clipboard_set': {
        const b64 = Buffer.from(String(a.text ?? ''), 'utf8').toString('base64')
        onTool('写剪贴板')
        const r = await runPwsh(`$t=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${b64}')); Set-Clipboard -Value $t`)
        res = r.ok ? '已写进剪贴板。' : '写剪贴板失败：' + clip(r.err, 200)
        break
      }
      case 'web_fetch': {
        onTool('抓网页：' + clip(String(a.url || ''), 36))
        res = await webFetch(a.url)
        break
      }
      case 'web_search': {
        onTool('搜：' + clip(String(a.query || ''), 24))
        res = await webSearch(a.query)
        break
      }
      case 'subagent': {
        if (!ctx.runSubagent) return { ok: false, text: '子智能体没接上。' }
        onTool('派子智能体：' + clip(String(a.task || ''), 28))
        log('subagent task: ' + String(a.task || '').slice(0, 160))
        res = await ctx.runSubagent({ task: String(a.task || ''), context: String(a.context || '') })
        break
      }
      case 'remember': {
        const content = String(a.content || '').trim()
        if (!content) return { ok: false, text: '要记的内容为空。' }
        if (/(密码|验证码|身份证|银行卡|手机号|账号|住址)/.test(content)) {
          return { ok: false, text: '这条带隐私（密码/账号/手机号/身份证/银行卡/住址），不写进共享记忆。' }
        }
        onTool('记进共同记忆：' + clip(content, 24))
        log('remember: ' + content.slice(0, 120))
        const { rememberShared } = await import('./memory.mjs')
        const r = await rememberShared({ content, tier: a.tier === 'M0' ? 'M0' : 'M1', keywords: a.keywords || [] })
        res = r.duplicate ? `共同记忆里已经有这条了：${r.content}` : `已记进共同记忆（共享库）：${r.content}（短码 ${r.ref}）`
        break
      }
      case 'ask_dsh': {
        const cfg = loadConfig()
        if (cfg.dshBridgeEnabled === false) return { ok: false, text: 'DSH 桥被配置关掉了。' }
        const task = String(a.task || '').trim()
        if (!task) return { ok: false, text: '任务为空。' }
        if (/(删除|删掉|删了|清空|格式化|卸载|关机|重启|改密码|重置密码|清空回收站|rm\s+-rf|del\s|remove-item|format\s|shutdown)/i.test(task)) {
          return { ok: false, text: '涉及删除/清空/关机/重装/改密码这类不可逆操作，语音里不自动交给 DSH；要做得你手动确认着来。' }
        }
        onTool('交给 DSH：' + clip(task, 30))
        log('ask_dsh task: ' + task.slice(0, 200))
        const { askDsh } = await import('./dsh.mjs')
        const r = await askDsh({ task, onTool: (s) => onTool(s), timeoutMs: Number(cfg.dshAskTimeoutSec || 120) * 1000 })
        if (!r.ok) return { ok: false, text: 'DSH 没办成：' + (r.error || '未知原因') }
        log(`ask_dsh ok ${r.ms}ms tools=${r.tools.join(',')}`)
        res = `DSH 完成（${(r.ms / 1000).toFixed(1)}s，用了：${r.tools.join('、') || '无工具'}）：\n${clip(r.text, 900)}`
        break
      }
      default:
        return { ok: false, text: `没有这个工具：${name}` }
    }
    return { ok: true, text: String(res || '') }
  } catch (e) {
    log(`error ${name}: ${String(e?.message || e)}`)
    return { ok: false, text: `${name} 执行出错：${String(e?.message || e).slice(0, 240)}` }
  }
}

export { TOOL_DEFS }
