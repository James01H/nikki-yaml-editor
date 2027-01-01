import assert from 'node:assert/strict'
import {formatRule, inspectRule, parseRuleText, parseMixedRules} from '../src/rule-format.mjs'
import {load, serialize} from '../src/model.mjs'

const sample = String.raw`# Test fixture
rules:
  - DOMAIN-SUFFIX,EXAMPLE.ORG.,DIRECT\
&#x20; \- DOMAIN,media.example.org,备用\
&#32; &#x20; \- IP-CIDR,192.0.2.66/31,备用,no-resolve\
  - 'IP-CIDR,192.0.2.67/32,备用,no-resolve' # inline comment
  - "IP-CIDR6,2001:0DB8::/32,线路 #2"
  - IP-CIDR, 198.51.100.0/24, 线路 # inline comment
  DOMAIN-SUFFIX,例子.测试,线路
  domain,https://HOST.example.com:8443/path?key=omitted#unused,备用
`
const parsed = parseRuleText(sample.replaceAll('\n','\r\n'))
assert.deepEqual(parsed.map(r=>r.line),[3,4,5,6,7,8,9,10])
assert.deepEqual(parsed[2],{type:'IP-CIDR',value:'192.0.2.66/31',target:'备用',noResolve:true,line:5})
const expected=[
  'DOMAIN-SUFFIX,example.org,DIRECT',
  'DOMAIN,media.example.org,备用',
  'IP-CIDR,192.0.2.66/31,备用,no-resolve',
  'IP-CIDR,192.0.2.67/32,备用,no-resolve',
  'IP-CIDR6,2001:db8::/32,线路 #2',
  'IP-CIDR,198.51.100.0/24,线路',
  'DOMAIN-SUFFIX,xn--fsqu00a.xn--0zwm56d,线路',
  'DOMAIN,host.example.com,备用'
]
assert.deepEqual(parsed.map(formatRule),expected)
for(const [i,s] of expected.entries())assert.deepEqual(inspectRule(s),{...parsed[i],line:1})
assert.equal(formatRule({...parsed[2],noResolve:false}),'IP-CIDR,192.0.2.66/31,备用')
assert.equal(formatRule({type:'IP-CIDR6',value:'::/0',target:'DIRECT'}),'IP-CIDR6,::/0,DIRECT')
assert.equal(parseRuleText(" - 'DOMAIN,foo.test,Group ''A'''")[0].target,"Group 'A'")
assert.equal(parseRuleText('DOMAIN,a.test,新组\nDOMAIN,a.test,新组').length,2)
assert.equal(parseRuleText('IP-CIDR,203.0.113.9/32,Other Group,NO-RESOLVE')[0].noResolve,true)
assert.equal(parseRuleText('&nbsp;\\- DOMAIN,one.test,🎬 Server')[0].target,'🎬 Server')
for (const [type, values] of [
  ['IP-CIDR',['0.0.0.0/0','128.0.0.0/1','192.0.2.0/24','192.0.2.128/25','192.0.2.254/31','192.0.2.255/32']],
  ['IP-CIDR6',['::/0','8000::/1','2001:db8::/32','2001:db8:1:2::/64','2001:db8::2/127','2001:db8::f/128']]
]){
  for (const value of values){
    const s=type+','+value+',边界,no-resolve'
    assert.equal(formatRule(inspectRule(s)),s)
  }
}
for (const [type,values] of [
  ['IP-CIDR',['192.0.2.1','255.255.255.256/32','999.0.0.0/8','192.0.2.0/','192.0.2.0/24/0','192.0.2.1/31','192.0.2.0/22','192.0.2.8/28','192.0.2.0/33','192.0.02.0/24','0.0.0.0/00','1.0.0.0/0','-1.1.1.1/32','::1/128','1.2.3/12','192.0.2.1/-1']],
  ['IP-CIDR6',['::::/32','2001:db8::/129','2001:db8::1/127','2001:db8::1/0','fe80::1%eth0/128','192.0.2.0/24','2001::1::/64','[2001:db8::]/32']],
  ['DOMAIN',['192.0.2.1','example..org','*.example.org','localhost','https://user:private@foo.test/path','x.test/secret','foo bar.org']]
]){
  for(const value of values){
    const s=type+','+value+',DIRECT'
    assert.equal(inspectRule(s),null)
    assert.throws(()=>formatRule({type,value,target:'DIRECT'}))
    assert.throws(()=>parseRuleText('# skip\nrules:\n'+s),e=>e.message.includes('第 3 行')&&!/private|secret/.test(e.message))
  }
}
for (const line of ['IP-CIDR,192.0.2.0/24,X,src','IP-CIDR,192.0.2.0/24,X,no-resolve,src',
  'IP-CIDR,192.0.2.0/24,X,','DOMAIN,example.test,Y,no-resolve','DOMAIN-KEYWORD,example,X',
  'MATCH,DIRECT','RULE-SET,Docs,A','DOMAIN,a.test,','DOMAIN,a.test','AND,((NETWORK,UDP),(DST-PORT,443)),DIRECT',
  "- 'DOMAIN,b.test,A",'- "DOMAIN,a.test,A" extra','- "DOMAIN,a.test,A\\nDNS"','rules:\n# blank','',undefined]){
  assert.equal(inspectRule(line),null)
  assert.throws(()=>parseRuleText(line))
}
for(const target of ['',' ','a,b','bad\nname','a\tb'])assert.throws(()=>formatRule({...parsed[0],target}))
assert.throws(()=>formatRule({...parsed[2],noResolve:'false'}))
const base=load('proxy-groups:\n  - {name: 备用, type: select, proxies: [DIRECT]}\nrules: [ "MATCH,DIRECT" ]')
const edited={...base.data,rules:[...expected.slice(0,4),...base.data.rules]}
assert.deepEqual(load(serialize(base,edited)).data,edited)
assert.deepEqual(parseMixedRules(sample),parsed)
const mixed = parseMixedRules([
  '  - EXAMPLE.NET，192.0.2.9  例子.测试、2001:db8::1；192.0.2.0/24',
  '• https://Docs.example.net:443/guide?a=1#test,203.0.113.1;2001:db8::/32',
  '  IP-CIDR,192.0.2.10/32,Group - Alpha',
  '  IP-CIDR6,2001:db8::2/128,Group Beta,no-resolve',
  '  DOMAIN,a.test,DIRECT # comment',
  '  - IP-CIDR,198.51.100.0/24,no-resolve线路'
].join('\n'))
assert.deepEqual(mixed.map(r=>r.value),[
  'example.net','192.0.2.9/32','xn--fsqu00a.xn--0zwm56d','2001:db8::1/128','192.0.2.0/24',
  'docs.example.net','203.0.113.1/32','2001:db8::/32','192.0.2.10/32','2001:db8::2/128',
  'a.test','198.51.100.0/24'
])
assert.deepEqual(mixed.slice(0,8).map(r=>r.type),[
  'DOMAIN-SUFFIX','IP-CIDR','DOMAIN-SUFFIX','IP-CIDR6','IP-CIDR',
  'DOMAIN-SUFFIX','IP-CIDR','IP-CIDR6'
])
assert.deepEqual(mixed.map(r=>r.line),[1,1,1,1,1,2,2,2,3,4,5,6])
assert.deepEqual(mixed.map(r=>r.noResolve),[false,true,false,true,true,false,true,true,false,true,false,false])
assert.ok(mixed.slice(0,8).every(r=>r.target===''))
assert.deepEqual(mixed.slice(8).map(r=>r.target),['Group - Alpha','Group Beta','DIRECT','no-resolve线路'])
assert.deepEqual(parseMixedRules([
  '# - DOMAIN,hidden.test,DIRECT',
  '   - Domain,one.test,代理 # - DOMAIN,hidden.test,DIRECT',
  '   - "DOMAIN,two.test,Group #2" # - DOMAIN,hidden.test,DIRECT'
].join('\n')).map(formatRule),['DOMAIN,one.test,代理','DOMAIN,two.test,Group #2'])
const chat=[
  '试试把域名和 IP 一次整理好，比如这些，  - DOMAIN-SUFFIX,example.com,DIRECT\\',
  '&#x20; \\- DOMAIN,api.example.org,代理组\\',
  '&#x20; \\- IP-CIDR,192.0.2.2/31,代理组,no-resolve可以一起处理吗？也要包含IP-CIDR。'
]
for(const delim of ['\n','\r\n',' ','']){
  const rows=parseMixedRules(chat.join(delim))
  assert.deepEqual(rows.map(formatRule),[
    'DOMAIN-SUFFIX,example.com,DIRECT','DOMAIN,api.example.org,代理组','IP-CIDR,192.0.2.2/31,代理组,no-resolve'
  ])
}
for(const bad of [
  'foo.test not-a-domain 203.0.113.1','-192.0.2.3','192.0.2.3/31','192.0.2.7/33','2001:db8::1/64',
  'DOMAIN-KEYWORD,foo,DIRECT','DOMAIN-SUFFIX,foo.test','IP-CIDR,192.0.2.1/32,Other,no-resolvefoo.test',
  'IP-CIDR,192.0.2.1/32,T,no-resolve选项','IP-CIDR,192.0.2.1/32,T,no-resolve测试,错误。',
  'MATCH,DIRECT','- "foo.test\\nsecret"','http://user:secret@foo.test/path','x.test/path'
])assert.throws(()=>parseMixedRules('one.test\n'+bad),e=>e.message.includes('第 2 行')&&!e.message.includes('secret'))
for(const invalid of [null,' ','# test','rules:\n# comment'])assert.throws(()=>parseMixedRules(invalid))
console.log('Mixed rule import, formatting, CIDR validation and YAML round-trip passed')
