// Static references in a Mihomo profile. Dynamic provider members are not expanded.
export const builtins = ['DIRECT', 'REJECT', 'REJECT-DROP', 'PASS', 'PASS-RULE', 'COMPATIBLE']
const array = a => Array.isArray(a) ? a : []
const text = s => typeof s === 'string' && !!s.trim()
const known = new Set(('DOMAIN DOMAIN-SUFFIX DOMAIN-KEYWORD DOMAIN-REGEX DOMAIN-WILDCARD GEOSITE GEOIP SRC-GEOIP IP-ASN SRC-IP-ASN IP-CIDR IP-CIDR6 SRC-IP-CIDR IP-SUFFIX SRC-IP-SUFFIX SRC-PORT DST-PORT IN-PORT DSCP PROCESS-NAME PROCESS-PATH PROCESS-NAME-REGEX PROCESS-PATH-REGEX PROCESS-NAME-WILDCARD PROCESS-PATH-WILDCARD NETWORK UID IN-TYPE IN-USER IN-NAME REMATCH-NAME AND OR NOT RULE-SET MATCH').split(' '))

// Match Mihomo rules/common.ParseRulePayload, including commas in logic and regex payloads.
function parseRule(line) {
  if (typeof line !== 'string') return null
  const fields = line.split(',')
  const type = fields[0].trim().toUpperCase()
  if (type === 'SUB-RULE') return { sub: true }
  if (!known.has(type) || fields.length < (type === 'MATCH' ? 2 : 3)) return null
  const i = type === 'MATCH' ? 1 : /^(AND|OR|NOT)$|-REGEX$/.test(type) ? fields.length - 1 : 2
  const target = fields[i].trim()
  if (!target) return null
  return { target, replace: value => swap(fields, i, value) }
}
function swap(fields, index, value) {
  const raw = fields[index]
  const pos = raw.indexOf(raw.trim())
  fields[index] = raw.slice(0, pos) + value + raw.slice(pos + raw.trim().length)
  return fields.join(',')
}
export function ruleTarget(line) { return parseRule(line)?.target || '' }
export function changeRuleTarget(line, target) {
  const rule = parseRule(line)
  if (rule?.sub) throw new Error('SUB-RULE 指向子规则表，请在表内修改策略目标')
  if (!rule) throw new Error('这条规则的格式或类型不支持修改策略目标')
  if (!text(target) || target !== target.trim() || /[,\r\n]/.test(target))
    throw new Error('请选择有效的策略目标，名称不能含英文逗号、换行或首尾空格')
  return rule.replace(target)
}

// Only inspect declared reference positions, never credentials, hostnames, regex or comments.
function walk(c, emit, invalid = () => {}) {
  const field = (obj, key, label, kind) => {
    const value = obj?.[key]
    if (value != null && value !== '') emit(value, label, to => { obj[key] = to }, kind)
  }
  for (const [i, g] of array(c['proxy-groups']).entries()) {
    const where = text(g?.name) ? '策略组「' + g.name + '」' : '第 ' + (i+1) + ' 个策略组'
    const members = array(g?.proxies)
    for (const from of new Set(members)) {
      emit(from, where, to => {
        // Preserve the relative order of surviving members, especially in fallback groups.
        g.proxies = members.includes(to) ? members.filter(n => n !== from)
          : [...new Set(members.map(n => n === from ? to : n))]
      }, 'member')
    }
    field(g, 'default-selected', where + '的默认项', 'default')
    field(g, 'empty-fallback', where + '的空组回退', 'empty')
  }
  const lines = (list, label) => {
    if (list != null && !Array.isArray(list)) return invalid(label + '应为列表')
    array(list).forEach((line, i) => {
      const rule = parseRule(line)
      const where = label + '第 ' + (i+1) + ' 条'
      if (!rule) return invalid(where + '格式或类型不支持，请先检查')
      if (!rule.sub) emit(rule.target, where, to => { list[i] = rule.replace(to) })
    })
  }
  lines(c.rules, '规则')
  Object.values(c['sub-rules'] || {}).forEach((list, i) => lines(list, '子规则 ' + (i+1) + ' · '))
  array(c.proxies).forEach((p,i) => {
    field(p, 'dialer-proxy', '节点 ' + (i+1) + ' 的前置代理')
  })
  field(c.ntp, 'dialer-proxy', 'NTP 前置代理')
  for (const [key, title] of [['proxy-providers', '代理集合'], ['rule-providers', '规则集']]) {
    Object.values(c[key] || {}).forEach((p, i) => {
      const where = title + ' ' + (i+1)
      field(p, 'proxy', where + ' 的下载代理')
      if (key === 'proxy-providers') {
        field(p, 'dialer-proxy', where + ' 的前置代理')
        field(p?.override, 'dialer-proxy', where + ' 的覆写代理')
        array(p?.payload).forEach((v,j) => field(v,'dialer-proxy', where + ' 的内联节点 ' + (j+1)))
      }
    })
  }
  array(c.listeners).forEach((l,i) => {
    const where = '监听器 ' + (i+1)
    field(l,'proxy',where)
    for (const option of ['shadow-tls','res-tls','jls-config','reality-config','tlsmirror-config','realm-opts','jls-upstream'])
      field(l?.[option], 'proxy', where + ' · ' + option)
  })
  array(c.tunnels).forEach((t,i) => {
    const where = '隧道 ' + (i+1)
    if (typeof t !== 'string') return field(t,'proxy',where)
    const fields = t.split(',')
    if (fields.length === 4 && fields[3].trim())
      emit(fields[3].trim(), where, to => { c.tunnels[i] = swap(fields,3,to) })
  })
  // A DNS fragment might also refer to an interface. Only change an exact match.
  function server(parent,key,label) {
    const value = parent?.[key]
    if (Array.isArray(value)) {
      value.forEach((v,i) => { if (typeof v === 'string') server(value,i,label + ' · ' + (i+1)) })
      return
    }
    if (typeof value !== 'string') return
    const hash = value.indexOf('#')
    if (hash < 0) return
    const parts = value.slice(hash+1).split('&')
    for (let i = parts.length - 1; i >= 0; i--) {
      let from
      try { from = decodeURIComponent(parts[i]) } catch { continue }
      if (from.includes('=')) continue
      if (from) emit(from,label,to => {
        parts[i] = encodeURIComponent(to)
        parent[key] = value.slice(0,hash+1) + parts.join('&')
      },'dns')
      break
    }
  }
  for (const key of ['nameserver','default-nameserver','fallback','direct-nameserver','proxy-server-nameserver'])
    server(c.dns,key,'DNS ' + key)
  for (const key of ['nameserver-policy','proxy-server-nameserver-policy']) {
    const obj = c.dns?.[key] || {}
    Object.keys(obj).forEach((k,i) => server(obj,k,'DNS ' + key + ' ' + (i+1)))
  }
}

