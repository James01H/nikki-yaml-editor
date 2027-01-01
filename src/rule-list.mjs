import {formatRule,parseMixedRules} from './rule-format.mjs'
import {isIP} from './rule-plan.mjs'
import {limit} from './model.mjs'

// Group for display only. Changing the presentation never changes the rule order.
export function buckets(items,mode) {
  const byKey=new Map()
  for(const [i,r] of items.entries()) {
    const key=mode==='source'?r.source:mode==='kind'?(isIP(r.type)?'IP 地址与网段':'域名'):'全部条件'
    if(!byKey.has(key))byKey.set(key,{key,members:[],domains:0,ips:0})
    const bucket=byKey.get(key)
    bucket.members.push(i)
    if(isIP(r.type))bucket.ips++
    else bucket.domains++
  }
  return [...byKey.values()]
}

export function assign(items,indices,target) {
  for(const i of indices) {
    const row=items[i]
    if(row.skip)continue
    row.target=target
    delete row.replace
  }
}

export function listName(value,count) {
  const clean=String(value||'').replace(/[\x00-\x1f\x7f\\/:*?"<>|\u202a-\u202e\u2066-\u2069]/gu,'-')
    .trim().replace(/\.(?:ya?ml|txt)$/i,'').replace(/^\.+|[. ]+$/g,'')
  return [...clean].slice(0,56).join('')||'分流清单-'+count+'项'
}

// This file contains only normalized match conditions, flags and destination names.
// No source URLs, node records, group definitions or other profile data are copied.
export function makeList(items,name) {
  const rows=items.filter(r=>!r.skip)
  if(!rows.length)throw Error('请至少勾选一项再保存清单。')
  const ips=rows.filter(r=>isIP(r.type)).length
  const title=listName(name,rows.length)
  const lines=['# Nikki 分流清单 · '+rows.length+' 项 · 域名 '+(rows.length-ips)+' · IP '+ips,
    '# 打开完整配置后，在「分流规则 → 批量导入 → 读取清单」中使用。']
  let last
  for(const r of rows) {
    const kind=isIP(r.type)?'IP':'域名'
    const group=JSON.stringify([r.target,kind])
    if(group!==last)lines.push('', '# '+kind+' · '+(r.target?JSON.stringify(r.target):'待指定'))
    last=group
    const value=r.target?formatRule(r):r.value
    lines.push('- '+JSON.stringify(value))
  }
  const text=lines.join('\n')+'\n'
  if(new TextEncoder().encode(text).length>limit)throw Error('清单超过 4 MB，请分批保存。')
  const check=parseMixedRules(text)
  if(rows.length!==check.length||rows.some((r,i)=>['type','value','target','noResolve'].some(k=>r[k]!==check[i][k])))
    throw Error('清单复核未通过，请检查目标名称和匹配内容。')
  return {title,text,count:rows.length}
}
