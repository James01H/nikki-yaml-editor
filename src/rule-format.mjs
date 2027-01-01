import {isScalar, parseDocument} from 'yaml'
import {limit} from './model.mjs'

const types = new Set(['DOMAIN', 'DOMAIN-SUFFIX', 'IP-CIDR', 'IP-CIDR6'])
function invalid(message) { throw new Error(message) }

function domain(value) {
  const fail = () => invalid('请输入有效域名或 HTTP(S) 网址，不含账号、IP 或通配符。')
  const url = /^https?:\/\//i.test(value)
  const authority = url ? value.replace(/^https?:\/\//i, '').split(/[/?#]/, 1)[0] : value
  if (!authority || /[\s\\\u0000-\u001f\u007f]/u.test(value) || /[%@*+,]/.test(authority) ||
      authority.endsWith(':') || (!url && /[:/?#]/.test(value))) fail()
  let host
  try { host = new URL(url ? value : 'http://' + value).hostname.toLowerCase().replace(/\.$/, '') }
  catch { fail() }
  if (host.length > 253 || !host.includes('.') || /^[\d.]+$/.test(host) ||
      !host.split('.').every(s => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(s))) fail()
  return host
}

function cidr(value, v6) {
  const width = v6 ? 128 : 32
  const [address, prefix, ...rest] = value.split('/')
  if (rest.length || !/^(?:0|[1-9][0-9]{0,2})$/.test(prefix ?? '') || Number(prefix) > width)
    invalid('请在 IP 后填写 /0 到 /' + width + ' 之间的前缀长度。单个地址请使用 /' + width + '。')
  let bytes, normalized
  if (v6) {
    const fail = () => invalid('IP-CIDR6 需要有效的 IPv6 地址，例如 2001:db8::/32。')
    if (!/^[\da-f:.]+$/i.test(address) || !address.includes(':') || address.length > 45) fail()
    // The browser canonicalizes IPv6 without DNS or a network request.
    try { normalized = new URL('http://[' + address + ']/').hostname.slice(1, -1) }
    catch { fail() }
    const [left, right] = normalized.split('::')
    const words = s => s ? s.split(':') : []
    const l = words(left), r = words(right)
    if (l.length + r.length > 8) fail()
    bytes = [...l, ...Array(8-l.length-r.length).fill('0'), ...r].flatMap(n => {
      const word = parseInt(n, 16)
      return [word >> 8, word & 255]
    })
  } else {
    const parts = address.split('.')
    if (parts.length !== 4 || !parts.every(n => /^(?:0|[1-9][0-9]{0,2})$/.test(n) && Number(n) <= 255))
      invalid('IP-CIDR 需要有效的 IPv4 地址，例如 192.0.2.0/24。IPv6 请选 IP-CIDR6。')
    bytes = parts.map(Number)
    normalized = address
  }
  for (let i=0; i<bytes.length; i++) {
    const networkBits = Math.max(0, Math.min(8, Number(prefix) - i*8))
    if ((bytes[i] & (255 >> networkBits)) !== 0)
      invalid('该地址不是 /' + prefix + ' 网段的起始地址。请改用对应的网络地址，若只匹配这个 IP 请改用 /' + width + '。')
  }
  return normalized + '/' + prefix
}

function validate({type, value, target, noResolve=false, line=1} = {}) {
  if (typeof type !== 'string' || !types.has(type.trim().toUpperCase()))
    invalid('仅支持 DOMAIN、DOMAIN-SUFFIX、IP-CIDR 和 IP-CIDR6。')
  type = type.trim().toUpperCase()
  if (typeof target !== 'string' || !target.trim() || /[,\u0000-\u001f\u007f\u2028\u2029]/u.test(target))
    invalid('请指定一个有效的目标，不含英文逗号或换行符。')
  if (typeof value !== 'string' || !value.trim() || /[,\r\n]/.test(value)) invalid('请填写单个域名或网段。')
  const ip = type === 'IP-CIDR' || type === 'IP-CIDR6'
  if (typeof noResolve !== 'boolean' || (noResolve && !ip)) invalid('只有 IP 网段规则可以使用 no-resolve。')
  value = ip ? cidr(value.trim(), type==='IP-CIDR6') : domain(value.trim())
  return {type, value, target:target.trim(), noResolve, line}
}

export function formatRule(item) {
  if (!item || typeof item !== 'object') invalid('请填写完整规则。')
  const {type, value, target, noResolve} = validate(item)
  return [type, value, target].join(',') + (noResolve ? ',no-resolve' : '')
}

function splitRule(text, line) {
  if (typeof text !== 'string' || /[\r\n\u2028\u2029]/u.test(text)) invalid('每行只能填写一条规则。')
  const fields = text.split(',').map(s => s.trim())
  if (fields.length < 3) invalid('完整规则应包含类型、匹配条件和目标，用英文逗号分隔。')
  if (fields.length > 4 || (fields.length === 4 && fields[3].toLowerCase() !== 'no-resolve'))
    invalid('无法处理附加参数。网段规则可在目标后添加 ,no-resolve。')
  const [type, value, target] = fields
  return validate({type, value, target, noResolve:fields.length===4, line})
}

// Existing rules are already decoded YAML scalars. Do not remove comments,
// Markdown escapes, quotes or unsupported options from these strings.
export function inspectRule(line) {
  try {
    const item = splitRule(line, 1)
    if (item.type.startsWith('DOMAIN') && /^https?:\/\//i.test(line.split(',')[1].trim())) return null
    return item
  } catch { return null }
}

function parseScalar(s) {
  if (s[0] !== '"' && s[0] !== "'") {
    const comment = s.search(/\s#/)
    return (comment < 0 ? s : s.slice(0,comment)).trim()
  }
  const doc = parseDocument(s, {prettyErrors:false,logLevel:'error'})
  if (doc.errors.length || doc.warnings.length || !isScalar(doc.contents) || typeof doc.contents.value !== 'string')
    invalid('YAML 引号格式有误。')
  return doc.contents.value
}

export function parseRuleText(text) {
  if (typeof text !== 'string' || !text.trim()) invalid('请粘贴规则，每行一条。')
  if (text.length > limit) invalid('规则列表过大，请分批导入。')
  const result = []
  for (const [index,raw] of text.split(/\r\n?|\n/).entries()) {
    // Strip copied formatting only at the edges, never inside a target name.
    let s = raw.trim().replace(/^(?:(?:&#(?:x0*20|0*32|x0*a0|0*160);|&nbsp;)\s*)+/i,'')
    if (s.endsWith('\\')) s = s.slice(0,-1).trimEnd()
    if (!s || s.startsWith('#') || /^rules\s*:\s*(?:#.*)?$/i.test(s)) continue
    s = s.replace(/^\\?-\s*/, '')
    const line = index + 1
    try { result.push(splitRule(parseScalar(s), line)) }
    catch (e) { invalid('第 ' + line + ' 行，' + e.message) }
  }
  if (!result.length) invalid('没有识别到规则，请每行填写一条完整规则。')
  return result
}

function bareRule(value, line) {
  const address = value.split('/', 1)[0]
  const v6 = address.includes(':') && !/^https?:\/\//i.test(value)
  const ip = v6 || /^[\d.]+$/.test(address)
  if (ip && !value.includes('/')) value += v6 ? '/128' : '/32'
  return {
    type: ip ? (v6 ? 'IP-CIDR6' : 'IP-CIDR') : 'DOMAIN-SUFFIX',
    value: ip ? cidr(value, v6) : domain(value),
    target: '', noResolve: ip, line
  }
}

// Only remove conversational text at unambiguous list boundaries. Never
// truncate a group name or silently drop extra addresses, options or rules.
function prose(text) {
  return /[\u3400-\u9fff]/u.test(text) &&
    /^[\u3400-\u9fff\s，。！？：；、,!?:]*$/u.test(text.replace(/\b(?:IP-CIDR6?|IP|URL|YAML)\b/gi,''))
}

function trimIntro(text) {
  const start = text.search(/\\?-\s*["']?(?:DOMAIN(?:-SUFFIX)?|IP-CIDR6?)\s*,/i)
  const intro = text.slice(0, start)
  return start > 0 && /[,，:：]\s*$/.test(intro) && prose(intro) ? text.slice(start) : text
}

function trimOutro(text) {
  const end = /^IP-CIDR6?\s*,[^,]+,[^,]+,\s*no-resolve(?=\s*[\u3400-\u9fff])/i.exec(text)
  if (!end) return text
  const at = end[0].length
  const tail = text.slice(at)
  return !tail.includes(',') && /[，。！？!?]|[吗呢吧]$/.test(tail) && prose(tail) ? text.slice(0, at) : text
}

// Some clipboard formats flatten a Markdown list into one physical line.
// Keep comment text and quoted scalars from being scanned for new rules.
function mixedParts(raw, first) {
  let s = raw.trim().replace(/^(?:(?:&#(?:x0*20|0*32|x0*a0|0*160);|&nbsp;)\s*)+/i,'')
  if (!s || s.startsWith('#') || /^rules\s*:\s*(?:#.*)?$/i.test(s)) return []
  if (first) s = trimIntro(s)
  if (/^(?:\\?[-*•]\s*)?["']/.test(s)) return [s]
  const boundary = /(?:\\|(?:&#(?:x0*20|0*32|x0*a0|0*160);|&nbsp;)\s*|\s)(?=\\?-\s*["']?(?:DOMAIN(?:-SUFFIX)?|IP-CIDR6?)\s*,)/i
  return parseScalar(s).split(boundary)
}

export function parseMixedRules(text) {
  if (typeof text !== 'string' || !text.trim()) invalid('请粘贴域名、IP、网段或完整规则。')
  if (text.length > limit) invalid('规则列表过大，请分批导入。')
  const result = []
  const lines = text.trimEnd().split(/\r\n?|\n/)
  for (const [index,raw] of lines.entries()) {
    const line = index + 1
    const parts = mixedParts(raw, !result.length)
    for (const [i,part] of parts.entries()) {
      let s = part.trim()
      if (s.endsWith('\\')) s = s.slice(0,-1).trimEnd()
      if (!s) continue
      s = s.replace(/^(?:\\?[-*•]\s+|\\?-(?=["']?(?:DOMAIN(?:-SUFFIX)?|IP-CIDR6?)\s*,))/i, '')
      try {
        s = parseScalar(s)
        if (index === lines.length-1 && i === parts.length-1) s = trimOutro(s)
        if (!s || /[\r\n\u2028\u2029]/u.test(s)) invalid('请检查每行的域名、IP 或完整规则。')
        if (/^[a-z][a-z0-9-]*\s*,/i.test(s)) {
          result.push(splitRule(s, line))
        } else {
          const values = s.split(/[\s,，、;；]+/u).filter(Boolean)
          if (!values.length) invalid('请填写域名或 IP。')
          for (const value of values) result.push(bareRule(value, line))
        }
      } catch (e) { invalid('第 ' + line + ' 行，' + e.message) }
    }
  }
  if (!result.length) invalid('没有识别到域名、IP 或完整规则。')
  return result
}
