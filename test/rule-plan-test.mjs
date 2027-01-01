import assert from 'node:assert/strict'
import {changeOne,moveRuleAt,removeRuleAt,batchPlan,overlapNotes,unpackRule,splitRuleAt} from '../src/rule-plan.mjs'
import {load,serialize} from '../src/model.mjs'
import {parseRuleText,inspectRule} from '../src/rule-format.mjs'
const b=load('proxies: [{name: Test, type: direct}]\nproxy-groups: [{name: Proxy, type: select, proxies: [Test]}]\nrules: ["DOMAIN-SUFFIX,example.org,Proxy", "MATCH,DIRECT"]\n')
const rows=parseRuleText('DOMAIN-SUFFIX,example.org,DIRECT\nIP-CIDR,192.0.2.0/31,Office,no-resolve')
const options={choices:new Map([['Office',{to:'Proxy',create:true}]])}
const p=batchPlan(b.data,rows,options)
assert.equal(p.conflicts,1);assert.equal(p.added,1)
assert.deepEqual(p.config.rules,['IP-CIDR,192.0.2.0/31,Office,no-resolve',...b.data.rules])
assert.deepEqual(p.config['proxy-groups'].at(-1),{name:'Office',type:'select',proxies:['Proxy','DIRECT']})
assert.deepEqual(batchPlan(b.data,rows).unknown,['Office'])
const q=batchPlan(b.data,rows,{at:1,replace:true,choices:new Map([['Office',{to:'Proxy'}]])})
assert.deepEqual(q.config.rules,['DOMAIN-SUFFIX,example.org,DIRECT','IP-CIDR,192.0.2.0/31,Proxy,no-resolve','MATCH,DIRECT'])
assert.equal(q.updated,1)
const copy=load(serialize(b,q.config)).data
assert.deepEqual(copy,q.config)
assert.throws(()=>batchPlan(b.data,rows,{at:2}))
assert.throws(()=>batchPlan(b.data,[rows[0],{...rows[0],target:'Proxy'}]))
assert.equal(batchPlan(b.data,[rows[0],rows[0]],{replace:true}).skipped,1)
const edit=changeOne(copy,1,{...inspectRule(copy.rules[1]),noResolve:false,value:'192.0.2.2/32'},0)
assert.equal(edit.rules[0],'IP-CIDR,192.0.2.2/32,Proxy')
assert.throws(()=>changeOne(copy,-1,rows[0],0))
assert.throws(()=>changeOne(copy,-1,rows[1],1))
assert.throws(()=>moveRuleAt(copy,1,1))
assert.equal(moveRuleAt(copy,1,-1).rules[0],copy.rules[1])
assert.equal(removeRuleAt(copy,0).rules.length,2)
assert.throws(()=>removeRuleAt(copy,2))
assert.equal(b.data.rules.length,2)
assert.deepEqual([...overlapNotes(['DOMAIN-SUFFIX,example.org,Proxy','DOMAIN-SUFFIX,mail.example.org,DIRECT','IP-CIDR,192.0.2.0/24,Proxy','IP-CIDR,192.0.2.6/32,Test'])],[[1,0],[3,2]])
const plain=[
  'DOMAIN,news.example.net,DIRECT',
  'IP-CIDR,192.0.2.7/32,DIRECT,no-resolve',
  'IP-CIDR6,2001:db8::/32,DIRECT',
  'DOMAIN-SUFFIX,video.example.net,Proxy',
  'DOMAIN,shop.example.net,DIRECT',
  'IP-CIDR,198.51.100.0/24,DIRECT'
]
const batch=plain.map(inspectRule)
const packed=batchPlan(b.data,batch,{compact:true,at:1})
const first='OR,((DOMAIN,news.example.net),(IP-CIDR,192.0.2.7/32,no-resolve),(IP-CIDR6,2001:db8::/32)),DIRECT'
const last='OR,((DOMAIN,shop.example.net),(IP-CIDR,198.51.100.0/24)),DIRECT'
assert.equal(packed.added,6)
assert.equal(packed.written,3)
assert.equal(packed.insertAt,1)
assert.deepEqual(packed.config.rules,[b.data.rules[0],first,plain[3],last,b.data.rules[1]])
assert.deepEqual(packed.plainRules,[b.data.rules[0],...plain,b.data.rules[1]])
assert.deepEqual(unpackRule(first),plain.slice(0,3))
assert.deepEqual(unpackRule(last),plain.slice(4))
assert.deepEqual(unpackRule(last.replace('DIRECT','测试 (A)')),plain.slice(4).map(s=>s.replace('DIRECT','测试 (A)')))
const reloaded=load(serialize(b,packed.config)).data
assert.deepEqual(reloaded,packed.config)
const repeat=batchPlan(reloaded,batch,{compact:true})
assert.equal(repeat.skipped,6)
assert.equal(repeat.written,0)
assert.deepEqual(repeat.config,reloaded)
assert.throws(()=>changeOne(reloaded,-1,batch[1],1),/相同/)
assert.throws(()=>changeOne(reloaded,2,batch[4],1),/相同/)
assert.deepEqual(splitRuleAt(splitRuleAt(reloaded,3),1).rules,packed.plainRules)
assert.throws(()=>splitRuleAt(reloaded,2))
assert.throws(()=>splitRuleAt(reloaded,10))
const changes=[
  {...batch[0],target:'Proxy'},
  {...batch[1],noResolve:false},
  {...batch[4],target:'Proxy',replace:false},
  inspectRule('DOMAIN,upload.example.net,Proxy'),
  inspectRule('IP-CIDR6,2001:db8:abcd::/48,Proxy,no-resolve')
]
const unchanged=batchPlan(reloaded,changes.slice(0,3))
assert.deepEqual(unchanged.config,reloaded)
assert.equal(unchanged.expanded,0)
const update=batchPlan(reloaded,changes,{at:3,compact:true,replace:true})
assert.equal(update.expanded,1)
assert.equal(update.updated,2)
assert.equal(update.added,2)
assert.equal(update.written,1)
assert.equal(update.insertAt,5)
assert.equal(update.conflicts,3)
assert.deepEqual(update.config.rules,[
  b.data.rules[0],'DOMAIN,news.example.net,Proxy','IP-CIDR,192.0.2.7/32,DIRECT',plain[2],plain[3],
  'OR,((DOMAIN,upload.example.net),(IP-CIDR6,2001:db8:abcd::/48,no-resolve)),Proxy',
  last,b.data.rules[1]
])
assert.deepEqual(update.plainRules,batchPlan(reloaded,changes,{at:3,replace:true}).config.rules)
assert.deepEqual(reloaded,packed.config)
assert.deepEqual(load(serialize(b,update.config)).data,update.config)
const aliasRows=batch.map(r=>({...r,target:'Office'}))
const unified=batchPlan(b.data,aliasRows,{compact:true,...options})
assert.equal(unified.written,1)
assert.deepEqual(unpackRule(unified.config.rules[0]),plain.map(s=>s.replace(/DIRECT|Proxy/,'Office')))
const large=batchPlan(b.data,Array.from({length:101},(_,i)=>({...batch[0],value:i+'.example.net'})),{compact:true})
assert.equal(large.written,2)
assert.equal(unpackRule(large.config.rules[0]).length,100)
assert.equal(large.config.rules[1],'DOMAIN,100.example.net,DIRECT')
for(const line of [
  null,first.slice(0,-1)+' ',last.replace('OR,','AND,'),last.replace('DOMAIN','DOMAIN-REGEX'),
  last.replace('shop.example.net','shop.example.net,no-resolve'),
  last.replace('198.51.100.0/24','198.51.100.7/24'),
  last.replace('198.51.100.0/24','198.51.100.0/24,src'),
  last.replace('shop.example.net','https://shop.example.net'),
  'OR,((DOMAIN,example.org)),DIRECT',
  'OR,((DOMAIN,example.org),(OR,((DOMAIN,example.org),(DOMAIN,example.net)))),DIRECT',
  'OR,((DOMAIN,example.org),(DOMAIN,example.net)),DIRECT,extra',
  'OR,((DOMAIN,example.org),(DOMAIN,example.net))'
])assert.equal(unpackRule(line),null)
console.log('Validated rule merging, target mapping, updates, position, duplicate handling and export')
