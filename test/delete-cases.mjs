import {nodeRemovalPlan,removeNode,G,serialize,load} from '../src/model.mjs'
import assert from 'node:assert/strict'
const b=load(`proxies:
  - { name: A, type: trojan, server: a.invalid, port: 443, password: example }
  - { name: B, type: trojan, server: b.invalid, port: 443, password: example }
  - { name: C, type: trojan, server: c.invalid, port: 443, password: example }
proxy-groups:
  - {name: 手动, type: select, proxies: [A, B], default-selected: A}
  - {name: 备用, type: select, proxies: [A], default-selected: A}
rules:
  - DOMAIN-SUFFIX,example.org,A
  - MATCH,手动
`)
const c=b.data
assert.throws(()=>removeNode(c,0),/接替/)
assert.throws(()=>removeNode(c,0,'备用'),/循环/)
assert.throws(()=>removeNode(c,0,'missing'),/不存在/)
const d=removeNode(c,0,'C')
assert.deepEqual(d[G][0].proxies,['B'])
assert.ok(!('default-selected' in d[G][0]))
assert.deepEqual(d[G][1].proxies,['C'])
assert.equal(d[G][1]['default-selected'],'C')
assert.deepEqual(d.rules,['DOMAIN-SUFFIX,example.org,C','MATCH,手动'])
assert.deepEqual(load(serialize(b,d)).data,d)
const mixed=structuredClone(c)
mixed[G][1].proxies=['A','C']
mixed.rules=['MATCH,手动']
mixed.proxies[2]['dialer-proxy']='A'
assert.throws(()=>removeNode(mixed,0),/接替/)
assert.throws(()=>removeNode(mixed,0,'C'),/循环/)
assert.equal(removeNode(mixed,0,'B').proxies[1]['dialer-proxy'],'B')
delete mixed.proxies[2]['dialer-proxy']
assert.deepEqual(nodeRemovalPlan(mixed,0).required,[])
assert.deepEqual(removeNode(mixed,0)[G].map(g=>g.proxies),[['B'],['C']])
const provider=structuredClone(c)
provider.rules=['MATCH,手动']
provider['proxy-providers']={源:{type:'file',path:'./nodes.yaml'}}
provider[G][1].use=['源']
assert.deepEqual(nodeRemovalPlan(provider,0).required,[])
assert.deepEqual(removeNode(provider,0)[G][1].use,['源'])
console.log('Passed: sole member, missing target, defaults, direct rule, dialer-proxy, cycles, dynamic providers, YAML roundtrip')
const last={proxies:[{name:'A',type:'direct'}],[G]:[{name:'Only',type:'select','include-all-proxies':true}]}
assert.throws(()=>removeNode(last,0),/接替/)
assert.deepEqual(removeNode(last,0,'REJECT')[G][0].proxies,['REJECT'])
