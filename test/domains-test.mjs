import assert from 'node:assert/strict'
import {planDomains} from '../src/domains.mjs'
import {load, serialize} from '../src/model.mjs'
import {issues} from '../src/refs.mjs'

const base=load(`mode: rule
proxies:
  - {name: A, type: trojan, server: a.invalid, port: 443, password: sample}
proxy-groups:
  - {name: 原组, type: select, proxies: [A, DIRECT]}
rules:
  - DOMAIN,internal.example.org,DIRECT
  - DOMAIN-SUFFIX,example.net,原组
  - MATCH,DIRECT
`)
const cfg=base.data
const snapshot=JSON.stringify(cfg)
const group={name:'公司网站',type:'select',proxies:['DIRECT','原组']}
const options={group,target:group.name,text:'EXAMPLE.org.\nhttps://example.org:7443/path?x=secret#ref\r\n\n例子.测试'}
const plan=planDomains(cfg,options)
assert.equal(plan.added,2)
assert.equal(plan.skipped,1)
assert.equal(plan.moved,0)
assert.deepEqual(plan.domains,['example.org','xn--fsqu00a.xn--0zwm56d'])
assert.deepEqual(plan.config.rules,['DOMAIN-SUFFIX,example.org,公司网站','DOMAIN-SUFFIX,xn--fsqu00a.xn--0zwm56d,公司网站',...cfg.rules])
assert.ok(plan.warnings.some(x=>x.includes('覆盖')))
assert.deepEqual(plan.config['proxy-groups'].at(-1),group)
assert.deepEqual(issues(plan.config),[])
const out=serialize(base,plan.config)
assert.ok(!out.includes('secret'))
assert.deepEqual(load(out).data,plan.config)
assert.equal(snapshot,JSON.stringify(cfg))

const exact={type:'DOMAIN',target:'DIRECT',text:'alpha.example.net'}
const last=planDomains(cfg,{...exact,position:'before-match'})
assert.deepEqual(last.config.rules,[...cfg.rules.slice(0,-1),'DOMAIN,alpha.example.net,DIRECT','MATCH,DIRECT'])
assert.ok(last.warnings.some(x=>x.includes('优先匹配')))
const top=planDomains(cfg,exact)
assert.equal(top.config.rules[0],'DOMAIN,alpha.example.net,DIRECT')
const noRules=planDomains({proxies:[]},exact)
assert.deepEqual(noRules.config.rules,['DOMAIN,alpha.example.net,DIRECT'])
const noMatch=planDomains({rules:['DOMAIN,foo.invalid,DIRECT']},{...exact,position:'before-match'})
assert.equal(noMatch.config.rules.at(-1),'DOMAIN,alpha.example.net,DIRECT')

const clash={text:'example.net\nExample.NET\nother.invalid',target:'DIRECT'}
const keep=planDomains(cfg,clash)
assert.deepEqual(keep.conflicts,[{domain:'example.net',target:'原组'}])
assert.equal(keep.skipped,2)
assert.equal(keep.added,1)
assert.deepEqual(keep.config.rules.slice(1),cfg.rules)
const changed=planDomains(cfg,{...clash,move:true})
assert.equal(changed.moved,1)
assert.equal(changed.skipped,1)
assert.equal(changed.config.rules[2],'DOMAIN-SUFFIX,example.net,DIRECT')
assert.deepEqual(planDomains(changed.config,clash).config,changed.config)
const tagged={rules:['MATCH,DIRECT','DOMAIN-SUFFIX, Example.net ,  REJECT  ,no-resolve']}
const moved=planDomains(tagged,{text:'example.net',target:'DIRECT',move:true})
assert.equal(moved.config.rules[1],'DOMAIN-SUFFIX, Example.net ,  DIRECT  ,no-resolve')
assert.ok(moved.warnings.some(s=>s.includes('MATCH')))
assert.equal(snapshot,JSON.stringify(cfg))

