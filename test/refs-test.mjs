import assert from 'node:assert/strict'
import { builtins, ruleTarget, changeRuleTarget, refs, redirect, issues } from '../src/refs.mjs'

const group = (name, ...members) => ({ name, type:'select', proxies:members })
const profile = (...groups) => ({'proxy-groups':groups})
const invalid = (c,msg) => assert.ok(issues(c).some(x=>x.includes(msg)))
const valid = c => assert.deepEqual(issues(c), [])

for (const [line, expected] of [
  ['MATCH, A ','A'],
  ['AND,((NETWORK,UDP),(DST-PORT,443)),A','A'],
  ['OR,((DOMAIN,all),(NOT,((NETWORK,UDP)))),A','A'],
  ['DOMAIN-REGEX,^x{1,3}(a,b)$,A','A'],
  ['AND,((NETWORK,UDP),(IP-CIDR,0.0.0.0/0,no-resolve)),A','A'],
  // Mihomo always reads the final field for logic and regex rules.
  ['AND,((NETWORK,UDP),(DST-PORT,443)),A,no-resolve','no-resolve'],
  ['PROCESS-PATH-REGEX,^x{1,3}(a,b)$,A,no-resolve','no-resolve'],
  ['rule-set,A,A,no-resolve,src','A'],
  ['DOMAIN,abc,A','A'],
  ['IP-CIDR,0.0.0.0/0, A ,no-resolve','A'],
  ['SUB-RULE,(NETWORK,UDP),A',''],
  ['UNSUPPORTED,A,A',''],
  ['DOMAIN,abc',''],
  ['MATCH',''],
  [42,'']
]) {
  assert.equal(ruleTarget(line), expected)
  if (expected) {
    const changed = changeRuleTarget(line, '新组')
    assert.equal(ruleTarget(changed), '新组')
    assert.equal(changeRuleTarget(changed, expected), line)
  } else assert.throws(() => changeRuleTarget(line, '新组'), /策略目标/)
}
assert.equal(changeRuleTarget('RULE-SET,A, A ,no-resolve', '新组'),'RULE-SET,A, 新组 ,no-resolve')
assert.equal(changeRuleTarget('AND,((NETWORK,UDP),(IP-CIDR,0.0.0.0/0,no-resolve)),A','新组'),'AND,((NETWORK,UDP),(IP-CIDR,0.0.0.0/0,no-resolve)),新组')
for (const bad of [null,undefined,'','a,aaa','b\ncc',' abc']) assert.throws(()=>changeRuleTarget('MATCH,A',bad),/有效的策略目标/)
const c = {
  ...profile(group('A','node'),{...group('B','A','node','DIRECT'),'default-selected':'A'}),
  'proxy-providers':{A:{proxy:'A',override:{'dialer-proxy':'A'},payload:[{'dialer-proxy':'A'}]}},
  'rule-providers':{A:{proxy:'A'}},
  proxies:[{name:'node',password:'A',server:'A'},{name:'second','dialer-proxy':'A'}],
  rules:['DOMAIN,A, A  ','RULE-SET,A,A,no-resolve','SUB-RULE,(NETWORK,UDP),A','MATCH,A'],
  'sub-rules':{A:['MATCH,A']},
  listeners:[{proxy:'A','reality-config':{proxy:'A'}}],
  tunnels:[{proxy:'A'},'tcp,x:1,y:2, A '],
  ntp:{'dialer-proxy':'A'},
  dns:{nameserver:['https://A#A&h3=true','https://A#wan'], 'nameserver-policy':{A:'https://A#%41'}}
}
valid({...c,'proxy-providers':{demo:c['proxy-providers'].A}})
invalid(c,'重名')
assert.equal(refs(c,'A').length,18)
assert.ok(refs(c,'A').every(x=>!x.includes('https://')))
redirect(c,'A','DIRECT')
assert.deepEqual(c['proxy-groups'][0], group('A','node'))
assert.deepEqual(c['proxy-groups'][1], {...group('B','node','DIRECT'),'default-selected':'DIRECT'})
assert.deepEqual(c.rules,['DOMAIN,A, DIRECT  ','RULE-SET,A,DIRECT,no-resolve','SUB-RULE,(NETWORK,UDP),A','MATCH,DIRECT'])
assert.deepEqual(c['sub-rules'],{A:['MATCH,DIRECT']})
assert.deepEqual(c.dns,{nameserver:['https://A#DIRECT&h3=true','https://A#wan'],'nameserver-policy':{A:'https://A#DIRECT'}})
assert.equal(c.proxies[0].password,'A')
assert.equal(c.proxies[0].server,'A')
assert.equal(c.tunnels[1],'tcp,x:1,y:2, DIRECT ')
assert.equal(refs(c,'A').length,0)
c['proxy-groups'].shift()
valid(c)
assert.throws(()=>redirect(c,'B',''))
for (const t of builtins) invalid(profile(group(t,'DIRECT')),'重复')
invalid(profile(group('A','A')),'循环')
invalid(profile(group('A','B'),group('B','A')),'循环')
invalid({...profile(group('A','n')),proxies:[{name:'n','dialer-proxy':'A'}]},'循环')
invalid(profile(group('A','DIRECT'),group('A','REJECT')),'重复')
invalid({...profile(group('A','DIRECT')),proxies:[{name:'A'}]},'重复')
invalid(profile(group('A')),'没有成员')
invalid(profile(group('A','bad')),'不存在')
invalid(profile({...group('A','DIRECT'),'default-selected':'REJECT'}),'不在组内')
invalid(profile({...group('A','DIRECT'),'empty-fallback':'A'}),'不能指向')
invalid({rules:['MATCH,bad']},'不存在')
invalid({rules:['X,Y,Z']},'不支持')
invalid({proxies:[{name:'p','dialer-proxy':'missing'}]},'不存在')
invalid(profile({...group('A'),use:['bad']}),'代理集合')
valid(profile({...group('A'),'include-all':true}))
valid({...profile({...group('A'),use:['p'],'default-selected':'dynamic'}),'proxy-providers':{p:{}}})
valid({...profile(group('GLOBAL','DIRECT'),group('B','GLOBAL')),rules:['MATCH,GLOBAL']})
valid({rules:['MATCH,GLOBAL']})
valid(profile(group('__proto__','DIRECT'),group('constructor','__proto__')))
const columns = Array.from({length:12000},(_,i)=>group(String(i),i < 11999 ? String(i+1) : 'DIRECT'))
valid(profile(...columns))
columns[11999].proxies=['0']
invalid(profile(...columns),'循环')
console.log('Reference and cycle tests passed.')
