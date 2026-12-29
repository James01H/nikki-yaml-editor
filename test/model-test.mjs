import {isDeepStrictEqual as same} from 'node:util'
import {load,serialize,readNodes,addNodes,removeItem,putGroup,clone,P,G} from '../src/model.mjs'

let tests=0, passed=0
function test(label,fn) {
  tests++
  try { fn(); passed++ } catch { console.error('FAIL',label); process.exitCode=1 }
}
function ok(value) { if(!value) throw Error() }
function eq(a,b) { ok(same(a,b)) }
function rejects(fn) { try { fn() } catch { return } throw Error() }
function round(base,c) {
  const out=serialize(base,c)
  const res=load(out)
  eq(res.data,c)
  eq(serialize(res,clone(res.data)),out)
  eq(load(base.src).data,base.data)
  return out
}
const src=`# template
base: &base {type: trojan, server: a.invalid, port: 443, password: Group}
proxies:
  - {<<: *base, name: A, routing-mark: 123, udp: false}
  - {<<: *base, name: B}
proxy-groups:
  - {name: Group, type: fallback, proxies: [A, B], interval: 60}
  - {name: Main, type: select, proxies: [Group, B], default-selected: Group}
dns:
  nameserver: ['https://dns.invalid/query#Group']
rule-providers:
  Group: {type: inline, behavior: domain, payload: [example.invalid], proxy: Group}
sub-rules:
  set: ['MATCH,Group']
rules: # preserve
  - RULE-SET,Group,Group,no-resolve
  - DOMAIN,Group,Main
  - MATCH,Main
`
const fresh=()=>load(src)
const entry={name:'C',type:'trojan',server:'c.invalid',port:443,password:'example'}
const add={node:entry,index:-1,name:'C'}
test('alias + no-op bytes',()=>{const b=fresh(); eq(round(b,b.data),src)})
test('cannot silently modify an alias through a shared anchor',()=>{
  const b=load('proxies:\n  - &one {name: A, type: trojan, server: a.invalid, port: 443, password: example}\n  - {<<: *one, name: B}\n')
  const {c}=addNodes(b.data,[{node:entry,index:0}],[])
  let out
  try { out=serialize(b,c) } catch { return } // Safe rejection is also allowed.
  eq(load(out).data,c)
})
test('replace while retaining local options',()=>{
  const b=fresh(), {c}=addNodes(b.data,[{node:entry,index:0}],[])
  eq(c[P][0],{...entry,name:'A','routing-mark':123,udp:false})
  eq(c[P][1],b.data[P][1])
  eq(c[G],b.data[G])
  const out=round(b,c)
  for(const s of ['# template','&base','*base','# preserve',src.slice(src.indexOf('  - RULE-SET,'))]) ok(out.includes(s))
  eq(addNodes(b.data,[{node:entry,index:0}],[],false).c[P][0],{...entry,name:'A'})
})
test('selective add and skip',()=>{
  const b=fresh(), {c,added,changed}=addNodes(b.data,[add,{index:-2}],[0])
  eq([added,changed],[1,0])
  eq(c[G][0].proxies,['A','B','C'])
  eq(c[G][1],b.data[G][1])
  eq(c.rules,b.data.rules)
  round(b,c)
})
test('rename group, nested and exact references only',()=>{
  const b=fresh(), c=putGroup(b.data,0,{...b.data[G][0],name:'New'})
  eq(c[G][1].proxies,['New','B'])
  eq(c[G][1]['default-selected'],'New')
  eq(c['rule-providers'].Group.proxy,'New')
  eq(c.dns.nameserver,['https://dns.invalid/query#New'])
  eq(c['sub-rules'].set,['MATCH,New'])
  eq(c.rules,['RULE-SET,Group,New,no-resolve','DOMAIN,Group,Main','MATCH,Main'])
  eq(c[P],b.data[P])
  round(b,c)
})
test('delete a group and then a node with existing replacements',()=>{
  const b=fresh()
  rejects(()=>removeItem(b.data,G,0))
  const c=removeItem(b.data,G,0,'B')
  eq(c[G][0].proxies,['B'])
  eq(c[G][0]['default-selected'],'B')
  round(b,c)
  const d=removeItem(c,P,1,'A')
  eq(d[G][0].proxies,['A'])
  eq(d.rules[0],'RULE-SET,Group,A,no-resolve')
  round(b,d)
})
test('new sections, duplicate, cyclic and missing references',()=>{
  const b=load('rules: ["MATCH,DIRECT"]\n')
  const first=addNodes(b.data,[add],[]).c
  const c=putGroup(first,-1,{name:'New',type:'select',proxies:['C']})
  round(b,c)
  rejects(()=>addNodes(c,[add],[]))
  rejects(()=>addNodes(c,[{node:entry,index:0},{node:entry,index:0}],[]))
  rejects(()=>putGroup(c,0,{...c[G][0],name:'C'}))
  for(const target of ['New','Unknown']) rejects(()=>serialize(b,putGroup(c,0,{...c[G][0],proxies:[target]})))
})
test('node YAML formats and malformed input',()=>{
  for(const value of [entry,[entry],{proxies:[entry]}]) eq(readNodes(JSON.stringify(value)),[entry])
  for(const value of ['', 'https://example.invalid', JSON.stringify({...entry,port:65536})]) rejects(()=>readNodes(value))
  for(const value of ['rules: []\nrules: []','rules: {}','proxies: [*missing]','proxies: []\n---\nrules: []']) rejects(()=>load(value))
})
console.log('Model regression',passed+'/'+tests)
