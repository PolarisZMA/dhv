const FILLER_ONLY =
  /^(嗯+|呃+|额+|啊+|哦+|噢+|哎+|诶+|那个|这个|就是|然后|还有|反正|怎么说呢|你知道吧|你懂吧|对吧|是吧|那个啥|那个什么)+$/i
const LEAD_FILLER =
  /^(嗯+|呃+|额+|啊+|哦+|噢+|哎+|诶+|那个啥|那个什么|那个|这个|就是|然后|反正|怎么说呢|你知道吧|你懂吧)[，,、\s]*/i
const PARENTHETICAL = /(那个啥|那个什么|怎么说呢|你知道吧|你懂吧|对吧|是吧)/g

export function cleanSpokenText(text) {
  let t = String(text || '')
    .replace(/\r/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim()
  if (!t) return ''
  const laughs = []
  t = t.replace(/[哈哼嘿嘻呵]{2,}/g, (m) => {
    const i = laughs.push(m) - 1
    return '\uE000' + i + '\uE001'
  })

  t = t.replace(/([\u4e00-\u9fff]{2,4})\1+/g, '$1')
  t = t.replace(/([我你他她它这那])\1+/g, '$1')
  t = t.replace(/([\u4e00-\u9fff])\1{2,}/g, '$1')

  t = t.replace(/\uE000(\d+)\uE001/g, (_, i) => laughs[Number(i)] || '')

  const parts = t.split(/([，,。！？!?；;、…]+)/)
  let out = ''
  let pendingPunct = ''
  for (let i = 0; i < parts.length; i++) {
    if (i % 2 === 1) {
      pendingPunct = parts[i]
      continue
    }
    let seg = parts[i].trim()
    if (!seg) continue
    seg = seg.replace(PARENTHETICAL, '')
    for (let k = 0; k < 5; k++) {
      const n = seg.replace(LEAD_FILLER, '')
      if (n === seg) break
      seg = n
    }
    seg = seg.replace(/(嗯+|呃+|额+)/g, '')
    seg = seg.replace(/^[、，,\s]+|[、，,\s]+$/g, '')
    if (!seg || FILLER_ONLY.test(seg)) continue
    out += (out ? pendingPunct || '，' : '') + seg
    pendingPunct = ''
  }
  out = out.replace(/^[，,。.!?！？、；;]+/, '').trim()
  if (!out) return t
  if (!/[。！？!?…~～]$/.test(out)) out += '。'
  return out
}
