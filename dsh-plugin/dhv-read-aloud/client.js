window.__ModuleLoader__.load({
  id: 'dhv-read-aloud',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useCallback } = React
    const SPEAK = 'http://127.0.0.1:7791/speak'

    const CSS = `
      .dhv-read-btn{width:calc(28px + var(--dsh-content-font-delta,0px));height:calc(28px + var(--dsh-content-font-delta,0px));border-radius:var(--dsw-radius-sm);color:var(--dsw-alias-label-tertiary);cursor:pointer;background:0 0;border:none;justify-content:center;align-items:center;padding:6px;display:inline-flex;line-height:0;vertical-align:middle}
      .dhv-read-btn svg{width:calc(17px + var(--dsh-content-font-delta,0px));height:calc(17px + var(--dsh-content-font-delta,0px))}
      .dhv-read-btn:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary)}
      .dhv-read-btn[data-dhv-read="err"]{color:#e5484d}
      .dhv-read-btn[data-dhv-read="busy"]{opacity:.55}
    `

    function pickText(el) {
      try {
        const keys = Object.keys(el).filter((k) => k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$'))
        for (const k of keys) {
          let f = el[k]
          for (let i = 0; i < 28 && f; i++, f = f.return) {
            const p = f.memoizedProps
            if (!p || typeof p.text !== 'string') continue
            const t = p.text.trim()
            if (t.length < 2) continue
            if (p.extraActions !== undefined || p.onBranch !== undefined || p.branchUnavailable !== undefined || p.usageAction !== undefined || p.time !== undefined) return t
          }
        }
      } catch {}
      try {
        let n = el
        for (let i = 0; i < 12 && n; i++, n = n.parentElement) {
          const t = (n.innerText || '').trim()
          if (t.length > 20 && t.length < 20000) {
            return t.replace(/(复制|点赞|点踩|分享|朗读|已完成[^\n]*|用量[^\n]*)/g, '').replace(/\n{3,}/g, '\n\n').trim()
          }
        }
      } catch {}
      return ''
    }

    function ReadAloud() {
      const [st, setSt] = useState('idle')
      const onClick = useCallback(async (e) => {
        e.preventDefault()
        e.stopPropagation()
        const text = pickText(e.currentTarget)
        if (!text) {
          setSt('err')
          setTimeout(() => setSt('idle'), 2000)
          return
        }
        setSt('busy')
        try {
          const r = await fetch(SPEAK, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text }),
          })
          if (!r.ok) throw new Error('HTTP ' + r.status)
          setSt('ok')
          setTimeout(() => setSt('idle'), 1200)
        } catch (err) {
          console.warn('[dhv-read] 朗读失败：', err)
          setSt('err')
          setTimeout(() => setSt('idle'), 3000)
        }
      }, [])
      const title =
        st === 'err'
          ? '朗读失败：DHV 没开，或 127.0.0.1:7791 不通'
          : st === 'ok'
            ? '已让 DHV 朗读'
            : st === 'busy'
              ? '正在合成…'
              : '朗读（用 DHV 念）'
      return h(
        React.Fragment,
        null,
        h('style', null, CSS),
        h(
          'button',
          {
            type: 'button',
            className: 'dhv-read-btn',
            title,
            'aria-label': '朗读',
            'data-dhv-read': st,
            onClick,
          },
          h(
            'svg',
            { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
            h('path', { d: 'M11 5 6 9H2v6h4l5 4V5z' }),
            h('path', { d: 'M15.5 8.5a5 5 0 0 1 0 7' }),
            h('path', { d: 'M18.5 5.5a9 9 0 0 1 0 13' }),
          ),
        ),
      )
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('conversation.chat.assistant-actions', () =>
          ctx.slots.register({ name: 'conversation.chat.assistant-actions', id: 'dhv-read-aloud', order: 20 }, ReadAloud),
        )
      },
    }
  },
})
