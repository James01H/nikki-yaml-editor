import {parseDocument,isMap,isSeq,isScalar} from 'yaml';
import {parseLinks,usesDefaultUDP} from './links.mjs';
import {refs,redirect,issues,builtins} from './refs.mjs';
export const limit=4*1024*1024;
export const P='proxies', G='proxy-groups', R='rules';
export const groups=c=>c[G]||[], nodes=c=>c.proxies||[], rules=c=>c.rules||[];
export const clone=v=>JSON.parse(JSON.stringify(v));
const own=(obj,k)=>Object.prototype.hasOwnProperty.call(obj,k);
const object=x=>!!x && Object.getPrototypeOf(x)===Object.prototype;
function fail(text){throw new Error(text)}
export function equal(a,b){
  if(a===b)return true;
  if(!a || !b || typeof a!=='object' || typeof b!=='object' || Array.isArray(a)!==Array.isArray(b))return false;
  const keys=Object.keys(a);
  return keys.length===Object.keys(b).length && keys.every(k=>own(b,k) && equal(a[k],b[k]));
}
export function checkName(s) {
  if(typeof s!=='string'||!s.trim()||s!==s.trim()||/[,\r\n\x00-\x1f\x7f]/u.test(s))fail('名称不能为空，也不能包含英文逗号、首尾空格或控制符。');
  if([...builtins,'GLOBAL'].includes(s))fail('这个名称是内置策略，请换一个名称。');
}
function shape(root){
  if(!object(root)||![P,G,R,'proxy-providers'].some(k=>own(root,k))) fail('请导入含 proxies、proxy-groups、proxy-providers 或 rules 的 Nikki / Mihomo 主配置。');
  for(const k of [P,G,R]){
    if(own(root,k)&&!Array.isArray(root[k]))fail(k+' 应为 YAML 列表。空列表请写成 []。');
    if(k===R){if(rules(root).some(v=>typeof v!=='string'))fail('rules 必须是字符串列表。');continue}
    (root[k]||[]).forEach((n,i)=>{
      if(!object(n)||typeof n.name!=='string'||!n.name.trim()||typeof n.type!=='string'||!n.type)fail(k+' 的第 '+(i+1)+' 项缺少有效的 name 或 type。');
      if(k===G)for(const f of [P,'use'])if(n[f]!=null&&(!Array.isArray(n[f])||n[f].some(s=>typeof s!=='string')))fail('第 '+(i+1)+' 个策略组的 '+f+' 应为名称列表。');
    })
  }
  for(const k of ['proxy-providers','rule-providers','sub-rules'])if(root[k]!=null&&!object(root[k]))fail(k+' 应为 YAML 映射。');
  return root;
}
function parse(src){
  if(!src||!src.trim()) fail('文件或输入内容为空。');
  if(src.length>limit)fail('文件过大，请使用 4 MB 以内的 YAML。');
  let doc, obj;
  try{doc=parseDocument(src,{merge:true,prettyErrors:false,logLevel:'error',strict:true,uniqueKeys:true})}
  catch{fail('YAML 解析失败，请检查缩进、引号和文档结构。')}
  const e=doc.errors[0]||doc.warnings[0];
  if(e){const line=src.slice(0,e.pos?.[0]||0).split('\n').length;fail('第 '+line+' 行附近'+(e.code==='DUPLICATE_KEY'?'有重复的键。':'无法解析（'+e.code+'）。请检查 YAML 格式。'))}
  try{obj=doc.toJS({maxAliasCount:1500})}catch{fail('无法展开 YAML 锚点，请检查别名引用或先展开配置。')}
  let count=0,size=0;
  function visit(v,d){
    if(++count>180000||d>80||(size+=typeof v==='string'?v.length:0)>limit*3)fail('配置嵌套过深或展开后过大，请简化锚点。');
    if(typeof v==='number'&&(!Number.isFinite(v)||(Number.isInteger(v)&&!Number.isSafeInteger(v))))fail('发现无法安全保存的数值，请给长数字加上引号。');
    if(!v||typeof v!=='object')return;
    if(!Array.isArray(v)&&!object(v))fail('不支持此 YAML 数据类型。');
    for(const key of Object.keys(v)){
      if(['__proto__','constructor','prototype'].includes(key))fail('配置含有不支持的特殊键。');
      visit(v[key],d+1)
    }
  }
  visit(obj,0);
  return {doc, data:clone(obj)};
}
export function load(src){
  const parsed=parse(src);
  shape(parsed.data);
  return {...parsed,src};
}
// Change the original syntax tree selectively, retaining comment nodes and flow style.
function patch(doc,node,before,after,key=''){
  if(equal(before,after))return node;
  if(isSeq(node)&&Array.isArray(before)&&Array.isArray(after)){
    const old=node.items.slice(), used=new Set();
    const byName=before.every(v=>object(v)&&typeof v.name==='string')&&[P,G].includes(key);
    const index=byName || before.every(v=>typeof v==='string')?new Map(before.map((v,i)=>[byName?v.name:v,i])):null;
    node.items=after.map((v,i)=>{
      let j=index?.get(byName?v.name:v);
      if(j===undefined&&!byName&&i<old.length&&before.length===after.length&&key!==P&&!used.has(i))j=i;
      if(j===undefined||used.has(j))return doc.createNode(v);
      used.add(j);
      return patch(doc,old[j],before[j],v);
    });
    return node;
  }
  if(isMap(node)&&object(before)&&object(after)){
    const inherited=Object.keys(before).some(k=>!node.has(k));
    if(!inherited){
      for(const k of Object.keys(before))if(!own(after,k))node.delete(k);
      for(const k of Object.keys(after)){
        if(!own(before,k))node.set(k,doc.createNode(after[k]));
        else if(!equal(before[k],after[k]))node.set(k,patch(doc,node.get(k,true),before[k],after[k],k));
      }
      return node;
    }
  }
  const result=doc.createNode(after);
  if(node)for(const k of ['spaceBefore','commentBefore','comment','anchor'])if(node[k]!=null)result[k]=node[k];
  if(isScalar(node)&&isScalar(result)&&typeof node.value==='string'&&typeof after==='string'&&/^QUOTE/.test(node.type))result.type=node.type;
  return result;
}
function preserve(src,oldDoc,out,outDoc,a,b){
  if(!isMap(oldDoc.contents)||oldDoc.contents.flow||!isMap(outDoc.contents)||outDoc.contents.flow)return out;
  const changes=[];
  for(const pair of oldDoc.contents.items){
    const k=pair.key?.value;
    if(typeof k!=='string'||!own(b,k)||!equal(a[k],b[k])||!pair.value?.range)continue;
    const n=outDoc.get(k,true);
    if(!n?.range)continue;
    const [s,e]=pair.value.range;
    changes.push([n.range[0],n.range[1],src.slice(s,e)]);
  }
  for(const [s,e,val] of changes.reverse())out=out.slice(0,s)+val+out.slice(e);
  return out;
}
export function serialize(base,config){
  shape(config);
  const problems=issues(config);
  if(problems.length)fail(problems[0]);
  if(equal(base.data,config))return base.src;
  let out,again;
  try{
    const d=base.doc.clone();
    d.contents=patch(d,d.contents,base.data,config);
    out=d.toString({lineWidth:0,aliasDuplicateObjects:false});
    again=parse(out);
    const kept=preserve(base.src,base.doc,out,again.doc,base.data,config);
    if(kept!==out){try{const parsed=parse(kept);if(equal(parsed.data,config))return kept}catch{}}
  }catch{fail('无法安全写回 YAML，请检查配置大小、锚点与别名。原文件没有改动。')}
  if(!equal(again.data,config))fail('导出复核失败，可能有跨区域锚点。请先展开 YAML 锚点，原文件没有改动。');
  return out;
}
function nodeShape(n,i){
  if(!object(n)||typeof n.name!=='string'||!n.name.trim()||typeof n.type!=='string'||!n.type.trim())fail('第 '+(i+1)+' 个节点需要 name 和 type。');
  if(typeof n.server!=='string'||!n.server.trim()||!/^\d+$/.test(String(n.port))||+n.port<1||+n.port>65535)fail('第 '+(i+1)+' 个节点的 server 或 port 无效。');
  if(['vless','vmess'].includes(n.type)&&!n.uuid)fail('第 '+(i+1)+' 个节点缺少 UUID。');
  if(['hysteria2','ss','trojan'].includes(n.type)&&!n.password)fail('第 '+(i+1)+' 个节点缺少密码。');
}
export function readNodes(value){
  const src=value.trim();
  if(!src||src.length>limit)fail('请粘贴节点内容，最多 4 MB。');
  let list;
  const first=src.split(/\r\n?|\n/).find(s=>s.trim()&&!s.trim().startsWith('#'))?.trim()||'';
  if(/^(?:[a-z0-9+.-]+):\/\//i.test(first)){
    if(/^https?:/i.test(first))fail('这里不访问订阅网址。请先下载订阅文件，再导入其中的节点。');
    list=parseLinks(src);
  }else{
    const obj=parse(src).data;
    list=Array.isArray(obj)?obj:obj?.proxies??(obj?.name?[obj]:[]);
  }
  if(!Array.isArray(list)||!list.length)fail('没有识别到节点，请粘贴分享链接、单个节点或 proxies 列表。');
  if(list.length>500)fail('一次最多导入 500 个节点，请分批导入。');
  list.forEach(nodeShape);
  return list;
}
export function addNodes(cfg,entries,chosen,keep=true) {
  const c=clone(cfg), original=nodes(c);
  const targets=new Set(), taken=new Set([...original,...groups(c)].map(x=>x.name));
  if(!c[P])c[P]=original;
  const added=[];let changed=0;
  for(const {node,index,name} of entries){
    if(index===-2)continue;
    const val=clone(node);
    if(index===-1){
      checkName(name);
      if(taken.has(name))fail('新增名称重复，请修改名称或选择替换旧节点。');
      taken.add(name);added.push(name);val.name=name;original.push(val);
    }else{
      if(targets.has(index)||!nodes(cfg)[index])fail('同一个旧节点只能被替换一次。');
      targets.add(index);
      const old=original[index];val.name=old.name;
      if(keep){
        const keys=['interface-name','routing-mark','dialer-proxy','ip-version','tfo','mptcp','udp'];
        if(val.type===old.type){
          if(old['skip-cert-verify']===false&&!own(val,'skip-cert-verify'))val['skip-cert-verify']=false;
          keys.push('packet-encoding','packet-addr','xudp');
        }
        if(usesDefaultUDP(node)&&own(old,'udp'))val.udp=old.udp;
        for(const k of keys)if(own(old,k)&&!own(val,k))val[k]=old[k];
      }
      original[index]=val;changed++;
    }
  }
  if(!added.length&&!changed)fail('请至少选择一个要写入的节点。');
  if(added.length)for(const i of chosen){
    const g=groups(c)[i];
    g.proxies=[...new Set([...(g.proxies||[]),...added])];
  }
  return {c,added:added.length,changed};
}
// Drop only optional memberships. Keep mandatory references in the draft until
// the user explicitly chooses their new destination.
export function nodeRemovalPlan(cfg,i){
  const draft=clone(cfg), name=draft[P][i].name;
  if(nodes(cfg).filter(n=>n.name===name).length!==1||groups(cfg).some(g=>g.name===name))fail('名称重复，无法判断哪些策略组使用了这个节点。请先处理重名。');
  draft[P].splice(i,1);
  const cleared=[],removed=[],sole=[];
  const providers=Object.keys(draft['proxy-providers']||{});
  for(const g of groups(draft)){
    const before=g.proxies||[], remaining=before.filter(n=>n!==name);
    const dynamic=g.use?.some(p=>providers.includes(p))||
      ((g['include-all']||g['include-all-providers'])&&providers.length)||
      ((g['include-all']||g['include-all-proxies'])&&nodes(draft).length);
    if(!before.length&&!dynamic&&(g['include-all']||g['include-all-proxies'])){
      // The last implicit member is leaving. Require an explicit replacement.
      g.proxies=[name];
      sole.push(g.name);
      continue;
    }
    if(before.length!==remaining.length){
      if(!remaining.length&&!dynamic){
        sole.push(g.name);
        continue;
      }
      g.proxies=remaining;
      removed.push(g.name);
    }
    if(g['default-selected']===name){
      delete g['default-selected'];
      cleared.push(g.name);
    }
  }
  return {draft,removed,cleared,sole,required:refs(draft,name)};
}
export function removeNode(cfg,i,target=''){
  const {draft,required}=nodeRemovalPlan(cfg,i), name=cfg[P][i].name;
  if(required.length){
    if(!target||target===name)fail('还有位置需要使用这个节点，请先选择接替项。');
    redirect(draft,name,target);
  }
  const existing=new Set(issues(cfg));
  const newProblems=issues(draft).filter(s=>!existing.has(s));
  if(newProblems.length)fail(newProblems[0]);
  return draft;
}
export function removeItem(cfg,key,i,target){
  if(key===P&&!target)return removeNode(cfg,i);
  const c=clone(cfg), name=c[key][i].name;
  if(refs(c,name).length){
    if(!target||name===target)fail('请选择接替引用的策略或节点。');
    redirect(c,name,target);
  }
  c[key].splice(i,1);
  return c;
}
export function putGroup(cfg,i,group){
  const c=clone(cfg);
  if(!c[G])c[G]=[];
  if(i===-1||group.name!==c[G][i].name){
    checkName(group.name);
    if([...nodes(c),...groups(c)].some(v=>v.name===group.name))fail('这个名称已被使用，请换一个名称。');
  }
  if(i===-1)c[G].push(group);
  else{
    const orig=c[G][i];
    if(orig.name!==group.name)redirect(c,orig.name,group.name);
    c[G][i]=group;
  }
  return c;
}
