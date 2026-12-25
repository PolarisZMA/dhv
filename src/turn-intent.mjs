const STRONG_TASK =
  /(帮我|帮忙|查|打开|搜|播放|放一|提醒|写|发|看|买|订|定个|告诉|问一|叫一|打一|找|切|调|继续|开始|来一|做|弄|改|删|加|设|记得|顺便)/
const CONTINUE_END =
  /(然后|就是|那个|这个|因为|所以|但是|不过|而且|还有|比如|如果|虽然|我想|我觉得|我跟你说|你听我说|等一下|稍等|嗯|呃|额|怎么说呢|接着|反正|结果|还有那个|然后呢|就|和|跟|把|被|让)[，,。.!?！？\s]*$/
const ACK = /^(好的|好|好嘞|好哒|好呀|好吧|行|行吧|可以|对|是的|没错|嗯嗯|没问题|ok|okay|就这样吧|就这样|先这样|先这样吧|到此为止|好了就这样)$/i

export function classifyTurnText(text) {
  const raw = String(text || '').trim()
  if (!raw) return 'normal'
  const t = raw.replace(/[。.!！?？~～…\s]+$/g, '').trim()
  if (!t) return 'normal'
  const hasTask = STRONG_TASK.test(t)
  const endsContinue = CONTINUE_END.test(t)

  if (!hasTask && !endsContinue) {

    if (
      /(没|没有|不是)(喊|叫)(你|您)|没跟你(说话|讲话|讲)|没在(喊|叫)你|不是喊你|不是说你|听错/.test(t) &&
      t.length <= 40
    )
      return 'dismiss'
    if (
      /^(行了|行行行|行吧|够了|够啦|打住|别说了|别讲了|别念了|不用说了|不用再说了|不用再念了|不用回答|不用解释|停一下|先停|暂停|可以了|可以停了|好了好了|好啦好啦|别折腾了|行了行了)[啊呀啦吧呢哦哈，,。.!！~～\s]*$/i.test(
        t,
      )
    )
      return 'dismiss'
    if (
      /^(行|好|算|够|停|别|不)/.test(t) &&
      /(不用|别说|不再|别念|别讲|够了|打住|停一下|可以了|行了|好了)/.test(t) &&
      t.length <= 18
    )
      return 'dismiss'
    const core =
      /^(没事|没事儿|没事了|没事没事|没什么|没什么事|不用了|不用|不用啦|算了|算了算了|好了好了|好啦好啦|好啦|好了|不小心|误触|叫错了|喊错了|叫错啦|喊错啦|不是叫你|没叫你|不用管|不用麻烦|不要紧|我没事|取消|停下|停|拜拜|再见|晚安|退下|先退下|走吧|你走吧|休息吧|辛苦了|知道了|知道啦)(啊|呀|啦|吧|呢|哦|哈|了|谢谢|谢谢你|谢啦|你|的|嘛|就行)*$/i
    if (core.test(t)) return 'dismiss'
    if (t.length <= 10 && /(没事|不用了|算了|没什么|不小心|叫错|喊错|误触|不要紧)/.test(t)) return 'dismiss'
  }

  if (ACK.test(t)) return 'normal'

  if (/^(小鲸鱼|鲸鲸)[，,、\s]*(你|我|他|她|它|这|那|那个|这个)[。.!！?？~～\s]*$/i.test(raw)) return 'incomplete'
  if (t.length <= 2 && !/^(好|行|对|是|嗯嗯|ok)$/i.test(t)) return 'incomplete'
  if (/[，,、；;：:]$/.test(raw)) return 'incomplete'
  if (endsContinue) return 'incomplete'

  if (/^(因为|所以|但是|不过|而且|如果|虽然|当)[^，,。！？!?]{1,16}$/.test(t)) return 'incomplete'

  if (t.length <= 8 && !/[。！？!?…~～]$/.test(raw) && !hasTask) return 'incomplete'
  return 'normal'
}

const DISMISS_REPLIES = {
  accident: ['哦', '哦哦', '彳亍', '好', '行', '嗯', '嗯嗯', '行吧', '哦，好', '没事'],
  stop: ['好', '哦', '行', '彳亍', '嗯', '行，不念了', '好，不打扰'],
  noNeed: ['哦', '哦哦', '好', '行', '嗯', '嗯嗯', '彳亍', '好嘞', '知道啦', '好，你忙'],
  neutral: ['哦', '哦哦', '好', '行', '彳亍', '嗯', '嗯嗯', '好嘞', '知道啦', '行吧', '收到', '哦，好', '好，你忙', '那我先退下', '好，不打扰'],
}
export function pickDismissReply(text, rand = Math.random) {
  const t = String(text || '')
  let pool = DISMISS_REPLIES.neutral
  if (/(不小心|误触|叫错|喊错|不是叫你|没叫你|没喊你|没喊|不是喊你|没在叫你|误唤醒|听错)/.test(t)) pool = DISMISS_REPLIES.accident
  else if (/(算了|不用|不用再说|别说了|别念|够了|打住|停|取消|先停|可以了)/.test(t)) pool = DISMISS_REPLIES.stop
  else if (/(没事|没什么|我没事)/.test(t)) pool = DISMISS_REPLIES.noNeed
  const r = Math.min(0.999999, Math.max(0, Number(rand()) || 0))
  return pool[Math.floor(r * pool.length)]
}

export function isDismissReply(text) {
  const t = String(text || '').trim()
  if (!t || t.length > 40) return false
  if (/(不|别|没|不要|不会)(退下|走|撤)/.test(t)) return false
  return /(退下|告退|先撤|我撤了|先走了|不打扰了|先不打扰)/.test(t)
}

export function isOnlyFiller(text) {
  const t = String(text || '')
    .replace(/[，,。.!！?？~～…\s]/g, '')
    .trim()
  if (!t) return true
  return /^[嗯呃额啊哦噢呵哈唉哎诶嘿]+$/i.test(t) || /^(那个|这个|就是|然后|那个啥|怎么说呢|就|呃那个|嗯那个)+$/i.test(t)
}