for(const text of ['*.*','*.a.example','127.0.0.1','https://127.1:123/','http://0x7f000001/','[::1]','192.168.1.1/24','host:443','worker','a.b,route','invalid.d omain','illegal_name.example','example..org','-a.org','a-.org','example.org/a/b','ftp://a.b','//abc.invalid','https://user:secret@domain.test/path','http:///a.com','https://@foo.bar','https://foo.bar:65536','x'.repeat(64)+'.net']) {
  assert.throws(()=>planDomains(cfg,{text:'first.example\n'+text,target:'DIRECT'}),e=>e.message.includes('第 2 行')&&!e.message.includes('secret'))
}
for(const opts of [{text:''},{type:'MATCH'},{target:''},{target:'unknown'},{target:'DIRECT\nbogus'},{position:'middle'},{group:{...group,proxies:['DIRECT']}},{group:{...group,proxies:['DIRECT','missing']}},{group:{...group,type:'fallback'}},{target:'原组',group:{...group,name:'原组'}}])
  assert.throws(()=>planDomains(cfg,{...options,...opts}))
const cycle={...cfg,'proxy-groups':[{name:'原组',type:'select',proxies:[group.name]}]}
assert.throws(()=>planDomains(cycle,options),/循环/)
const mixed='OR,((DOMAIN-SUFFIX,docs.example.net),(IP-CIDR,192.0.2.1/32,no-resolve),(DOMAIN,docs.example.net),(DOMAIN-SUFFIX,cdn.example.org)),原组'
const other='OR,((DOMAIN-SUFFIX,static.example.com),(DOMAIN,mail.example.net)),DIRECT'
const unsupported='OR,((DOMAIN,office.example.net),(NETWORK,UDP)),DIRECT'
const combined={...cfg,rules:[other,mixed,cfg.rules[0],unsupported,'MATCH,DIRECT']}
const subjects={text:'docs.example.net\ncdn.example.org',target:'DIRECT'}
const duplicate=planDomains(combined,{...subjects,target:'原组'})
assert.equal(duplicate.skipped,2)
assert.deepEqual(duplicate.config,combined)
const keepOR=planDomains(combined,subjects)
assert.equal(keepOR.conflicts.length,2)
assert.equal(keepOR.moved,0)
assert.equal(keepOR.skipped,2)
assert.deepEqual(keepOR.config,combined)
const extra=planDomains(combined,{text:'new.example.net',target:'DIRECT'})
assert.deepEqual(extra.config.rules.slice(1),combined.rules)
const split=planDomains(combined,{...subjects,text:subjects.text+'\nnew.example.net',position:'before-match',move:true})
assert.equal(split.added,1)
assert.equal(split.moved,2)
assert.ok(split.warnings.some(s=>s.includes('拆分 1 条 OR')))
assert.deepEqual(split.config.rules,[
  other,'DOMAIN-SUFFIX,docs.example.net,DIRECT','IP-CIDR,192.0.2.1/32,原组,no-resolve',
  'DOMAIN,docs.example.net,原组','DOMAIN-SUFFIX,cdn.example.org,DIRECT',
  cfg.rules[0],unsupported,'DOMAIN-SUFFIX,new.example.net,DIRECT','MATCH,DIRECT'
])
assert.deepEqual(load(serialize(base,split.config)).data,split.config)
const exactBranch=planDomains(combined,{text:'docs.example.net',target:'DIRECT',type:'DOMAIN',move:true})
assert.equal(exactBranch.moved,1)
assert.equal(exactBranch.config.rules[1],'DOMAIN-SUFFIX,docs.example.net,原组')
assert.equal(exactBranch.config.rules[3],'DOMAIN,docs.example.net,DIRECT')
assert.ok(exactBranch.warnings.some(s=>s.includes('优先匹配')))
assert.equal(combined.rules[1],mixed)
console.log('Domain routing tests passed')
