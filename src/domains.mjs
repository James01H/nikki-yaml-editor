import {clone, nodes, groups, rules, putGroup, limit} from './model.mjs'
import {issues, ruleTarget, changeRuleTarget, builtins} from './refs.mjs'
import {unpackRule} from './rule-plan.mjs'

const kinds = ['DOMAIN', 'DOMAIN-SUFFIX']
const fail = message => { throw new Error(message) }

// URL performs IDNA conversion locally. Reject browser URL "repairs" that could
// otherwise transform an invalid paste into a valid rule for the wrong site.
function hostname(value) {
  if (!value || /[\s\\\u0000-\u001f\u007f]/u.test(value)) return null
  const url = /^https?:\/\//i.test(value)
  const authority = url ? value.replace(/^https?:\/\//i, '').split(/[/?#]/, 1)[0] : value
  if (!authority || /[%@*+,]/u.test(authority) || authority.endsWith(':')) return null
  if (!url && /[:/?#]/.test(value)) return null
  let host
  try { host = new URL(url ? value : 'http://' + value).hostname.toLowerCase().replace(/\.$/, '') }
  catch { return null }
  if (host.length > 253 || !host.includes('.') || /^[\d.]+$/.test(host)) return null
  return host.split('.').every(s => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(s)) ? host : null
}

function parseList(text) {
  if (typeof text !== 'string' || !text.trim()) fail('请粘贴域名，每行一个。')
  if (text.length > limit) fail('域名列表过大，请分批添加。')
  let duplicates = 0
  const unique = new Set()
  for (const [i, line] of text.split(/\r\n?|\n/).entries()) {
    const s = line.trim()
    if (!s) continue
    const host = hostname(s)
    if (!host) fail('第 ' + (i + 1) + ' 行不是有效域名。请填写完整域名或 HTTP(S) 网址，不含账号、IP 或通配符。')
    if (unique.has(host)) duplicates++
    else unique.add(host)
  }
  return {domains: [...unique], duplicates}
}

function selectTarget(config, group, target) {
  if (typeof target !== 'string' || !target || target !== target.trim() || /[,\x00-\x1f\x7f]/.test(target))
    fail('请选择有效的分流目标。')
  const valid = new Set([...nodes(config), ...groups(config)].map(v=>v.name))
  if (!group) {
    if (!valid.has(target) && !builtins.includes(target)) fail('分流目标不存在，请选择已有的策略组、节点或直连。')
    return clone(config)
  }
  const p = group.proxies
  if (target !== group.name || group.type !== 'select' || !Array.isArray(p) ||
      !p.includes('DIRECT') || !p.some(n=>valid.has(n)) || p.some(n=>n!=='DIRECT'&&!valid.has(n)))
    fail('新建的手动选择组需包含 DIRECT 和至少一个现有节点或策略组。')
  const c=putGroup(config, -1, clone(group))
  const previous=new Set(issues(config))
  const problem=issues(c).find(x=>!previous.has(x))
  if(problem) fail(problem)
  return c
}

function ancestors(host, visit) {
  for (let h=host; h.includes('.'); h=h.slice(h.indexOf('.')+1)) visit(h)
}

export function planDomains(config, {text, type='DOMAIN-SUFFIX', target, position='first', group=null, move=false}={}) {
  if (!kinds.includes(type)) fail('请选择完整域名或域名后缀。')
  if (!['first','before-match'].includes(position)) fail('请重新选择匹配顺序。')
  const {domains, duplicates}=parseList(text)
  const c=selectTarget(config, group, target)
  // Inspect a flat view so overlap checks also respect the order within an OR.
  // Keep the original strings for every OR whose branches remain unchanged.
  const list=[], merged=new Map()
  for(const line of rules(c)) {
    const parts=unpackRule(line)
    if(!parts)list.push(line)
    else {
      merged.set(list.length,{line,parts})
      list.push(...parts)
    }
  }
  const match=list.findIndex(s=>/^\s*MATCH\s*,/i.test(s))
  const at=position==='first'?0:match<0?list.length:match
  const existing=[], same=new Map(), parentSuffixes=new Map()
  // Only edit the destination of rules with the identical condition.
  // Keep comments, modifiers, exceptions, sub-rules and untouched rule order.
  for (const [i,s] of list.entries()) {
    const [raw, value]=s.split(',',2)
    const kind=raw.trim().toUpperCase()
    if(!kinds.includes(kind)||!value)continue
    const name=hostname(value.trim())
    const old=ruleTarget(s)
    if(!name||!old)continue
    const rule={name,kind,old,i}
    existing.push(rule)
    if(kind===type) {
      if(!same.has(name))same.set(name,[])
      same.get(name).push(rule)
    }
    if(kind==='DOMAIN-SUFFIX'&&!parentSuffixes.has(name))parentSuffixes.set(name,rule)
  }

  const additions=[],conflicts=[],positions=new Map()
  let skipped=duplicates, moved=0
  for(const domain of domains) {
    const rows=same.get(domain)
    if(!rows) {
      positions.set(domain,at)
      additions.push(type+','+domain+','+target)
      continue
    }
    const clashes=rows.filter(r=>r.old!==target)
    for(const r of clashes)conflicts.push({domain,target:r.old})
    if(!clashes.length||move!==true) {
      skipped++
      if(!clashes.length)positions.set(domain,rows[0].i)
      continue
    }
    for(const r of clashes) {
      list[r.i]=changeRuleTarget(list[r.i],target)
      moved++
    }
    positions.set(domain,rows[0].i)
  }

  // Check explicit rules in linear passes over their DNS labels, not all pairs.
  let shadows=false, shadowed=false, behindMatch=false
  for(const [domain,index] of positions) {
    if(match>=0&&index>match)behindMatch=true
    ancestors(domain,h=>{
      const p=parentSuffixes.get(h)
      if(p && p.i<index && ruleTarget(list[p.i])!==target) shadowed=true
    })
  }
  if(type==='DOMAIN-SUFFIX') {
    for(const r of existing) {
      if(ruleTarget(list[r.i])===target)continue
      ancestors(r.name,h=>{
        if(positions.has(h)&&positions.get(h)<=r.i)shadows=true
      })
    }
  }
  const warnings=[]
  if(additions.length||moved) {
    const output=[]
    let split=0
    // Insertions are only at the head or before MATCH, never inside an OR.
    for(let i=0;i<list.length;) {
      if(i===at)for(const line of additions)output.push(line)
      const group=merged.get(i)
      if(group) {
        if(group.parts.every((s,j)=>list[i+j]===s)) {
          output.push(group.line)
          i+=group.parts.length
          continue
        }
        split++
      }
      output.push(list[i++])
    }
    if(at===list.length)for(const line of additions)output.push(line)
    c.rules=output
    if(split)warnings.push('将原位拆分 '+split+' 条 OR 合并规则，只修改所选域名的目标，其他条件保持原顺序和目标。')
  }
  if(shadows)warnings.push('域名后缀规则可能覆盖原本走其他线路的子域名或精确规则。请核对顺序，必要时改用精确匹配。')
  if(shadowed)warnings.push('前面已有优先匹配的域名后缀，部分域名可能仍走其他线路。')
  if(behindMatch)warnings.push('已有同条件规则位于 MATCH 之后，修改目标不会改变原有顺序。')
  if(c.mode && String(c.mode).toLowerCase()!=='rule')warnings.push('当前配置不是规则模式，请切换到规则模式使域名分流生效。')
  return {config:c, added:additions.length, moved, skipped, conflicts, domains, warnings}
}