export function refs(c, name) {
  const locations = []
  walk(c,(from,where) => { if (from === name) locations.push(where) })
  return locations
}
export function redirect(c, name, target) {
  if (!text(name) || !text(target)) throw new Error('请先选择替代目标')
  if (name === target) return
  walk(c,(from,where,replace) => { if (from === name) replace(target) })
}

function findCycles(edges, add) {
  // Explicit stack keeps very deep imported configurations safe.
  const done = new Set()
  for (const root of edges.keys()) {
    if (done.has(root)) continue
    const path = new Set([root])
    const stack = [[root, edges.get(root).values()]]
    while (stack.length) {
      const [node, children] = stack[stack.length - 1]
      const { value, done: end } = children.next()
      if (end) {
        done.add(node)
        path.delete(node)
        stack.pop()
      } else if (path.has(value)) {
        add('存在循环引用，请检查「' + node + '」→「' + value + '」')
      } else if (edges.has(value) && !done.has(value)) {
        path.add(value)
        stack.push([value, edges.get(value).values()])
      }
    }
  }
}

export function issues(c) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) return ['请导入有效的 YAML 配置']
  const errors = new Set()
  const add = s => errors.add(s)
  const names = new Set(builtins)
  const groupNames = new Set()
  const providers = new Set(Object.keys(c['proxy-providers'] || {}))
  const edges = new Map()
  for (const [key, label] of [['proxies','节点'], ['proxy-groups','策略组']]) {
    if (c[key] != null && !Array.isArray(c[key])) add(label + '应为列表')
    array(c[key]).forEach((v,i) => {
      if (!text(v?.name)) return add('第 ' + (i+1) + ' 个' + label + '缺少有效名称')
      const n = v.name
      const group = key === 'proxy-groups'
      if (names.has(n) || (!group && n === 'GLOBAL')) add('名称「' + n + '」重复或与内置策略同名')
      names.add(n)
      if (!group) {
        if (v['dialer-proxy']) edges.set(n, [v['dialer-proxy']])
        return
      }
      groupNames.add(n)
      const where = '策略组「' + n + '」'
      const members = array(v.proxies)
      const use = array(v.use)
      const allProviders = v['include-all'] || v['include-all-providers']
      const allNodes = v['include-all'] || v['include-all-proxies']
      const remote = allProviders ? providers.size > 0 : use.length > 0
      if (v.proxies != null && !Array.isArray(v.proxies)) add(where + '的成员应为列表')
      if (v.use != null && !Array.isArray(v.use)) add(where + '的 use 应为列表')
      if (!members.length && !remote && !allNodes) add(where + '没有成员，请添加节点或策略组')
      if (!allProviders && use.some(p => !providers.has(p))) add(where + '使用了不存在的代理集合')
      if (members.length && providers.has(n)) add(where + '与代理集合重名')
      const d = v['default-selected']
      if (d && !members.includes(d) && !remote && !(allNodes && array(c.proxies).some(p => p?.name === d)))
        add(where + '的默认项不在组内')
      edges.set(n, members)
    })
  }
  walk(c,(from,where,replace,kind) => {
    if (kind === 'default' || kind === 'dns') return
    if (!text(from)) add(where + '含有无效的引用')
    else if (!names.has(from) && !(from === 'GLOBAL' && !kind)) add(where + '引用了不存在的「' + from + '」')
    else if (kind === 'empty' && groupNames.has(from)) add(where + '不能指向策略组')
  }, add)
  findCycles(edges,add)
  return [...errors]
}
