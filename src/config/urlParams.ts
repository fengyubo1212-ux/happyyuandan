/**
 * 个性化 URL 参数：?to=收件人&from=发送人
 * - URLSearchParams 解析，正确处理中文编码
 * - 长度限制 + 控制字符清洗
 * - 只作为纯文本渲染（React 插值），杜绝 HTML 注入
 */

export interface Personalization {
  to: string
  from: string
}

export const DEFAULT_PERSONALIZATION: Personalization = {
  to: '朋友',
  from: '一位朋友',
}

const MAX_LENGTH = 16

/** 清洗参数：去除控制字符、裁剪首尾空白、按字符数截断（正确处理代理对） */
function sanitize(value: string | null): string {
  if (!value) return ''
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, '').trim()
  return Array.from(cleaned).slice(0, MAX_LENGTH).join('')
}

export function parsePersonalization(
  search: string = window.location.search,
): Personalization {
  const params = new URLSearchParams(search)
  // 可选重置：?reset=1 时忽略 to/from，使用默认值
  if (params.get('reset') === '1') {
    return { ...DEFAULT_PERSONALIZATION }
  }
  const to = sanitize(params.get('to'))
  const from = sanitize(params.get('from'))
  return {
    to: to || DEFAULT_PERSONALIZATION.to,
    from: from || DEFAULT_PERSONALIZATION.from,
  }
}

/** 生成当前专属分享链接（保留子路径，兼容 GitHub Pages） */
export function shareLink(personal: Personalization): string {
  const url = new URL(window.location.href)
  url.search = ''
  url.hash = ''
  url.searchParams.set('to', personal.to)
  url.searchParams.set('from', personal.from)
  return url.toString()
}

/** 复制文本：优先 Clipboard API（带超时保护），失败时回退 execCommand */
export async function copyText(text: string): Promise<boolean> {
  if (navigator.clipboard) {
    let timer = 0
    try {
      await Promise.race([
        navigator.clipboard.writeText(text),
        // 部分 WebView 中剪贴板授权既不成功也不失败，必须兜底超时
        new Promise<never>((_, reject) => {
          timer = window.setTimeout(() => reject(new Error('clipboard timeout')), 1200)
        }),
      ])
      window.clearTimeout(timer)
      return true
    } catch {
      window.clearTimeout(timer)
      /* 落入下方回退 */
    }
  }
  const ta = document.createElement('textarea')
  ta.value = text
  ta.setAttribute('readonly', '')
  ta.style.position = 'fixed'
  ta.style.top = '0'
  ta.style.left = '-9999px'
  document.body.appendChild(ta)
  ta.select()
  let ok = false
  try {
    ok = document.execCommand('copy')
  } catch {
    ok = false
  }
  ta.remove()
  return ok
}
