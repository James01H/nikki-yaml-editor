import {clone,groups,nodes,rules,putGroup} from './model.mjs'
import {builtins,issues} from './refs.mjs'
import {formatRule,inspectRule} from './rule-format.mjs'

export const isIP=t=>t==='IP-CIDR'||t==='IP-CIDR6'
export const knownTargets=c=>new Set([...groups(c).map(g=>g.name),...nodes(c).map(n=>n.name),...builtins,'GLOBAL'])
export function firstMatch(list){
  const i=list.findIndex(s=>/^\s*MATCH\s*,/i.test(s))
  return i<0?list.length:i
}
const key=r=>(isIP(r.type)?'IP':r.type)+','+r.value.toLowerCase()
function fail(message){throw new Error(message)}
function checkPosition(list,at){
  if(!Number.isSafeInteger(at)||at<0||at>firstMatch(list))fail('请选择有效位置。新规则须排在第一条 MATCH 之前。')
}
// Only combine adjacent new conditions. Moving a later exception across a
// different target would change Mihomo's first matching rule.
const maxBranches=100
function compactRules(lines){
  const result=[]
  let target,branches=[]
  function flush(){
    if(branches.length===1)result.push(branches[0].line)
    if(branches.length>1)result.push('OR,('+branches.map(b=>b.payload).join(',')+'),'+target)
    branches=[]
  }
  for(const line of lines){
    const [type,value,to,flag]=line.split(',')
    if(to!==target||branches.length===maxBranches)flush()
    target=to
    branches.push({line,payload:'('+type+','+value+(flag?',no-resolve':'')+')'})
  }
  flush()
  return result
}
// Recognize only the canonical, flat, reversible form emitted above. Never
// interpret nested logic, foreign options or regexes as editable conditions.
export function unpackRule(line){
  if(typeof line!=='string'||!line.startsWith('OR,(('))return null
  const end=line.lastIndexOf(',')
  if(line.slice(end-2,end)!=='))')return null
  const target=line.slice(end+1),parts=line.slice(5,end-2).split('),(')
  if(parts.length<2||parts.length>maxBranches||target!==target.trim())return null
  const lines=[]
  for(const part of parts){
    const match=/^(DOMAIN(?:-SUFFIX)?|IP-CIDR6?),([^,()]+)(,no-resolve)?$/.exec(part)
    if(!match)return null
    const [,type,value,flag='']=match
    const plain=type+','+value+','+target+flag
    const r=inspectRule(plain)
    if(!r||r.value!==value)return null
    lines.push(plain)
  }
  return lines
}
export function splitRuleAt(c,i){
  const parts=Number.isSafeInteger(i)&&unpackRule(rules(c)[i])
  if(!parts)fail('只能拆分由普通域名和 IP 条件组成的合并规则。')
  const next=clone(c)
  next.rules.splice(i,1,...parts)
  return next
}
function parseAt(list){
  const map=new Map()
  list.forEach((s,i)=>{
    const parts=unpackRule(s)
    for(const [branch,line] of (parts||[s]).entries()){
      const r=inspectRule(line)
      if(!r)continue
      const k=key(r)
      if(!map.has(k))map.set(k,[])
      map.get(k).push({row:r,index:i,parts,branch})
    }
  })
  return map
}
// Preserve order for every unmatched rule. Only an explicit choice can update
// an existing condition. Never reinterpret extended rules not supported here.
export function changeOne(c,index,row,at){
  const next=clone(c),list=next.rules??(next.rules=[])
  const out=formatRule(row)
  if(!knownTargets(c).has(row.target))fail('请先选择有效的策略组、节点或内置策略。')
  const prev=index===-1?null:inspectRule(list[index])
  if(index!==-1&&!prev)fail('此规则含高级参数，不能在普通表单中覆盖。')
  if(prev)list.splice(index,1)
  checkPosition(list,at)
  const normalized=inspectRule(out)
  if(!prev || key(prev)!==key(normalized)){
    if(parseAt(list).has(key(normalized)))fail('配置中已有相同的匹配条件。请编辑原规则，合并规则可先拆分。')
  }
  list.splice(at,0,out)
  return next
}
export function removeRuleAt(c,i){
  if(!inspectRule(rules(c)[i]))fail('无法删除此类型。')
  const out=clone(c)
  out.rules.splice(i,1)
  return out
}
export function moveRuleAt(c,i,offset){
  const list=rules(c),to=i+offset
  if(!inspectRule(list[i])||![-1,1].includes(offset)||to<0||to>=list.length||to>=firstMatch(list))fail('无法移动到这个位置。请在编辑窗口指定 MATCH 前的位置。')
  const next=clone(c)
  const [line]=next.rules.splice(i,1);next.rules.splice(to,0,line)
  return next
}
export function batchPlan(c,entries,{at=0,choices=new Map(),replace=false,compact=false}={}){
  checkPosition(rules(c),at)
  let next=clone(c)
  const targets=knownTargets(c), existing=parseAt(rules(c))
  const creates=new Set(),unknown=new Set(),seen=new Map(),adds=[],states=[]
  let updated=0,skipped=0,conflicts=0
  const pending=[],splits=new Map()
  for(const [i,input] of entries.entries()){
    if(input.skip){states.push({status:'跳过'});skipped++;continue}
    let target=input.target
    if(!targets.has(target)){
      const pick=choices.get(target)
      if(!pick||!targets.has(pick.to)){
        unknown.add(target);states.push({status:'待指定'});continue
      }
      if(pick.create){
        if(builtins.includes(pick.to)||pick.to==='GLOBAL')fail('新建同名组需要一个现有代理组或节点作为出口。')
        pending.push([target,pick.to])
      }else target=pick.to
    }
    const row={...input,target}
    const line=formatRule(row),r=inspectRule(line)
    const k=key(r)
    if(seen.has(k)){
      if(seen.get(k)!==line)fail('第 '+(input.line||i+1)+' 行与本批其他规则的条件相同，但目标或 no-resolve 不同。请取消其中一条。')
      states.push({status:'重复',target});skipped++;continue
    }
    seen.set(k,line)
    const prior=existing.get(k)
    if(!prior){adds.push(line);states.push({status:'新增',target});continue}
    if(prior.every(old=>old.row.target===target&&old.row.noResolve===r.noResolve)){
      skipped++;states.push({status:'已存在',target});continue
    }
    conflicts++
    const update=input.replace??replace
    const old=prior.map(o=>'第 '+(o.index+1)+' 条'+(o.parts?' · 更新时拆分 OR':'')+' · '+o.row.target+(o.row.noResolve?' · no-resolve':'')).join('，')
    if(!update){skipped++;states.push({status:'保留旧项',target,old});continue}
    for(const item of prior){
      if(item.row.target===target&&item.row.noResolve===r.noResolve)continue
      if(item.parts){
        // Keep old indices stable until every choice is known. All branches
        // of this OR share one freshly decoded array, separate from c.
        item.parts[item.branch]=line
        splits.set(item.index,item.parts)
      }else next.rules[item.index]=line
      updated++
    }
    states.push({status:'原位更新',target,old})
  }
  const original=rules(next)
  const before=original.slice(0,at).flatMap((s,i)=>splits.get(i)||s)
  const after=original.slice(at).flatMap((s,i)=>splits.get(at+i)||s)
  const plainRules=[...before,...adds,...after]
  const inserted=compact?compactRules(adds):adds
  next.rules=compact?[...before,...inserted,...after]:plainRules
  const appliedNames=new Set(states.filter(s=>s.status==='新增'||s.status==='原位更新').map(s=>s.target))
  for(const [name,to] of pending){
    if(creates.has(name)||!appliedNames.has(name))continue
    next=putGroup(next,-1,{name,type:'select',proxies:[to,'DIRECT']});creates.add(name)
  }
  if(!unknown.size){
    const previous=new Set(issues(c))
    const problem=issues(next).find(s=>!previous.has(s))
    if(problem)fail(problem)
  }
  return {config:next,states,unknown:[...unknown],creates:[...creates],added:adds.length,updated,skipped,conflicts,
    written:inserted.length,plainRules,insertAt:before.length,expanded:splits.size}
}
export function overlapNotes(list){
  const suffix=new Map(),nets=[],out=new Map()
  for(const [i,current] of list.entries())for(const line of unpackRule(current)||[current]){
    const r=inspectRule(line)
    if(!r)continue
    if(!isIP(r.type)){
      for(let d=r.value;d.includes('.');d=d.slice(d.indexOf('.')+1)){
        const prev=suffix.get(d)
        if(prev!==undefined&&prev!==i){out.set(i,prev);break}
      }
      if(r.type==='DOMAIN-SUFFIX'&&!suffix.has(r.value))suffix.set(r.value,i)
    }else if(r.type==='IP-CIDR'&&r.value.includes('.')){
      const [ip,p]=r.value.split('/')
      const v=ip.split('.').reduce((a,b)=>a*256+Number(b),0)
      for(let n=0;n<=+p;n++){
        const bucket=nets[n]?.get(Math.floor(v/2**(32-n)))
        if(bucket!==undefined&&bucket!==i){out.set(i,bucket);break}
      }
      const table=nets[p]??(nets[p]=new Map()),key=Math.floor(v/2**(32-p))
      if(!table.has(key))table.set(key,i)
    }
  }
  return out
}
