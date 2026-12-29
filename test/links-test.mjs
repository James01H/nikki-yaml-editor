import assert from 'node:assert/strict'
import {parseLinks} from '../src/links.mjs'
const id='00000000-0000-4000-8000-000000000001'
const l='vless://'+id+'@example.org:443'
const link=l+'?encryption=none&security=tls&sni=sni.example.org&fp=chrome&alpn=h2%2Chttp%2F1.1&type=ws&host=ws.example.org&path=%2Ffoo%3Ftoken%3D5#%E4%B8%8A%E6%B5%B7'
const [v,v2]=parseLinks('# demo\r\n'+link+'\n\n'+link)
assert.deepEqual(v,v2)
assert.deepEqual(v,{name:'上海',type:'vless',server:'example.org',port:443,uuid:id,'client-fingerprint':'chrome',alpn:['h2','http/1.1'],tls:true,udp:true,servername:'sni.example.org',network:'ws','ws-opts':{path:'/foo?token=5',headers:{Host:'ws.example.org'}}})
const one=s=>parseLinks(s)[0]
const hy=one('hy2://user:p%40ss@host.example.org:8000-9000,9443/?sni=cert.example.org&pinSHA256=demo&obfs=salamander&obfs-password=hide&insecure=false#demo')
assert.equal(hy.password,'user:p@ss')
assert.equal(hy.port,8000)
assert.equal(hy.ports,'8000-9000,9443')
assert.equal(hy.sni,'cert.example.org')
assert.equal(hy['skip-cert-verify'],false)
assert.equal(hy.fingerprint,'demo')
assert.equal(one('hysteria2://demo@[2001:db8::1]/').port,443)
assert.equal(one('trojan://pa%3Ass%2B@[2001:db8::1]:443?peer=domain.example.org&allowInsecure=1&type=grpc&serviceName=dev').password,'pa:ss+')
assert.equal(one(l+'?type=ws&path=%2Fdemo%3Fed%3D2048%26token%3D1')['ws-opts']['max-early-data'],2048)
assert.equal(one(l+'?type=ws&path=%2Fdemo%3Fed%3D2048%26token%3D1')['ws-opts'].path,'/demo?token=1')
assert.equal(one(l+'?type=grpc&security=tls&serviceName=dev')['grpc-opts']['grpc-service-name'],'dev')
assert.equal(one(l+'?security=reality&sni=example.org&pbk='+'a'.repeat(43)+'&sid=b23a&flow=xtls-rprx-vision&spx=%2F')['reality-opts']['short-id'],'b23a')
const enc=s=>Buffer.from(s).toString('base64url')
assert.equal(one('ss://'+enc('aes-256-gcm:pass:word')+'@foo.example.org:1234#one').password,'pass:word')
assert.equal(one('ss://'+enc('aes-256-gcm:pass:word@foo.example.org:1234')+'#one').password,'pass:word')
assert.equal(one('ss://aes-256-gcm:pass%2Bword@foo.example.org:1234').password,'pass+word')
const vm=one('vmess://'+enc(JSON.stringify({v:'2',ps:'日本',add:'foo.example.org',port:'443',id,aid:0,scy:'auto',net:'ws',type:'none',path:'/ws',host:'ws.example.org',tls:'tls',sni:'cert.example.org'})))
assert.equal(vm.name,'日本')
assert.equal(vm['ws-opts'].headers.Host,'ws.example.org')
assert.equal(vm.servername,'cert.example.org')
assert.equal(vm.tls,true)
for(const s of ['vless://private@example.org:443',l+'?type=xhttp',l+'?type=tcp&security=reality',l+'?type=ws&type=grpc',l+'?security=tls&insecure=value',l+'?type=tcp&private=secret',l+'?type=tcp&host=example.org',l+'?type=ws&host=ws%0a.example.org',l+'?type=tcp#%0D%0A','vmess://private','ss://private','trojan://private@example.org:90000','hy2://private@example.org:65535-1','https://example.org/private','hy2://private@[:::]:443','ss://aes-128-gcm:private@example.org:443?plugin=private','trojan://private@example.org:0','vless://'+id+'@example.org','vmess://'+enc('{"host":"private", x}')]) {
  assert.throws(()=>parseLinks(link+'\n\n'+s),e=> /^第 3 行/.test(e.message)&&!/(private|example|secret|00000000)/.test(e.message))
}
console.log('OK: link formats and redacted error handling')
