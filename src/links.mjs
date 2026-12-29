// Offline URI-to-Mihomo adapter. Never propagate URL, decoding or JSON errors,
// which may contain unredacted user input. Unsupported options fail closed.
const inferredUDP = new WeakSet()
export const usesDefaultUDP = obj => inferredUDP.has(obj)
class LinkError extends Error {}
const check = (ok, msg = '链接格式有误，请检查是否复制完整') => {
  if (!ok) throw new LinkError(msg)
}
function safe(s) {
  check(typeof s === 'string' && !/[\x00-\x1f\x7f\u2028\u2029\ufffd]/.test(s), '字段含有异常字符')
  return s
}
function decode(s) { return safe(decodeURIComponent(s)) }
function from64(str) {
  const s = str.replace(/-/g,'+').replace(/_/g,'/')
  check(/^[A-Za-z0-9+/]+={0,2}$/.test(s),'Base64 格式有误')
  return new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(s), c => c.charCodeAt(0)))
}
function number(s, min=1, max=65535) {
  check(/^\d+$/.test(s) && +s>=min && +s<=max, min ? '端口应在 1 到 65535 之间' : '数值参数无效')
  return +s
}
function id(s) {
  check(/^(?:[0-9a-f]{32}|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/i.test(s),'UUID 格式有误')
  return s
}
function bool(s) {
  check(/^(0|1|true|false)$/i.test(s), '布尔参数应为 0、1、true 或 false')
  return /^(1|true)$/i.test(s)
}
function opts(entries) {
  const data = new Map()
  for (const [k,v] of entries) {
    check(!data.has(k),'参数重复')
    data.set(k,safe(v))
  }
  return {
    take(...keys) {
      const found = keys.filter(k=>data.has(k))
      check(found.length<2,'同一选项使用了多个参数')
      const k = found[0], v=data.get(k)
      data.delete(k)
      return v || ''
    },
    done() {
      check(![...data.values()].some(Boolean),'含有不支持的参数，请改用 Mihomo 节点 YAML')
    }
  }
}
function readTLS(p,take) {
  const sni = take('sni','peer','serverName','servername')
  if(sni) {
    check(!/\s/.test(sni),'SNI 格式有误')
    p[['vless','vmess'].includes(p.type)?'servername':'sni']=sni
  }
  const alpn = take('alpn')
  if(alpn) {
    p.alpn = alpn.split(',').map(v=>v.trim())
    check(p.alpn.every(Boolean),'ALPN 格式有误')
  }
  const insecure = take('insecure','allowInsecure','allow_insecure','skip-cert-verify')
  if(insecure) p['skip-cert-verify']=bool(insecure)
  const pin = take('pcs','pinSHA256')
  if(pin) p.fingerprint=pin
  if(p.type!=='hysteria2') {
    const fp=take('fp','client-fingerprint')
    if(fp || p.type!=='vmess') p['client-fingerprint']=fp || 'chrome'
  }
}
function transport(p,take) {
  let net = (take('type','net') || 'tcp').toLowerCase()
  if(net==='raw') net='tcp'
  check(['tcp','ws','grpc','httpupgrade'].includes(net),'暂只支持 TCP、WebSocket、HTTPUpgrade 或 gRPC，请改用节点 YAML')
  check(['','none'].includes(take('headerType')),'此伪装方式请改用节点 YAML')
  p.network = net==='httpupgrade'?'ws':net
  if(net==='grpc') {
    check(['','gun'].includes(take('mode')),'此 gRPC 模式请改用节点 YAML')
    p['grpc-opts']={'grpc-service-name':take('serviceName','service-name','path')}
  }
  if(p.network!=='ws') return
  const ws = p['ws-opts'] = {path:take('path') || '/'}
  check(ws.path.startsWith('/'),'WebSocket 路径应以 / 开头')
  const host = take('host')
  if(host) {
    check(!/[\s,]/.test(host),'WebSocket Host 格式有误')
    ws.headers={Host:host}
  }
  if(net==='httpupgrade') ws['v2ray-http-upgrade']=true
  let ed=take('ed'),eh=take('eh')
  const pos=ws.path.indexOf('?')
  if(pos!==-1) {
    const other=ws.path.slice(pos+1).split('&').filter(pair=>{
      if(pair.startsWith('ed=')){ check(!ed,'WebSocket 提前数据参数重复'); ed=decode(pair.slice(3)); return false }
      if(pair.startsWith('eh=')){ check(!eh,'WebSocket 提前数据参数重复'); eh=decode(pair.slice(3)); return false }
      return true
    })
    ws.path=ws.path.slice(0,pos)+(other.length?'?'+other.join('&'):'')
  }
  if(ed && number(ed,0)) {
    if(net==='httpupgrade') ws['v2ray-http-upgrade-fast-open']=true
    else {
      ws['max-early-data']=Number(ed)
      ws['early-data-header-name']='Sec-WebSocket-Protocol'
    }
  }
  if(eh) ws['early-data-header-name']=eh
}
function readV(p,take) {
  const sec=(take('security') || (p.type==='trojan'?'tls':'none')).toLowerCase()
  check(['none','tls','reality'].includes(sec),'不支持此传输安全选项，请改用节点 YAML')
  if(p.type==='trojan') check(sec!=='none','Trojan 需要 TLS')
  else p.tls=sec!=='none'
  if(sec!=='none') readTLS(p,take)
  if(sec==='reality') {
    const pbk=take('pbk','publicKey'),sid=take('sid','shortId')
    check(/^[a-zA-Z0-9_-]{43}$/.test(pbk) && /^(?:[a-f0-9]{2}){0,8}$/i.test(sid),'请检查 Reality 公钥及短 ID')
    check(p.servername||p.sni,'Reality 链接缺少 SNI')
    p['reality-opts']={'public-key':pbk,'short-id':sid}
    const pq=take('support-x25519mlkem768')
    if(pq) p['reality-opts']['support-x25519mlkem768']=bool(pq)
    check(['','/'].includes(take('spx')),'此 Reality 路径请改用节点 YAML')
  }
  transport(p,take)
  if(p.type==='vless') {
    const enc=take('encryption'), flow=take('flow'), packet=take('packetEncoding','packet-encoding')
    check(!enc||enc==='none','此 VLESS 加密方式请改用节点 YAML')
    check(['','packet','packetaddr','xudp'].includes(packet),'不支持的 UDP 封装方式，请改用节点 YAML')
    if(packet) p['packet-encoding']=packet
    if(flow) {
      check(/^xtls-rprx-vision(?:-udp443)?$/.test(flow)&&p.network==='tcp'&&p.tls,'请检查 VLESS flow 和传输方式')
      p.flow=flow
    }
  }
}
function readHY(p,take) {
  readTLS(p,take)
  const obfs=take('obfs')
  if(obfs) {
    const key=take('obfs-password')
    check(obfs==='salamander' && key,'请检查 Hysteria2 混淆方式和密码')
    p.obfs=obfs
    p['obfs-password']=key
  }
  for(const k of ['up','down','hop-interval']) {
    const v=take(k)
    if(v) p[k]=v
  }
  const ports=take('mport','ports')
  if(ports) {
    check(!p.ports,'跳跃端口重复')
    p.ports=ports
  }
  if(p.ports) for(const range of p.ports.split(',')) {
    const [lo,hi=lo,...extra]=range.split('-')
    check(!extra.length && number(lo)<=number(hi),'跳跃端口范围有误')
  }
}
function hostName(str) {
  check(str&&!/[\s/@?#%\\]/.test(str),'服务器地址有误')
  if(str.startsWith('[')&&str.endsWith(']')) str=str.slice(1,-1)
  if(str.includes(':')) {
    check(/^\[[\da-f:]+\]$/i.test(new URL('http://['+str+']/').hostname),'IPv6 地址有误')
  } else {
    check(/^[\w.-]+$/.test(str)&&/[\w]/.test(str),'服务器地址有误，请使用 IP 或 ASCII 域名')
    if(/^[\d.]+$/.test(str)) check(str.split('.').length===4&&str.split('.').every(x=>/^\d{1,3}$/.test(x)&&+x<=255),'IPv4 地址有误')
  }
  return str
}
function vmess(raw,name) {
  const v=JSON.parse(from64(raw))
  check(v && typeof v==='object' && !Array.isArray(v),'VMess 数据格式有误')
  const {take,done}=opts(Object.entries(v).map(([k,val])=>{
    check(['string','boolean','number'].includes(typeof val),'此 VMess 格式请改用节点 YAML')
    return [k==='type'?'headerType':k==='tls'?'security':k,String(val)]
  }))
  check(['','2'].includes(take('v')),'仅支持 VMess v2 JSON')
  const ps=take('ps')
  const p={name:name||ps.trim(), type:'vmess',server:hostName(take('add')),port:number(take('port')),uuid:id(take('id')),alterId:number(take('aid')||'0',0),cipher:take('scy')||'auto',udp:true,xudp:true}
  check(['auto','aes-128-gcm','chacha20-poly1305','none','zero'].includes(p.cipher),'不支持此 VMess 加密方式')
  readV(p,take)
  done()
  return p
}
function one(line,n) {
  const m=/^([\w+-]+):\/\/([^#]*)(?:#(.*))?$/.exec(line)
  check(m,'每行请粘贴一条完整节点链接')
  let type=m[1].toLowerCase(), raw=m[2], name=decode(m[3]||'').trim()
  if(type==='hy2') type='hysteria2'
  check(['vmess','vless','trojan','hysteria2','ss'].includes(type),'暂不支持此链接，请粘贴节点链接或节点 YAML')
  check(!/\s/.test(raw),'链接含未编码的空格，请检查复制内容')
  const fallback = type.toUpperCase()+' '+n
  if(type==='vmess') {
    const p=vmess(raw,name)
    inferredUDP.add(p)
    if(!p.name) p.name=fallback
    return p
  }
  const pos=raw.indexOf('?')
  const query=pos<0?'':raw.slice(pos+1)
  let authority=(pos<0?raw:raw.slice(0,pos)).replace(/\/$/,'')
  decode(query)
  const {take,done}=opts(new URLSearchParams(query))
  const legacy=type==='ss'&&!authority.includes('@')
  if(legacy) authority=safe(from64(authority))
  const at=authority.lastIndexOf('@')
  check(at>0,'链接缺少认证信息')
  let auth=authority.slice(0,at)
  if(!legacy) {
    check(!auth.includes('@'),'认证信息中的 @ 需使用百分号编码')
    auth=decode(auth)
  }
  const address=/^(\[[\da-f:.]+\]|[^:\[\]]+)(?::([\d,-]+))?$/i.exec(authority.slice(at+1))
  check(address,'服务器或端口有误，IPv6 地址需加方括号')
  const isHy=type==='hysteria2'
  const ports=address[2] || (isHy?'443':'')
  const p={name:name||fallback,type,server:hostName(address[1]),port:number(isHy?ports.split(/[,-]/)[0]:ports)}
  if(!isHy) {
    const udp=take('udp')
    p.udp=udp?bool(udp):true
    if(!udp) inferredUDP.add(p)
  }
  if(type==='ss') {
    if(!auth.includes(':')) auth=safe(from64(auth))
    const split=auth.indexOf(':')
    check(split>0 && split<auth.length-1,'请检查 Shadowsocks 的加密方式和密码')
    p.cipher=auth.slice(0,split)
    p.password=auth.slice(split+1)
    check(/^(?:aes-(?:128|192|256)-gcm|(?:x?chacha20-ietf|x?chacha20)-poly1305|2022-blake3-(?:aes-(?:128|256)-gcm|chacha20-poly1305))$/.test(p.cipher),'此 Shadowsocks 加密方式请改用节点 YAML')
    const uot=take('uot','udp-over-tcp')
    if(uot) p['udp-over-tcp']=bool(uot)
    check(!take('plugin'),'带插件的 Shadowsocks 请改用节点 YAML')
  } else if(isHy) {
    p.password=auth
    if(/[,-]/.test(ports)) p.ports=ports
    readHY(p,take)
  } else {
    if(type==='vless') p.uuid=id(auth)
    else p.password=auth
    readV(p,take)
  }
  done()
  return p
}
export function parseLinks(text) {
  const out=[]
  for(const [i,raw] of text.split(/\r\n?|\n/).entries()) {
    const line=raw.trim()
    if(!line||line.startsWith('#')) continue
    check(out.length<500,'第 '+(i+1)+' 行，一次最多导入 500 个节点，请分批导入')
    try {out.push(one(line,i+1))}
    catch(e) {throw new Error('第 '+(i+1)+' 行，'+(e instanceof LinkError?e.message:'链接编码或格式有误，请检查是否复制完整'))}
  }
  check(out.length,'请粘贴节点链接，每行一条')
  return out
}
