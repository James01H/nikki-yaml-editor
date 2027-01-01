import {buckets,assign,makeList,listName} from './rule-list.mjs';
import {formatRule,parseMixedRules,inspectRule} from './rule-format.mjs';
import {isIP,knownTargets,changeOne,moveRuleAt,removeRuleAt,firstMatch,batchPlan,overlapNotes,unpackRule,splitRuleAt} from './rule-plan.mjs';
import {planDomains} from './domains.mjs';
import {icon as I,art,example} from './visual.mjs';
import {load,serialize,limit,nodes,groups,rules,clone,equal,readNodes,addNodes,removeItem,nodeRemovalPlan,removeNode,putGroup,P,G,R} from './model.mjs';
import {issues,refs,ruleTarget,changeRuleTarget,builtins} from './refs.mjs';
const $=id=>document.getElementById(id), main=$('main'), modal=$('modal'), picker=$('picker');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const btn=(id,label,kind='',ic='',attrs='')=>`<button type="button" id="${id}" class="${kind}" ${attrs}>${ic?I(ic):''}${label}</button>`;
const ib=(id,label,ic,attrs='',cls='')=>btn(id,'','iconbtn '+cls,ic,`title="${esc(label)}" aria-label="${esc(label)}" ${attrs}`);
const option=(v,label,s=false)=>`<option value="${esc(v)}"${s?' selected':''}>${esc(label)}</option>`;
const clip=s=>`<span class="clip" title="${esc(s)}">${esc(s)}</span>`;
const hint=(s,warn=false)=>`<div class="hint ${warn?'warn':''}">${I('info',16)}<div>${s}</div></div>`;
const typeNames={select:'手动选择',fallback:'故障转移','url-test':'自动测速','load-balance':'负载均衡'};
const typeText=t=>Object.hasOwn(typeNames,t)?typeNames[t]:t;
const proto=t=>t==='hysteria2'?'Hysteria2':String(t).toUpperCase();
const badge=(s,b='')=>`<span class="badge ${b}">${esc(s)}</span>`;
const on=(id,fn)=>{if($(id))$(id).onclick=fn};
let base,config,filename='',changed=false,demo=false,showHosts=false,history=[],pointer=0,tab=P,page=0,query='',timer;
const rows=40;
let problems=[];
const dirty=()=>changed&&config!==saved;
let saved;
function toast(s){const t=$('toast');t.textContent=s;t.className='active';clearTimeout(timer);timer=setTimeout(()=>t.className='',3200)}
function error(e){const el=$('dlgerr');if(!el)return toast(e.message);el.hidden=false;el.textContent=e.message||'操作失败，请检查输入。'}
function close(){modal.close();modal.innerHTML=''}
modal.oncancel=e=>{e.preventDefault();close()};
function dialog(title,html,yes,submit,opts={}){
  modal.className=opts.large?'large':'';
  modal.innerHTML=`<div class="dialogtop"><h2 id="dlgTitle">${esc(title)}</h2>${ib('close','关闭','close')}</div><div class="content"><div class="stack">${html}</div></div><div class="error" id="dlgerr" role="alert" hidden></div><div class="dialogfoot">${opts.side||'<span class="caption">'+esc(opts.note||'')+'</span>'}<div class="actions">${submit?btn('cancel',opts.back?'上一步':'取消'):''}${btn('confirm',yes,opts.danger?'delete':'primary')}</div></div>`;
  on('close',close);on('cancel',opts.back||close);
  on('confirm',async()=>{try{$('dlgerr').hidden=true;if(submit)await submit();else close()}catch(e){error(e)}});
  if(!modal.open)modal.showModal();
  modal.querySelector('.content').scrollTop=0;
  (modal.querySelector('[data-focus]')||$('close')).focus({preventScroll:true});
}
function guide(){
  dialog('使用说明',`<div class="stack guidebody">
  <section><h3>1　打开原配置</h3><p>从 Nikki 下载目前使用的完整 YAML，或直接选择 Mac 上的文件。编辑器仅在此标签页的内存中处理内容，不访问订阅网址。关闭或刷新后，未导出的更改会丢失。</p></section>
  <section><h3>2　更新节点</h3><p>在「代理节点」点「粘贴节点」，每行一条分享链接，或粘贴含 <code>proxies</code> 的 YAML。支持常见的 VLESS、Hysteria2、Trojan、Shadowsocks 和 VMess 链接。特殊插件或传输参数请用节点 YAML。</p><p class="mt">同名默认替换，保留旧名和所在组的位置。不同名可手动指定替换目标。只改入口时用「地址」，不会修改 SNI、Host 或认证参数。使用代理集合的远程成员不会在此展开。</p><p class="mt">点垃圾桶后选「直接删除」，节点会同时从各组移除。若它是某组的默认选择，将清除该默认项。只在组会变空、规则直接指向它，或其他设置仍需该节点时，才要求指定接替项。</p></section>
  <section><h3>3　管理策略组</h3><p>新增或编辑策略组，勾选节点、其他组或内置策略。故障转移按成员顺序尝试。点组名旁的「规则」查看属于该组的分流条件，也可以直接新增 IP 或域名规则。删除策略组时，如果仍有规则或其他组使用它，请指定接替项。</p></section>
  <section><h3>4　按域名切换代理或直连</h3><p>在「策略组」点「新建域名组」，输入名称和域名，再选已有代理组或节点。导入路由器后，在规则模式下打开面板，在新组里切换所选出口和 DIRECT。已有组可直接点「域名」追加。也可以在「分流规则 → 添加域名」中固定为直连。</p><p class="mt">「含子域名」覆盖域名本身及其下级域名，「仅此域名」只匹配完整主机名。已有同名规则不会被静默改写。规则从上往下匹配，列表顶部优先。</p></section>
  <section><h3>5　添加域名与 IP 规则</h3><p>在「分流规则」点「添加规则」，选择 DOMAIN、DOMAIN-SUFFIX、IP-CIDR 或 IP-CIDR6，填写匹配内容和目标。单个 IPv4 地址用 /32。no-resolve 可防止仅为这一条 IP 规则额外查询 DNS。点「批量导入」可以整段粘贴域名、IP、网段和完整规则。可按原目标、按域名和 IP 分类分配，也可统一指定一个目标。「提取现有规则」可以读取配置里可编辑的域名和 IP 条件。只改勾选项，点单项的目标名称可单独修改。</p><p class="mt">「下载清单」会把勾选项和目标名保存到本机，在另一份配置中点「批量导入 → 读取清单」即可复用。清单中不含策略组定义，仍需指定当前配置中的出口。关闭页面后，未下载的清单会丢失。</p><p class="mt">可将连续同目标的新增条件合成一条 OR 规则，每条最多 100 项。任一条件命中即采用该目标。要改其中某项时，先在列表中点「拆分」。</p><p class="mt">若缺少某个目标，可改用现有出口，或选择出口并勾选「新建同名组」。重复规则自动跳过，同条件冲突需要明确选择是否更新。箭头在完整规则列表中上下移动，编辑时也可以直接指定位置。规则顺序优先于是否更具体。</p></section>
  <section><h3>6　导出与验证</h3><p>新文件会带有时间戳，内含真实密钥，请妥善保存。编辑器会复核 YAML 和常见静态引用，排版与注释位置可能调整。保留旧版，在 Nikki 中另行上传并启用配置检查，确认正常后再切换。</p></section>
  ${hint('编辑器不会启动 Mihomo 或测试网络。动态订阅、过滤条件、内核版本及 Nikki 混入设置会影响最终行为。')}
  </div>`,'知道了');
}
$('help').innerHTML=I('help')+'使用说明';on('help',guide);
function welcome(){
  main.innerHTML=`<div class="welcome"><h1>打开 Nikki 配置</h1><p>导入原有 YAML，设置域名和 IP 分流、管理节点和策略组，再导出新文件。</p>
  <div class="paper"><div class="drop" id="drop">${art}<h2>将配置文件拖到这里</h2><p>支持 .yaml 和 .yml 文件，最大 4 MB</p>
  <div class="center">${btn('open','选择 YAML 文件','primary wide','folder')}${btn('pastecfg','粘贴配置','','clipboard')}</div></div>
  <div class="herofoot"><div class="line">${I('lock',16)}文件只在此页面处理，不会上传</div>${btn('sample','用示例体验 '+I('arrow',15),'link small')}</div></div>
  <div class="quickList">${btn('startList','先整理域名和 IP 清单','link small','clipboard')}</div>
  <div class="guide">v1.4　·　适用于 OpenWrt Nikki / Mihomo 配置</div></div>`;
  on('startList',()=>pasteRules());on('open',choose);on('sample',()=>ingest(example,'示例配置.yaml',true));on('pastecfg',()=>dialog('粘贴原配置',`<label class="field">完整 YAML<textarea id="cfgtext" rows="12" data-focus spellcheck="false" autocorrect="off" autocomplete="off" placeholder="proxies:&#10;  - name: …&#10;proxy-groups: …&#10;rules: …"></textarea></label>`,'打开配置',()=>ingest($('cfgtext').value,'Nikki.yaml'),{large:true}));
}
function choose(){picker.value='';picker.click()}
function readFile(file){if(!file||file.size>limit)throw Error('请选择一个不超过 4 MB 的配置文件。');return file.text()}
async function openFile(file,pending){
  try{const text=await readFile(file);ingest(text,file.name,false,pending)}
  catch(e){dialog('未能打开文件',`<p class="error">${esc(e.message)}</p><p class="caption">请确认选择的是 UTF-8 编码的完整 YAML。${base?'当前配置仍然保留。':''}</p>`,'知道了')}
}
picker.onchange=()=>{const pending=openWithList;openWithList=null;if(picker.files.length)openFile(picker.files[0],pending)};
picker.oncancel=()=>{openWithList=null};
for(const evt of ['dragover','dragenter'])document.addEventListener(evt,e=>{if(!e.dataTransfer.types.includes('Files'))return;e.preventDefault();if(!modal.open)$('drop')?.classList.add('over')});
document.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('drop')?.classList.remove('over')});
document.addEventListener('drop',e=>{if(!e.dataTransfer.files.length)return;e.preventDefault();$('drop')?.classList.remove('over');if(modal.open)return;if(e.dataTransfer.files.length!==1)return toast('一次请打开一个配置文件');openFile(e.dataTransfer.files[0])});
function ingest(src,name,sample=false,pending){
  const next=load(src);
  const go=()=>{
    close();base=next;config=base.data;saved=config;filename=name;demo=sample;changed=false;showHosts=false;
    history=[{value:config,note:'打开 '+filename,at:time()}];pointer=0;tab=P;ruleScope='';page=0;query='';draw();
    window.scrollTo(0,0);
    if(pending){
      seeRules();
      previewRules(pending.text,parseMixedRules(pending.text),0,pending.title)
    }
  };
  if(dirty())dialog('更换配置文件？','<p>当前配置还有未导出的更改。更换文件将清除本次编辑记录。</p>','放弃更改并打开',go,{danger:true});
  else go();
}
function time(){return new Date().toLocaleTimeString('zh-CN',{hour12:false})}
function commit(c,note){
  if(equal(c,config)){close();toast('内容相同，没有需要保存的更改');return}
  const errors=issues(c);
  if(errors.length){const diff=errors.filter(s=>!problems.includes(s));if(diff.length)throw Error(diff.slice(0,3).join('\n'))}
  history=history.slice(0,pointer+1);history.push({value:c,note,at:time()});
  if(history.length>31)history.splice(1,1);
  pointer=history.length-1;config=c;changed=true;close();query='';page=0;draw();toast(note);
}
function jump(to){
  if(to<0||to>=history.length)return;
  pointer=to;config=history[to].value;changed=config!==base.data;draw()
}
window.addEventListener('beforeunload',e=>{if(dirty()){e.preventDefault();e.returnValue=''}});
document.addEventListener('keydown',e=>{
  if(!config||modal.open||!(e.metaKey||e.ctrlKey)||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;
  if(e.key.toLowerCase()==='z'){e.preventDefault();jump(pointer+(e.shiftKey?1:-1))}
  if(e.key.toLowerCase()==='s'){e.preventDefault();download()}
});
function download(){
  try{
    const text=serialize(base,config);
    const now=new Date(), pad=x=>String(x).padStart(2,'0');
    const suffix=now.getFullYear()+[now.getMonth()+1,now.getDate()].map(pad).join('')+'-'+[now.getHours(),now.getMinutes(),now.getSeconds()].map(pad).join('');
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'application/octet-stream'}));
    a.download=(filename.replace(/\.[^.]+$/,'').replace(/-\d{8}-\d{6}$/,'')||'Nikki')+'-'+suffix+'.yaml';
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    saved=config;draw();toast('已请求下载新 YAML，请在浏览器下载列表确认。')
  }catch(e){dialog('暂时无法导出',`<div class="error">${esc(e.message)}</div><p>请修正问题，或撤销上一次编辑后再试。</p>`,'返回编辑')}
}
const names={[P]:'代理节点',[G]:'策略组',[R]:'分流规则',log:'变更记录'};
function draw(){
  if(ruleScope&&!knownTargets(config).has(ruleScope))ruleScope='';
  problems=issues(config);
  const state=dirty()?'有更改待导出':config===base.data?'原文件未改动':'已请求下载';
  const data={[P]:nodes(config),[G]:groups(config),[R]:rules(config),log:history.slice(1,pointer+1)};
  main.innerHTML=`<section class="spread worktop">
   <div class="filetitle"><div class="fileicon">${I('file',26)}</div><div><h1>${esc(filename)}</h1><div class="status">
   ${problems.length?`<span class="warntext">${I('info',14)}${problems.length} 个问题</span>`:`<span class="ok">${I('check',14)}引用检查通过</span>`}<i class="pip"></i><span>${state}</span></div></div></div>
   <div class="actions">${btn('other','更换文件','plain','folder')}<div class="minirow">${ib('undo','撤销 ⌘Z','undo',pointer?'':'disabled')}${ib('redo','重做 ⇧⌘Z','redo',pointer+1<history.length?'':'disabled')}</div>${btn('export','导出 YAML','primary','down')}</div>
  </section>
  <nav class="tabs" aria-label="编辑区域">${[[P,'nodes'],[G,'groups'],[R,'rules'],['log','history']].map(([k,ic])=>btn('t-'+k,names[k]+'<em>'+data[k].length+'</em>',tab===k?'active':'',ic,tab===k?'aria-current="page"':'')).join('')}</nav>
  ${demo?'<div class="mb">'+hint('示例使用虚构节点，仅供试用。点击「更换文件」即可导入自己的配置。')+'</div>':''}
  ${problems.length?'<div class="error mb">'+esc(problems.slice(0,5).join('\n'))+(problems.length>5?'\n另有 '+(problems.length-5)+' 项。':'')+'</div>':''}
  <section class="paper">${tab==='log'?logView():`<div class="filters"><label class="search">${I('search')}<input type="search" id="search" autocomplete="off" value="${esc(query)}" placeholder="${tab===P?'搜索节点名称或协议':tab===G?'搜索策略组或成员':'搜索规则或目标'}"></label><div class="actions">
  ${tab===P?ib('reveal',showHosts?'隐藏地址':'显示地址',showHosts?'hide':'eye')+btn('add','粘贴节点','primary','plus'):tab===G?btn('add','新增策略组','','plus')+btn('domainNew','新建域名组','primary','groups'):btn('add','添加域名','plain')+btn('newRule','添加规则','','plus')+btn('batchRules','批量导入','primary','clipboard')}</div></div>${tab===R&&ruleScope?'<div class="scopeLine"><span>当前目标　<b>'+esc(ruleScope)+'</b></span>'+btn('allRules','查看全部规则','link small')+'</div>':''}<div id="grid"></div>`}</section>
  <div class="under">${I('lock',14)}<span>${tab===P?'只显示内嵌节点，远程订阅集合保留在原配置中。':tab===G?'点「规则」为指定组添加域名或 IP 网段。需要整组切换代理和直连时，点「新建域名组」。':''} 导出的文件包含连接凭据，请妥善保管。上线前请用 Nikki 做内核检查。</span></div>`;
  on('other',choose);on('undo',()=>jump(pointer-1));on('redo',()=>jump(pointer+1));on('export',download);
  Object.keys(names).forEach(k=>on('t-'+k,()=>{tab=k;ruleScope='';query='';page=0;draw()}));
  on('reveal',()=>{showHosts=!showHosts;draw()});on('add',()=>tab===P?pasteNodes():tab===G?groupForm(-1):ruleScope?domainForm('existing',ruleScope):domainForm());on('newRule',()=>singleRule());on('batchRules',()=>pasteRules());on('allRules',()=>seeRules());on('domainNew',()=>domainForm('new'));
  if(tab!=='log'){$('search').oninput=e=>{query=e.target.value;page=0;grid()};grid()}
  else on('reset',()=>{jump(0);toast('已回到打开时的版本')});
}
function logView(){
  return `<div class="filters"><span class="caption">仅保留本次打开以来最近 30 次更改，可用 ⌘Z 撤销。</span>${btn('reset','回到原始配置','small','undo',pointer?'':'disabled')}</div>`+
    history.slice(0,pointer+1).reverse().map((e,i)=>`<div class="record"><span class="glyph">${I(i===pointer?'folder':'check')}</span><div><b>${esc(e.note)}</b><div class="caption">${esc(e.at)}</div></div></div>`).join('');
}
function grid(){
  const list=tab===P?nodes(config):tab===G?groups(config):rules(config);
  const q=query.trim().toLowerCase();
  const items=list.map((x,i)=>[x,i]).filter(([x])=>tab!==R||!ruleScope||ruleTarget(x)===ruleScope).filter(([x])=>!q||(tab===R?x:[x.name,x.type,typeText(x.type),...(x.proxies||[])].join(' ')).toLowerCase().includes(q));
  const pages=Math.max(1,Math.ceil(items.length/rows));page=Math.min(page,pages-1);
  const domainCounts=new Map(),groupCounts=new Map(),overlap=tab===R?overlapNotes(list):new Map(),endRule=tab===R?firstMatch(list):0;
  if(tab===G)for(const r of rules(config)){const t=ruleTarget(r);groupCounts.set(t,(groupCounts.get(t)||0)+1)}
  if(tab===G)for(const r of simpleLines(config))if(isDomainRule(r)){const t=ruleTarget(r);domainCounts.set(t,(domainCounts.get(t)||0)+1)}
  const heading=tab===P?['节点名称','协议','服务器地址','所在组','操作']:tab===G?['策略组名称','类型','成员','首选 / 第一项','操作']:['顺序','类型','匹配条件','目标','操作'];
  $('grid').innerHTML=!items.length?`<div class="empty">${q?'没有匹配的结果':tab===P?'未找到内嵌节点。可以粘贴新节点，原有代理集合会保留。':tab===G?'还没有策略组，点击「新增策略组」开始。':ruleScope?'该组还没有规则。点「添加规则」指定域名或 IP 网段。':'暂无分流规则。可单条添加或批量导入。'}</div>`:
  `<div class="tablebox"><table class="${tab}"><thead><tr>${heading.map(x=>'<th>'+x+'</th>').join('')}</tr></thead><tbody>
   ${items.slice(page*rows,(page+1)*rows).map(([x,i])=>{
     const edit=(title)=>btn('edit'+i,title,'link small');
     const del=ib('del'+i,'删除'+(tab===P?'节点':'策略组')+' '+x.name,'remove','','danger');
     const title=(ic,cls='')=>`<div class="rowtitle"><span class="glyph ${cls}">${I(ic,16)}</span>${clip(x.name)}</div>`;
     if(tab===P){
       const count=groups(config).filter(g=>g.proxies?.includes(x.name)).length;
       return `<tr><td>${title('server','node')}</td><td>${badge(proto(x.type),x.type==='vless'?'blue':x.type==='hysteria2'?'violet':'teal')}</td><td class="mono">${x.server?clip(showHosts?(String(x.server).includes(':')?'['+x.server+']':x.server)+(x.port?':'+x.port:''):'••••••••'):'—'}</td><td><span class="num">${count} 个</span></td>
       <td><div class="actions end">${x.server?edit('地址'):''}${btn('replace'+i,'替换','link small')}${del}</div></td></tr>`
     }
     if(tab===G){
       const dyn=x['include-all']||x['include-all-proxies']||x['include-all-providers']||x.use?.length;
       return `<tr><td>${title('groups')}</td><td>${badge(typeText(x.type),x.type==='select'?'teal':x.type==='url-test'?'blue':x.type==='fallback'?'orange':'violet')}</td><td class="num">${x.proxies?.length||0}${dyn?' + 动态':''}</td><td class="caption">${clip(x['default-selected']||x.proxies?.[0]||'—')}</td><td><div class="actions end">${btn('scope'+i,'规则 · '+(groupCounts.get(x.name)||0),'link small')}${btn('domains'+i,'域名 · '+(domainCounts.get(x.name)||0),'link small')}${edit('编辑')}${del}</div></td></tr>`
     }
     const target=ruleTarget(x),type=x.split(',')[0],fields=x.split(',');
     const cond=type.trim().toUpperCase()==='MATCH'?'其余流量':target?fields.slice(1,/^(AND|OR|NOT)$|-REGEX$/i.test(type.trim())?-1:2).join(','):x;
     const parsed=inspectRule(x),parts=unpackRule(x),earlier=overlap.get(i);
     const arrows=parsed&&!q&&!ruleScope?ib('rise'+i,'上移第 '+(i+1)+' 条','up',i===0||i>endRule?'disabled':'')+ib('sink'+i,'下移第 '+(i+1)+' 条','lower',i+1>=endRule?'disabled':''):'';
     const notice=earlier!==undefined?'第 '+(earlier+1)+' 条已覆盖此范围':i>endRule?'位于 MATCH 之后':'';
     return `<tr id="rrow${i}"><td class="mono">${i+1}</td><td>${badge(type,parsed?(isIP(parsed.type)?'blue':'teal'):'')}</td><td class="mono">${parts?'<details class="orView"><summary>'+parts.length+' 个条件 · 任一满足</summary>'+parts.map(p=>'<div>'+esc(p)+'</div>').join('')+'</details>':clip(cond)}${parsed?.noResolve?'<div class="ruleFlag">no-resolve</div>':''}${notice?'<div class="ruleWarn">'+notice+'</div>':''}</td><td>${clip(target||'—')}</td><td><div class="actions end">${arrows}${parts?btn('split'+i,'拆分','link small'):''}${target?edit(parsed?'编辑':'更换目标'):'—'}${parsed?ib('dr'+i,'删除第 '+(i+1)+' 条规则','remove','','danger'):''}</div></td></tr>`;
   }).join('')}</tbody></table></div><div class="spread tfoot"><span>共 ${items.length} ${tab===P?'个节点':tab===G?'个策略组':'条规则'}</span>
   ${pages>1?`<div class="actions">${btn('prev','上一页','small','',page?'':'disabled')}${page+1} / ${pages}${btn('next','下一页','small','',page+1<pages?'':'disabled')}</div>`:''}</div>`;
  for(const [x,i] of items.slice(page*rows,(page+1)*rows)){
    if(tab===R)on('split'+i,()=>{try{const next=splitRuleAt(config,i);commit(next,'把第 '+(i+1)+' 条合并规则拆成 '+(next.rules.length-rules(config).length+1)+' 条，目标保持不变');jumpRule(i)}catch(e){toast(e.message)}});
    on('edit'+i,()=>tab===P?address(i):tab===G?groupForm(i):singleRule(i));on('del'+i,()=>deleteForm(i));on('replace'+i,()=>pasteNodes(i));on('domains'+i,()=>domainForm('existing',x.name));on('dr'+i,()=>deleteSimpleRule(i));on('rise'+i,()=>shiftRule(i,-1));on('sink'+i,()=>shiftRule(i,1));on('scope'+i,()=>seeRules(x.name))
  }
  on('prev',()=>{page--;grid()});on('next',()=>{page++;grid()});
}
function address(i){
  const x=nodes(config)[i];
  dialog('修改入口地址',`<div class="rich">${badge(proto(x.type),'blue')}<b>${esc(x.name)}</b></div>
  <label class="field">服务器地址<input id="server" value="${esc(x.server)}" data-focus autocomplete="off" spellcheck="false" placeholder="IP 地址或域名"></label>
  ${hint('仅修改 server。端口、TLS 服务器名、WebSocket Host、凭据和组内位置均保持原样。')}`,'保存地址',()=>{
    let s=$('server').value.trim();
    if(s.startsWith('[')&&s.endsWith(']'))s=s.slice(1,-1);
    if(!s||/[\s/?#@%\\]/.test(s))throw Error('请填写 IP 地址或域名，不含协议、端口和路径。');
    try{new URL('https://'+(s.includes(':')?'['+s+']':s))}catch{throw Error('地址格式不正确，请检查后重试。')}
    const c=clone(config);c[P][i].server=s;commit(c,'更新「'+x.name+'」的入口地址')
  })
}
function pasteNodes(index=-1,previous=''){
  const single=index>=0;
  dialog(single?'替换节点':'粘贴节点',`${single?hint('替换「'+esc(nodes(config)[index].name)+'」，保留原名和组内位置。'):''}
  <label class="field">分享链接或节点 YAML<textarea id="links" rows="8" autocomplete="off" spellcheck="false" autocorrect="off" autocapitalize="none" data-focus placeholder="每行一条链接，例如 vless://… 或 hy2://…&#10;&#10;也可以粘贴 proxies: 列表或单个节点 YAML。">${esc(previous)}</textarea></label>
  <div class="spread"><div class="caption">VLESS、Hysteria2、Trojan、SS、VMess</div><input id="nodefile" type="file" accept=".txt,.yaml,.yml,.json" hidden>${btn('openlinks','读取文件','link small','folder')}</div>
  ${hint('只提取节点，不导入其他文件中的规则或策略组。下一步可逐条确认新增或替换。')}`,'识别节点',()=>{
    const text=$('links').value,list=readNodes(text);
    if(single&&list.length!==1)throw Error('替换单个节点时只需要一条链接。批量更新请使用列表上方的「粘贴节点」。');
    preview(list,index,text)
  },{large:true,note:'所有内容仅在本地解析'});
  on('openlinks',()=>$('nodefile').click());
  $('nodefile').onchange=async e=>{if(e.target.files[0])try{const t=await readFile(e.target.files[0]);if($('links'))$('links').value=t}catch(er){error(er)}}
}
function preview(list,index,text){
  const old=nodes(config), gs=groups(config), options=old.map((n,i)=>option(i,'替换 · '+n.name)).join('');
  if(list.length*old.length>100000)throw Error('新旧节点数量较多，请分批粘贴。');
  const insecure=list.some(p=>p['skip-cert-verify']);
  const assignments=list.map(n=>index>=0?index:old.findIndex(p=>p.name===n.name));
  const defaultGroup=gs.findIndex(g=>g.name==='手动选择'&&g.type==='select');
  dialog('确认节点变更',`<div class="caption">同名节点默认替换。选择替换后沿用原名及组内顺序，连接参数来自新节点。</div>
   <div class="narrow">${list.map((n,i)=>`<div class="gridrow"><div class="stack tight"><div class="rowtitle">${badge(proto(n.type),'blue')}${clip(n.name)}</div><input type="text" id="newname${i}" value="${esc(n.name)}" aria-label="第 ${i+1} 个新节点名称"></div>
   <select id="dest${i}" aria-label="第 ${i+1} 个节点操作">${option(-1,'新增节点')}${options}${option(-2,'跳过')}</select></div>`).join('')}</div>
   ${insecure?hint('有节点明确要求跳过证书验证。请确认这是你的预期设置。',true):''}
   <div id="choosegroups" class="stack tight"><div class="secrow"><b>将新增节点加入策略组</b><span class="caption">可多选，追加到组末尾</span></div>
   ${gs.length?`<div class="listbox options">${gs.map((g,i)=>`<label class="check"><input type="checkbox" class="groupchoice" value="${i}" ${i===defaultGroup?'checked':''}>${esc(g.name)}</label>`).join('')}</div>`:'<p class="caption">暂无策略组。添加后可以在「策略组」中创建。</p>'}
   <div id="nogroup" class="caption" hidden>未选择策略组。新增节点可能无法通过现有分流规则选中。</div></div>
   <div id="keepblock"><label class="check"><input id="keep" type="checkbox" checked>替换时沿用旧节点的本地选项（仅新节点未提供的字段）</label><div class="caption">包括出站接口、路由标记、前置代理、IP 版本和同协议的封包方式等。</div></div>
   <div class="rich" id="summary"></div>`,'应用变更',()=>{
     const entries=list.map((node,i)=>({node,index:+$('dest'+i).value,name:$('newname'+i).value.trim()}));
     const selected=[...modal.querySelectorAll('.groupchoice:checked')].map(x=>Number(x.value));
     const {c,added,changed}=addNodes(config,entries,selected,$('keep').checked);
     commit(c,'新增 '+added+' 个节点，替换 '+changed+' 个节点'+(added&&selected.length?'，加入 '+selected.length+' 个策略组':''));
   },{large:true,back:()=>pasteNodes(index,text)});
  function update(){
    let add=0,rep=0;
    list.forEach((n,i)=>{const v=+$('dest'+i).value;$('newname'+i).hidden=v!==-1;if(v===-1)add++;else if(v>=0)rep++});
    $('choosegroups').hidden=!add;$('keepblock').hidden=!rep;
    $('nogroup').hidden=!!modal.querySelector('.groupchoice:checked');
    $('summary').innerHTML=badge('新增 '+add,'teal')+badge('替换 '+rep,'blue')+badge('跳过 '+(list.length-add-rep));
    $('confirm').disabled=!add&&!rep;
  }
  assignments.forEach((v,i)=>{$('dest'+i).value=v;$('dest'+i).onchange=update});
  modal.querySelectorAll('.groupchoice').forEach(el=>el.onchange=update);update()
}
function targetOptions(exclude,select){
  const sections=[['策略组',groups(config).map(x=>x.name)],['代理节点',nodes(config).map(x=>x.name)],['内置策略',builtins]];
  if(select==='GLOBAL'&&!sections[0][1].includes('GLOBAL'))sections[2][1]=[...builtins,'GLOBAL'];
  return option('','请选择接替项',!select)+sections.map(([k,list])=>`<optgroup label="${k}">${list.filter(n=>n!==exclude).map(n=>option(n,n,n===select)).join('')}</optgroup>`).join('');
}
function deleteNodeForm(i){
  const name=config[P][i].name;
  let plan;
  try{plan=nodeRemovalPlan(config,i)}catch(e){return dialog('无法删除节点',hint(esc(e.message),true),'返回')}
  const {removed,cleared,required,sole}=plan, needs=required.length>0;
  const list=arr=>arr.map(s=>'「'+esc(s)+'」').join('、');
  const summary=removed.length?`<details class="details"><summary>同时从 ${removed.length} 个策略组移除</summary><div class="caption mt">${list(removed)}</div></details>`:'';
  const first=cleared.length?hint(list(cleared)+' 的默认选择会清除，组内其余成员顺序不变。',true):'';
  const blocked=needs?`<div class="stack tight">
    ${hint((sole.length?list(sole)+' 只剩这一个成员。':'')+'以下位置仍需要一个目标，请指定由谁接替。',true)}
    <div class="listbox">${required.map(s=>'<div>'+esc(s)+'</div>').join('')}</div>
    <label class="field">仅将以上位置改为<select id="target">${targetOptions(name)}</select></label></div>`:'';
  dialog('删除节点',`<p>确定从当前配置删除「<b>${esc(name)}</b>」吗？</p>
    ${summary}${first}${blocked}
    ${!needs?'<p class="caption">其余节点顺序和分流规则保持不变。原文件不会被改写。</p>':''}`,
    needs?'指定目标并删除':'直接删除',()=>{
      const t=$('target')?.value||'';
      const c=removeNode(config,i,t);
      commit(c,'删除节点「'+name+'」'+(removed.length?'，从 '+removed.length+' 个策略组移除':'')+(needs?'，必要的引用改为「'+t+'」':''));
    },{danger:true,note:'可用 ⌘Z 撤销'});
  if(needs){
    $('confirm').disabled=true;
    $('target').onchange=()=>{$('confirm').disabled=!$('target').value};
  }
}
function deleteForm(i){
  if(tab===P)return deleteNodeForm(i);
  const key=tab,x=config[key][i],type=key===G?'策略组':'节点',used=refs(config,x.name);
  dialog('删除'+type,`<p>将从配置中删除${type}「<b>${esc(x.name)}</b>」。${key===G?'组内的节点会保留。':''}</p>
  ${used.length?`<div class="stack tight"><b>发现 ${used.length} 处引用</b><div class="listbox">${used.map(s=>'<div>'+esc(s)+'</div>').join('')}</div></div>
  <label class="field">将以上引用统一改为<select id="target">${targetOptions(x.name)}</select></label>
  ${hint('若接替项已在同一组内，将保留它原有的位置。请选择符合分流意图的目标，避免误改为直连或拒绝。',true)}`:
  hint('未发现静态引用。动态筛选和外部脚本需要另行确认。')}`,used.length?'替换引用并删除':'确认删除',()=>{
    const t=$('target')?.value||'';
    const c=removeItem(config,key,i,t);
    commit(c,'删除'+type+'「'+x.name+'」'+(used.length?'，'+used.length+' 处引用改为「'+t+'」':''))
  },{danger:true,note:'可在本次编辑中撤销'})
}
function simpleLines(c){return rules(c).flatMap(s=>unpackRule(s)||s)}
function isDomainRule(line){return /^\s*DOMAIN(?:-SUFFIX)?\s*,/i.test(line)&&!!ruleTarget(line)}
let ruleScope='';
const ruleKinds=[['DOMAIN-SUFFIX','域名及子域名'],['DOMAIN','仅此域名'],['IP-CIDR','IPv4 地址或网段'],['IP-CIDR6','IPv6 地址或网段']];
const singleHelp={
 'DOMAIN-SUFFIX':['example.org','也会匹配 mail.example.org 等子域名。'],
 'DOMAIN':['mail.example.org','只匹配该完整主机名。'],
 'IP-CIDR':['192.0.2.0/24','单个 IPv4 用 /32，连续两个地址可用对齐的 /31。'],
 'IP-CIDR6':['2001:db8::/32','单个 IPv6 用 /128。']
};
function ruleModeWarning(){
  return (String(config.mode||'rule').toLowerCase()!=='rule')?hint('这份配置当前未使用规则模式。请在面板中切换到规则模式后验证分流。',true):''
}
function positionInput(list,at=0){
  const max=firstMatch(list)+1;
  return `<div class="positionLine"><label class="field">插入位置（第几条）<input type="number" min="1" max="${max}" value="${Math.min(at+1,max)}" step="1" id="rulePos" required></label>
  <div class="actions">${btn('atTop','最前面','small')}${btn('atEnd',list.length>=max?'MATCH 之前':'最后面','small')}</div></div>
  <p class="caption" id="placeHelp"></p>`
}
function linkPosition(list){
  const pos=$('rulePos'), max=firstMatch(list)+1;
  function explain(){
    const n=Number(pos.value),ok=Number.isInteger(n)&&n>=1&&n<=max;
    $('placeHelp').textContent=!ok?'请输入 1 到 '+max+' 的整数。':n===1?'规则从上往下匹配。置顶可能优先于已有例外或拦截规则。':n>list.length?'放在现有规则之后。':'放在「'+list[n-1].slice(0,85)+'」之前，更早的规则可能先匹配。';
  }
  on('atTop',()=>{pos.value=1;explain()});on('atEnd',()=>{pos.value=max;explain()});pos.oninput=explain;explain()
}
function jumpRule(i){
  if(ruleScope&&ruleTarget(rules(config)[i])!==ruleScope)ruleScope='';
  const number=ruleScope?rules(config).slice(0,i).filter(r=>ruleTarget(r)===ruleScope).length:i;
  tab=R;page=Math.floor(Math.max(0,number)/rows);draw();
  const tr=$('rrow'+i);
  if(tr){tr.classList.add('focusRule');tr.scrollIntoView({block:'nearest'})}
}
function seeRules(name=''){
  ruleScope=name;tab=R;page=0;query='';draw();
}
function ruleOptions(name){
  return targetOptions(null,name).replace('请选择接替项','请选择分流目标');
}
function singleRule(i=-1){
  const list=rules(config).slice(), editing=i!==-1,old=editing?inspectRule(list[i]):null;
  if(editing&&!old)return editRule(i);
  if(editing)list.splice(i,1);
  const seed=old||{type:'DOMAIN-SUFFIX',value:'',target:ruleScope||'',noResolve:true};
  const current=editing?Math.min(i,firstMatch(list)):0;
  dialog(editing?'编辑第 '+(i+1)+' 条规则':'添加规则',`
  <div class="cols">
    <label class="field">规则类型<select id="oneType">${ruleKinds.map(([type,title])=>option(type,type+' · '+title,type===seed.type)).join('')}</select></label>
    <label class="field">分流目标<select id="oneTarget">${ruleOptions(seed.target)}</select></label>
  </div>
  <label class="field"><span id="valueLabel">匹配内容</span><input id="oneValue" autocomplete="off" spellcheck="false" data-focus value="${esc(seed.value)}"><span id="oneHelp" class="caption"></span></label>
  <div class="stack tight" id="dnsFlag"><label class="check"><input type="checkbox" id="oneDNS" ${seed.noResolve?'checked':''}>no-resolve · 不为这条规则额外解析域名</label>
  <div class="caption">已得到的目标 IP 仍然可以匹配。若只有域名且还没有 IP，这条规则不会主动发起 DNS 查询。</div></div>
  <div class="stack tight">${positionInput(list,current)}</div>
  <div class="details"><span class="caption">写入的规则</span><div class="mono ruleCode" id="onePreview"></div></div>
  <div id="singleWarning" hidden></div>${ruleModeWarning()}
  `,editing?'保存规则':'添加规则',()=>{
    const row=getRow(),at=Number($('rulePos').value)-1;
    const next=changeOne(config,i,row,at);
    commit(next,(editing?'更新':'添加')+'第 '+(at+1)+' 条 '+row.type+' 规则，目标为「'+row.target+'」');
    jumpRule(at)
  },{large:true,note:'可在列表用上下箭头调整顺序'});
  function getRow(){return {type:$('oneType').value,value:$('oneValue').value.trim(),target:$('oneTarget').value,noResolve:isIP($('oneType').value)&&$('oneDNS').checked}}
  function refresh(){
    const row=getRow(),ip=isIP(row.type),at=Number($('rulePos').value)-1;
    $('dnsFlag').hidden=!ip;$('valueLabel').textContent=ip?'目标 IP / 前缀长度':'域名或网址';
    $('oneValue').placeholder=singleHelp[row.type][0];$('oneHelp').textContent=singleHelp[row.type][1];
    $('singleWarning').hidden=true;
    try{
      const line=formatRule(row);$('onePreview').textContent='- '+line;
      if(Number.isInteger(at)&&at>=0&&at<=firstMatch(list)&&list.length<=1800){
        const tmp=list.slice();tmp.splice(at,0,line);
        const overlaps=overlapNotes(tmp), prior=overlaps.get(at);
        const after=[...overlaps].find(([j,k])=>k===at&&j>at);
        if(prior!=null||after){
          $('singleWarning').hidden=false;
          $('singleWarning').innerHTML=hint(prior!=null?'第 '+(prior+1)+' 条规则的范围已包含此条件。若这是例外，请把它移到前面。':'这条规则的范围包含后面的第 '+(after[0]+1)+' 条，可能改变其分流。',true)
        }
      }
    }catch(e){$('onePreview').textContent=row.value&&row.target?e.message:'填写匹配内容并选择目标后可预览。'}
  }
  $('oneType').onchange=()=>{if(isIP($('oneType').value)&&(!old||!isIP(old.type)))$('oneDNS').checked=true;refresh()};
  $('oneTarget').onchange=refresh;$('oneValue').oninput=refresh;$('oneDNS').onchange=refresh;
  linkPosition(list);$('rulePos').addEventListener('input',refresh);
  for(const id of ['atTop','atEnd'])$(id).addEventListener('click',refresh);
  refresh()
}
function shiftRule(i,d){
  try{const next=moveRuleAt(config,i,d);commit(next,'将第 '+(i+1)+' 条规则移至第 '+(i+1+d)+' 条');jumpRule(i+d)}
  catch(e){toast(e.message)}
}
function deleteSimpleRule(i){
  const line=rules(config)[i];
  dialog('删除第 '+(i+1)+' 条规则',`<div class="details mono">${esc(line)}</div>${hint('只移除这一条，保留策略组和节点。删除后将继续匹配其他规则。')}`,'删除规则',()=>{
    const next=removeRuleAt(config,i);commit(next,'删除第 '+(i+1)+' 条 '+line.split(',')[0]+' 规则')
  },{danger:true,note:'可用 ⌘Z 撤销'})
}
let recentList,openWithList;
function saveList(items,name){
  const file=makeList(items,name);
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([file.text],{type:'application/octet-stream'}));
  a.download=file.title+'.yaml';document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  recentList=file;
  $('fileState').textContent='已请求下载「'+file.title+'.yaml」，含 '+file.count+' 项。请在浏览器下载列表确认。';
}
function archiveField(name,small=false){
  return `<div class="archiveBar"><div class="archiveFields"><label for="listName">留档名称</label><input id="listName" value="${esc(name)}" maxlength="56" placeholder="分流清单" autocomplete="off">${btn('saveRules','下载清单','small','down')}</div>
    <p class="caption" id="fileState" role="status">${small?'保存勾选的条件与目标，方便下次读取。':'保存条件与目标，方便下次读取。'}</p></div>`
}
function pasteRules(text='',at=0,name='',resume){
  const list=config?rules(config):[],standalone=!config;
  dialog(standalone?'整理规则清单':'批量导入规则',`
  <div class="stack tight">
    <div class="secrow pasteTop"><b>整段粘贴域名、IP 或完整规则</b><input hidden type="file" id="ruleFile" accept=".txt,.yaml,.yml"><div class="actions">${recentList?btn('lastList','上次清单 · '+recentList.count,'link small','history'):''}${standalone?'':btn('extractRules',ruleScope?'提取本组':'提取现有规则','link small','rules')}${btn('pickRules','读取清单','small','folder')}</div></div>
    <textarea id="ruleText" aria-label="规则内容" data-focus rows="8" autocomplete="off" spellcheck="false" placeholder="example.org    mail.example.net&#10;192.0.2.8    198.51.100.0/24&#10;- DOMAIN-SUFFIX,example.com,DIRECT&#10;- IP-CIDR,203.0.113.0/24,节点选择,no-resolve">${esc(text)}</textarea>
    <div id="detected" aria-live="polite" class="rich caption"></div>
    <span id="extractedNote" class="caption" hidden></span>
  </div>
  <p class="caption">地址可用空格、逗号或换行分开。域名默认含子域名，单个 IP 自动补 /32 或 /128，单独粘贴的 IP 和网段默认开启 no-resolve。完整规则建议每行一条，保留原目标和参数。</p>
  ${standalone?archiveField(name)+hint('可先下载清单，也可以选择完整 YAML，在下一步按目标或类型分配。'):'<div class="stack tight">'+positionInput(list,at)+'</div>'+ruleModeWarning()}`,standalone?'选择 YAML 并继续':'分类预览',()=>{
    const raw=$('ruleText').value,items=parseMixedRules(raw);
    if(standalone){
      recentList=openWithList=makeList(items,$('listName').value);choose();return
    }
    const idx=Number($('rulePos').value)-1;
    if(!Number.isInteger(idx)||idx<0||idx>firstMatch(list))throw Error('请将新规则放在第一条 MATCH 之前。');
    previewRules(raw,items,idx,name,raw===text?resume:null)
  },{large:true,note:standalone?'清单仅保存在你下载的文件中':'先分类，再统一或分别指定目标'});
  const input=$('ruleText'),status=$('detected');
  function detect(){
    status.classList.remove('ruleWarn');
    if(!input.value.trim()){status.textContent='粘贴后自动识别类型和原目标，也可以读取 YAML 或 TXT 清单。';return}
    try{
      const items=parseMixedRules(input.value),ipCount=items.filter(r=>isIP(r.type)).length;
      const sources=buckets(items.map(r=>({...r,source:r.target})),'source');
      status.innerHTML=badge('域名 '+(items.length-ipCount),'teal')+badge('IP '+ipCount,'blue')+
        '<span>'+sources.slice(0,5).map(b=>esc(b.key||'待指定')+' '+b.members.length).join('　')+(sources.length>5?'　… 等 '+sources.length+' 类':'')+'</span>'
    }catch(e){status.classList.add('ruleWarn');status.textContent=e.message}
  }
  let delay;
  input.oninput=()=>{$('extractedNote').hidden=true;clearTimeout(delay);delay=setTimeout(detect,170);$('dlgerr').hidden=true};
  detect();
  if(standalone){
    $('fileState').textContent='只保存识别出的条件和目标名称。没有目标的地址可在导入配置后再分配。';
    on('saveRules',()=>{try{$('dlgerr').hidden=true;saveList(parseMixedRules(input.value),$('listName').value)}catch(e){error(e)}})
  }else linkPosition(list);
  const loadList=(val,title)=>{
    if(input!==$('ruleText'))return;
    input.value=val;name=title;resume=null;$('extractedNote').hidden=true;
    if(standalone)$('listName').value=name;
    $('dlgerr').hidden=true;detect()
  };
  on('pickRules',()=>{$('ruleFile').value='';$('ruleFile').click()});
  on('lastList',()=>loadList(recentList.text,recentList.title));
  on('extractRules',()=>{
    try{
      const source=simpleLines(config).filter(s=>!ruleScope||ruleTarget(s)===ruleScope);
      const items=source.map(inspectRule).filter(Boolean);
      if(!items.length)throw Error('当前范围内没有可提取的标准域名或 IP 规则。');
      const file=makeList(items,ruleScope?'分流清单-'+ruleScope:'');
      loadList(file.text,file.title);
      const info=$('extractedNote');info.hidden=false;
      info.textContent='已提取'+(ruleScope?'本组':'配置中')+'的 '+items.length+' 个标准域名和 IP 条件，合并项已拆开。其他类型和远程规则集不在清单内。';
    }catch(e){error(e)}
  });
  $('ruleFile').onchange=async e=>{const f=e.target.files?.[0];if(f)try{loadList(await readFile(f),listName(f.name,0))}catch(err){error(err)}}
}
function previewRules(raw,parsed,at,name,resume){
  const known=knownTargets(config);
  const items=resume?.items||parsed.map(r=>({...r,source:r.target,target:r.target||ruleScope||''}));
  const original=buckets(items,'source');
  const absent=original.map(b=>b.key).filter(t=>t&&!known.has(t));
  const missingIndex=new Map(absent.map((k,i)=>[k,i]));
  const ipCount=items.filter(x=>isIP(x.type)).length;
  const choices=resume?.choices||new Map();
  let mode=resume?.mode||(original.length===1&&!original[0].key?'all':'source');
  dialog('分类预览 · '+items.length+' 项',`
  <div class="stack tight">
    <div class="secrow"><div class="rich">${badge('域名 '+(items.length-ipCount),'teal')}${badge('IP '+ipCount,'blue')}${badge('no-resolve '+items.filter(v=>v.noResolve).length,'violet')}</div>${btn('resetDest','恢复原目标','link small','undo')}</div>
    <div class="routeModes" aria-label="批量分配方式">${btn('bySource','按原目标')}${btn('byKind','按域名 / IP')}${btn('byAll','统一目标')}</div>
    <div id="bucketList" class="bucketList"></div>
    <div class="caption" id="bucketHelp"></div>
  </div>
  <div class="stack tight">
    <label id="replaceBlock" class="check" hidden><input id="updateAll" type="checkbox">更新所有同条件的冲突项，保留原位置</label>
    <label class="check"><input id="compact" type="checkbox" ${resume?.compact?'checked':''}>将相邻且目标相同的新增条件合为一条 OR 规则</label>
    <div id="mixedStats" class="rich" aria-live="polite"></div><div id="mixedNote" hidden></div>
  </div>
  <div class="stack tight">
   <div class="secrow"><b id="selectedCount"></b><div class="actions">${btn('pickAll','全选','link small')}${btn('pickNone','清空选择','link small')}</div></div>
   <div id="mixedList" class="mixedList"></div>
   <div class="secrow"><span class="caption">点目标可单独改选。新增从第 ${at+1} 条开始，保持原顺序。</span><div id="batchPager" class="actions"></div></div>
  </div>
  `,'应用规则',()=>{
    const p=plan();
    if(p.unknown.length)throw Error('请先为缺少的目标选择出口，或取消对应规则。');
    if(!p.added&&!p.updated)throw Error('没有可写入的变更。');
    let recent;
    try{recent=makeList(items,$('listName').value)}catch{}
    commit(p.config,'新增 '+p.written+' 条规则'+(p.written!==p.added?'（'+p.added+' 个条件）':'')+'，更新 '+p.updated+' 项'+(p.creates.length?'，新建 '+p.creates.length+' 个策略组':''));
    recentList=recent;
    ruleScope='';if(p.added)jumpRule(p.insertAt);else draw()
  },{large:true,side:archiveField(name,true),back:()=>pasteRules(raw,at,$('listName').value,{items,choices,mode,compact:$('compact').checked})});
  let batchPage=0;
  const perPage=60;
  const modes=[['Source','source'],['Kind','kind'],['All','all']];
  const activeRows=()=>items.slice(batchPage*perPage,(batchPage+1)*perPage).map((r,i)=>[r,i+batchPage*perPage]);
  function plan(){
    return batchPlan(config,items,{at,choices,replace:$('updateAll').checked,compact:$('compact').checked})
  }
  function clearReplace(){
    if($('updateAll').checked){$('updateAll').checked=false;items.forEach(r=>delete r.replace)}
  }
  function showBuckets(){
    for(const [id,key] of modes)$('by'+id).setAttribute('aria-pressed',String(key===mode));
    const sets=mode==='source'?original:buckets(items,mode);
    const help=mode==='source'&&absent.length?'原配置缺少部分目标。可改选已有目标，或勾选「新建同名组」，选一个代理出口与 DIRECT 一起加入新组。':'选择目标后会同时修改该类已勾选的条件。切换分配方式会保留当前选择。';
    $('bucketHelp').textContent=help;
    const controls=[];
    const lastScroll=$('bucketList').scrollTop;
    $('bucketList').innerHTML=sets.map(({key,members,domains,ips},i)=>{
      const group=mode==='source'?(missingIndex.get(key)??-1):-1,missing=group>=0;
      const picked=members.filter(k=>!items[k].skip);
      const common=new Set(picked.map(k=>items[k].target)),single=common.size===1?[...common][0]:'';
      const create=missing&&choices.has(key)&&common.has(key);
      const val=create?choices.get(key).to:known.has(single)?single:'';
      const id=missing?'map'+group:'bulk'+i;
      const prompt=!picked.length?'没有勾选项':common.size>1?'多个目标，选择以统一修改':create?'选择代理出口':single&&single!==key?single+(choices.get(single)?.to?'（新建组）':'（待指定）'):'请选择分流目标';
      controls.push({id,members,key,group,create});
      const detail=mode==='kind'?members.length+' 项':(ips&&domains?members.length+' 项 · ':'')+[domains?'域名 '+domains:'',ips?'IP '+ips:''].filter(Boolean).join(' · ');
      return `<div class="bucketRow"><div class="bucketName"><b>${esc(key||'未指定目标')}</b><span class="caption">${detail}${picked.length!==members.length?' · 已选 '+picked.length:''}</span></div>
        <select id="${id}" aria-label="${esc((key||'未指定目标')+'的分流目标')}" ${picked.length?'':'disabled'}>${ruleOptions(val).replace('请选择分流目标',esc(prompt))}</select>
        ${missing?`<label class="check"><input id="make${group}" type="checkbox" ${create?'checked':''} ${picked.length?'':'disabled'}>新建同名组</label>`:''}</div>`
    }).join('');
    $('bucketList').scrollTop=lastScroll;
    for(const {id,members,key,group,create} of controls){
      const apply=()=>{
        clearReplace();
        const selected=$(id).value;
        if(group>=0&&$('make'+group).checked){
          choices.set(key,{create:true,to:selected});
          assign(items,members,key)
        }else{
          if(group>=0&&create)choices.delete(key);
          if(selected)assign(items,members,selected);
          else for(const k of members)if(!items[k].skip)assign(items,[k],items[k].source)
        }
        refresh()
      };
      $(id).onchange=apply;
      if(group>=0)$('make'+group).onchange=apply
    }
  }
  function showRows(){
    $('mixedList').innerHTML=activeRows().map(([item,k])=>`<div class="mixedLine" id="mix${k}">
      <label class="check"><input type="checkbox" aria-label="导入第 ${k+1} 项" id="use${k}" ${!item.skip?'checked':''}><span class="num">${k+1}</span></label>
      <div class="mixRule"><div class="mono">${esc(item.value)}</div><div class="caption">${esc(item.type)}${item.noResolve?' · no-resolve':''}</div></div>
      <div id="chooseDest${k}"><button id="override${k}" class="link small ruleDest" type="button"></button></div>
      <div id="state${k}" class="ruleState"></div>
      <div id="conflict${k}" class="conflictNote" hidden></div>
    </div>`).join('');
    $('mixedList').scrollTop=0;
    const pages=Math.ceil(items.length/perPage);
    $('batchPager').innerHTML=pages<=1?'':ib('pageBack','上一页','up',batchPage?'':'disabled')+(batchPage+1)+' / '+pages+ib('pageNext','下一页','lower',batchPage+1<pages?'':'disabled');
    for(const [id,delta] of [['pageBack',-1],['pageNext',1]])on(id,()=>{batchPage+=delta;showRows();refresh()});
    for(const [item,k] of activeRows()){
      $('use'+k).onchange=e=>{clearReplace();item.skip=!e.target.checked;delete item.replace;refresh()};
      on('override'+k,()=>{
        const dest=$('chooseDest'+k);if($('overrideSelect'+k))return;
        $('override'+k).hidden=true;
        const select=document.createElement('select');select.id='overrideSelect'+k;select.setAttribute('aria-label','第 '+(k+1)+' 项目标');
        select.innerHTML=(item.source&&!known.has(item.source)?option(item.source,item.source+'（原目标）'):'')+ruleOptions(item.target);
        select.value=item.target;dest.appendChild(select);
        const finish=()=>{if(select.value&&select.value!==item.target){clearReplace();item.target=select.value;delete item.replace}select.remove();$('override'+k).hidden=false;refresh()};
        select.onchange=()=>{select.onblur=null;finish()};select.onblur=finish;select.focus()
      })
    }
  }
  function refresh(){
    $('dlgerr').hidden=true;$('confirm').disabled=true;
    $('mixedStats').textContent='';$('mixedNote').hidden=true;$('replaceBlock').hidden=true;
    const count=items.filter(r=>!r.skip).length;
    $('selectedCount').textContent='已选 '+count+' / '+items.length+' 项';
    $('saveRules').disabled=!count;
    showBuckets();
    for(const [item,k] of activeRows()){
      $('mix'+k).classList.toggle('inactive',!!item.skip);$('use'+k).checked=!item.skip;
      $('override'+k).textContent=(item.target||'选择目标')+' ▾';
      $('override'+k).title='第 '+(k+1)+' 项，原目标「'+(item.source||'未指定')+'」，点击更换';
      $('state'+k).textContent='';$('conflict'+k).hidden=true
    }
    try{
      const result=plan();
      for(const [item,k] of activeRows()){
        const {status,old}=result.states[k];
        $('state'+k).innerHTML=badge(status,{'原位更新':'blue','待指定':'orange','新增':'teal','保留旧项':'orange'}[status]);
        if(old){
          const conflict=$('conflict'+k);conflict.hidden=false;
          conflict.innerHTML=`<label class="check"><input id="replaceRow${k}" type="checkbox" ${status==='原位更新'?'checked':''}>更新原规则（${esc(old)}）</label>`;
          $('replaceRow'+k).onchange=e=>{item.replace=e.target.checked;refresh()}
        }
      }
      $('replaceBlock').hidden=!result.conflicts;
      $('mixedStats').innerHTML=badge('新增 '+result.added+' 项','teal')+badge('原位更新 '+result.updated,'blue')+badge('跳过 '+result.skipped)+(result.creates.length?badge('新建组 '+result.creates.length,'violet'):'')+($('compact').checked?badge('新增写成 '+result.written+' 条','teal'):'');
      const notes=[];
      if(result.unknown.includes(''))notes.push('请为未指定目标的地址选择去向。');
      const absentNames=result.unknown.filter(Boolean);
      if(absentNames.length)notes.push('请在「按原目标」中指定「'+absentNames.join('、')+'」的出口，或改选其他目标。');
      if(!result.unknown.length&&!result.added&&!result.updated)notes.push('没有变更。重复项和未确认的冲突会跳过。');
      if(result.expanded)notes.push('更新将原位拆开 '+result.expanded+' 条合并规则。');
      const overlaps=overlapNotes(result.plainRules);
      if(result.added&&[...overlaps].some(([j,k])=>[j,k].some(n=>n>=result.insertAt&&n<result.insertAt+result.added)))notes.push('部分条件范围重叠，排在前面的规则优先。');
      $('mixedNote').hidden=!notes.length;$('mixedNote').innerHTML=notes.length?hint(esc(notes.join(' ')),true):'';
      $('confirm').disabled=!!result.unknown.length||!(result.added||result.updated)
    }catch(e){error(e)}
  }
  for(const [id,key] of modes)on('by'+id,()=>{mode=key;showBuckets()});
  on('resetDest',()=>{choices.clear();clearReplace();items.forEach(r=>{r.target=r.source;delete r.replace});mode='source';refresh()});
  for(const [id,val] of [['pickAll',true],['pickNone',false]])on(id,()=>{clearReplace();items.forEach(it=>{it.skip=!val;delete it.replace});refresh()});
  $('updateAll').onchange=()=>{items.forEach(it=>delete it.replace);refresh()};
  $('compact').onchange=refresh;
  on('saveRules',()=>{try{saveList(items,$('listName').value)}catch(e){error(e)}});
  showRows();refresh()
}

function domainForm(mode='new',initial='',draft={}){
  const opts=[['策略组',groups(config)],['代理节点',nodes(config).filter(p=>!['direct','reject','dns'].includes(p.type))]];
  const preferred=initial||groups(config).find(g=>g.name==='节点选择')?.name||'';
  const destinations=selected=>option('','请选择策略组或节点',!selected)+opts.map(([k,list])=>`<optgroup label="${k}">${list.map(n=>option(n.name,n.name,n.name===selected)).join('')}</optgroup>`).join('');
  const existing=initial?simpleLines(config).filter(s=>isDomainRule(s)&&ruleTarget(s)===initial):[];
  const toggles=[['new','新建可切换组'],['existing','已有组或节点'],['direct','始终直连']];
  const form=`<div class="routeModes" aria-label="域名的分流方式">${toggles.map(([id,label])=>btn('mode-'+id,label)).join('')}</div>
  <section id="newroute" class="stack tight">
    <div class="cols">
      <label class="field">组名<input id="routeName" autocomplete="off" placeholder="例如 company 或 公司网站" value="${esc(draft.name||'')}" ${mode==='new'?'data-focus':''}></label>
      <label class="field">代理出口<select id="proxyChoice">${destinations(draft.proxy??(mode==='new'?preferred:groups(config).find(g=>g.name==='节点选择')?.name))}</select></label>
    </div>
    <div class="secrow routeInitial"><label for="firstRoute" class="caption">新组的首选项</label><select id="firstRoute">${option('proxy','代理出口',draft.first!=='direct')}${option('direct','直连 · DIRECT',draft.first==='direct')}</select></div>
    <div id="flowNote"></div>
  </section>
  <section id="prevroute" class="stack tight">
    <label class="field">使用现有出口<select id="existingChoice">${destinations(draft.existing??preferred)}</select></label>
    <div id="existingNote"></div>
  </section>
  <section id="directroute">${hint('这些域名将直接指向 DIRECT，不会新建策略组。')}</section>
  <label class="field">域名列表 <textarea id="sites" autocapitalize="off" spellcheck="false" autocomplete="off" rows="5" ${mode!=='new'?'data-focus':''} placeholder="每行一个域名，也可以粘贴完整网址&#10;example.com&#10;portal.example.org">${esc(draft.text||'')}</textarea></label>
  <div class="cols">
    <label class="field">匹配范围<select id="matchKind">${option('DOMAIN-SUFFIX','含子域名 · DOMAIN-SUFFIX',draft.type!=='DOMAIN')}${option('DOMAIN','仅此域名 · DOMAIN',draft.type==='DOMAIN')}</select><span class="caption" id="matchHelp"></span></label>
    <label class="field">新规则位置<select id="placement">${option('first','列表顶部（优先匹配）',draft.position!=='before-match')}${option('before-match','兜底 MATCH 之前',draft.position==='before-match')}</select><span class="caption" id="priorityHelp"></span></label>
  </div>
  ${String(config.mode||'rule').toLowerCase()!=='rule'?hint('当前配置不是规则模式。请在 Nikki / Mihomo 中使用规则模式，域名分流才会生效。',true):''}`;
  dialog(initial?'为「'+initial+'」添加域名':'添加域名规则',form,'预览规则',()=>{
    const state={mode,initial,name:$('routeName').value.trim(),proxy:$('proxyChoice').value,existing:$('existingChoice').value,
      first:$('firstRoute').value,text:$('sites').value,type:$('matchKind').value,position:$('placement').value};
    if(mode==='new'&&!state.name)throw Error('请给这组域名起一个名称。');
    if(mode==='new'&&!state.proxy)throw Error('请选择一个代理出口，或切换到「始终直连」。');
    if(mode==='existing'&&!state.existing)throw Error('请选择已有策略组或节点。');
    const group=mode==='new'?{name:state.name,type:'select',proxies:state.first==='direct'?['DIRECT',state.proxy]:[state.proxy,'DIRECT']}:null;
    const target=group?group.name:mode==='direct'?'DIRECT':state.existing;
    reviewDomains(state,{text:state.text,type:state.type,group,target,position:state.position});
  },{large:true,note:'仅在当前页面处理，完整网址只取主机名'});
  function updateTargets(){
    const choice=$('proxyChoice').value;
    $('flowNote').innerHTML=hint('导入后，在面板里可整组切换 <b>'+esc(choice||'代理出口')+'</b> 和 <b>DIRECT</b>。选用代理组时，实际出口跟随该组当前选择。');
    const dest=$('existingChoice').value,g=groups(config).find(x=>x.name===dest);
    const list=initial&&dest===initial?existing:simpleLines(config).filter(s=>isDomainRule(s)&&ruleTarget(s)===dest);
    const note=g?.type==='select'&&g.proxies?.includes('DIRECT')?'可在该组切换 DIRECT 和组内其他成员。':
       g?'这些域名跟随该组。需要手动切换时，请在「编辑」中选手动选择，并加入 DIRECT 和代理出口。':'这些域名将使用选定的节点。';
    $('existingNote').innerHTML=dest?`<p class="caption">${esc(note)}</p>`+(list.length?`<details class="details mt"><summary>查看已有的 ${list.length} 条域名规则</summary><div class="listbox mt">${list.map(s=>'<div class="mono">'+esc(s)+'</div>').join('')}</div></details>`:''):'';
  }
  function setMode(id){
    mode=id;
    for(const [m] of toggles){
      $('mode-'+m).setAttribute('aria-pressed',String(mode===m));
    }
    $('newroute').hidden=id!=='new';$('prevroute').hidden=id!=='existing';$('directroute').hidden=id!=='direct';
    $('dlgTitle').textContent=id==='new'?'新建域名组':'添加域名规则';
    updateTargets();
  }
  function tips(){
    $('matchHelp').textContent=$('matchKind').value==='DOMAIN'?'只匹配这一主机名，不含下级域名。':'example.com 也会覆盖 mail.example.com。';
    $('priorityHelp').textContent=$('placement').value==='first'?'先于现有规则，可能覆盖已有例外。':'之前的规则可能先匹配。没有 MATCH 则放末尾。'
  }
  for(const [id] of toggles)on('mode-'+id,()=>setMode(id));
  $('proxyChoice').onchange=updateTargets;$('existingChoice').onchange=updateTargets;
  $('matchKind').onchange=tips;$('placement').onchange=tips;
  setMode(mode);tips();
}
function reviewDomains(state,params){
  const initial=planDomains(config,params), target=params.target;
  const {conflicts,group}= {conflicts:initial.conflicts,group:params.group};
  const conflictBox=conflicts.length?`<div class="stack tight">${hint('以下域名已有相同匹配条件，默认保留原目标。勾选后，这些规则将改用「'+esc(target)+'」。',true)}
    <div class="listbox">${conflicts.map(x=>'<div>'+esc(x.domain)+' → '+esc(x.target)+'</div>').join('')}</div>
    <label class="check"><input id="moveExisting" type="checkbox">同时更改上述规则的目标</label></div>`:'';
  dialog('确认域名分流',`
    ${group?`<div class="flowPreview"><span class="glyph">${I('groups')}</span><div class="grow"><b>新建「${esc(target)}」</b><p class="caption">手动选择　·　${esc(group.proxies.join(' / '))}　·　首选 ${esc(group.proxies[0])}</p></div></div>`:hint('分流目标为「'+esc(target)+'」。')}
    ${conflictBox}
    <div class="stack tight"><div class="secrow"><b>规则预览</b><span class="caption">${params.position==='first'?'新增规则放在顶部':'新增规则放在 MATCH 之前或末尾'}</span></div>
    <div id="rulepreview" class="listbox domainLines"></div><div class="rich" id="domainstats"></div></div>
    <div id="domainNotes" class="stack tight"></div>`,'应用规则',()=>{
      const result=$('moveExisting')?.checked?planDomains(config,{...params,move:true}):initial;
      if(!result.added&&!result.moved)throw Error('没有可写入的规则。');
      const note=(group?'新增域名组「':'更新「')+target+'」，新增 '+result.added+' 条规则'+(result.moved?'，改用新目标 '+result.moved+' 条':'');
      commit(result.config,note);
      if(group){tab=G;page=Math.floor((groups(config).length-1)/rows);draw();$('domains'+(groups(config).length-1))?.scrollIntoView({block:'nearest'})}
    },{large:true,back:()=>domainForm(state.mode,state.initial,state),note:'不会改写原文件，可用 ⌘Z 撤销'});
  const update=()=>{
    try{
      $('dlgerr').hidden=true;
      const move=!!$('moveExisting')?.checked, result=move?planDomains(config,{...params,move}):initial;
      $('confirm').disabled=!result.added&&!result.moved;
      const collisions=new Set(conflicts.map(c=>c.domain));
      const oldKeys=new Set(simpleLines(config).filter(isDomainRule).filter(x=>ruleTarget(x)===target&&x.split(',')[0].trim().toUpperCase()===params.type).map(x=>x.split(',')[1].trim().toLowerCase()));
      $('rulepreview').innerHTML=result.domains.map(h=>{
        const collision=collisions.has(h),skip=collision?!move:oldKeys.has(h);
        const tag=skip?badge('跳过'):collision?badge('更换','orange'):badge('新增','teal');
        return '<div>'+tag+'<span class="mono">'+esc(params.type+','+h+','+(skip&&collision?conflicts.find(x=>x.domain===h)?.target:target))+'</span></div>'
      }).join('');
      $('domainstats').innerHTML=badge('新增 '+result.added,'teal')+badge('更换目标 '+result.moved,'blue')+badge('跳过 '+result.skipped);
      const messages=result.warnings.slice(0,4).map(s=>hint(esc(s),true));
      if(!result.added&&!result.moved)messages.unshift(hint('没有可写入的规则。请返回修改域名，或检查已有规则的目标。'));
      $('domainNotes').innerHTML=messages.join('');$('domainNotes').hidden=!messages.length;
    }catch(e){$('confirm').disabled=true;error(e)}
  };
  if($('moveExisting'))$('moveExisting').onchange=update;
  update();
}

function editRule(i){
  const line=rules(config)[i],old=ruleTarget(line);
  dialog('更换规则目标',`<div class="details"><div class="caption">第 ${i+1} 条规则</div><span class="mono">${esc(line)}</span></div><label class="field">将流量交给<select id="target">${targetOptions(null,old)}</select></label>
    ${hint('只更改该条规则的目标，保留匹配条件和顺序。')}`,'保存目标',()=>{
    const c=clone(config),t=$('target').value;
    c.rules[i]=changeRuleTarget(line,t);commit(c,'第 '+(i+1)+' 条规则由「'+old+'」改为「'+t+'」')
  })
}
function groupForm(i){
  const all=groups(config), edit=i>=0;
  const orig=edit?all[i]:{name:'',type:'select',proxies:[]}, originalName=orig.name;
  let selected=[...(orig.proxies||[])], def=orig['default-selected']||'';
  const sections=[['代理节点',nodes(config).map(n=>n.name)],['策略组',all.filter((x,j)=>j!==i).map(g=>g.name)],['内置策略',builtins]];
  const providers=Object.keys(config['proxy-providers']||{});
  const types=[...new Set([...Object.keys(typeNames),orig.type])];
  const url=orig.url||'https://www.gstatic.com/generate_204';
  const interval=orig.interval??300;
  const dynamic=orig['include-all']||orig['include-all-proxies']||orig['include-all-providers'];
  dialog(edit?'编辑策略组':'新增策略组',`<div class="cols">
    <label class="field">策略组名称<input id="groupname" value="${esc(orig.name)}" placeholder="例如，视频专用" autocomplete="off" data-focus></label>
    <label class="field">策略类型<select id="gtype">${types.map(k=>option(k,typeText(k)+' · '+k,k===orig.type)).join('')}</select></label></div>
    <div id="health" class="cols" style="grid-template-columns:minmax(0,3fr) minmax(94px,1fr)">
      <label class="field">检测网址<input id="probe" value="${esc(url)}" spellcheck="false" autocomplete="off"></label>
      <label class="field">间隔（秒）<input type="number" min="0" id="interval" value="${esc(interval)}"></label>
    </div>
    <div class="split">
     <div class="sectionbox"><div class="secrow"><b>可选成员</b>${btn('allnodes','选全部节点','link small')}</div>
       <div style="padding:9px 11px 0"><input type="search" id="membersearch" placeholder="搜索节点或组" autocomplete="off"></div><div id="options" class="sectionlist" style="max-height:218px"></div>
     </div>
     <div class="sectionbox"><div class="secrow"><b id="membertitle"></b>${btn('clear','清空','link small')}</div><div id="members" class="sectionlist"></div></div>
    </div>
    ${providers.length?`<details class="details" ${orig.use?.length?'open':''}><summary>代理集合 · ${providers.length}</summary><div class="options mt">${providers.map((p,j)=>`<label class="check"><input type="checkbox" class="provider" value="${j}" ${orig.use?.includes(p)?'checked':''}>${esc(p)}</label>`).join('')}</div></details>`:''}
    <label class="field" id="defaultblock">默认选择<select id="gdefault"></select></label>
    <div class="caption" id="typedesc"></div>
    ${dynamic?hint('此组还包含动态成员。编辑器只排列显式成员，原有自动包含与筛选设置会保留。'):''}
    ${!edit?hint('保存后，点组名旁的「域名」即可添加网站。要在面板切换直连和代理，请选手动选择，并加入 DIRECT 和一个可用代理。'):''}`,
    edit?'保存策略组':'添加策略组',()=>{
      const g=clone(orig),k=$('gtype').value;
      g.type=k;g.name=$('groupname').value.trim();
      if(selected.length||orig.proxies)g.proxies=selected.slice();
      const chosen=[...modal.querySelectorAll('.provider:checked')].map(el=>providers[+el.value]);
      if(chosen.length||orig.use)g.use=[...(orig.use||[]).filter(p=>chosen.includes(p)),...chosen.filter(p=>!orig.use?.includes(p))];
      if(k==='select'){
        if(def)g['default-selected']=def;else delete g['default-selected'];
      }else if(k!==orig.type)delete g['default-selected'];
      if(['url-test','fallback','load-balance'].includes(k)){
        const u=$('probe').value.trim(),s=$('interval').value;
        if(!/^https?:\/\/[^\s]+$/i.test(u))throw Error('请填写有效的 HTTP 或 HTTPS 检测网址。');
        try{new URL(u)}catch{throw Error('检测网址格式有误。')}
        if(!/^\d+$/.test(s)||!Number.isSafeInteger(+s))throw Error('间隔需要填写非负整数。');
        if(!edit||k!==orig.type||u!==url)g.url=u;
        if(!edit||k!==orig.type||s!==String(interval))g.interval=+s;
      }
      if(edit&&k!==orig.type){
        if(k!=='load-balance')delete g.strategy;
        if(k!=='url-test')delete g.tolerance;
      }
      const c=putGroup(config,i,g);
      commit(c,(edit?'更新':'新增')+'策略组「'+g.name+'」')
    },{large:true,note:'使用上下箭头调整成员顺序'});
  const choices=sections.flatMap(s=>s[1]);
  function drawChecks(){
    const filter=$('membersearch').value.toLowerCase().trim(),scroll=$('options').scrollTop;
    let pos=0;
    $('options').innerHTML=sections.map(([title,list])=>{
      const labels=list.map(x=>{
        const j=pos++;if(!x.toLowerCase().includes(filter))return '';
        return `<label class="check"><input type="checkbox" value="${j}" ${selected.includes(x)?'checked':''}>${esc(x)}</label>`
      }).join('');
      return labels?'<h3>'+title+'</h3>'+labels:'';
    }).join('')||'<p class="caption">没有匹配的成员</p>';
    $('options').scrollTop=scroll;
    $('options').querySelectorAll('input').forEach(el=>el.onchange=()=>{
      const n=choices[+el.value];
      selected=el.checked?[...new Set([...selected,n])]:selected.filter(x=>x!==n);
      drawMembers();
    });
  }
  function drawMembers(){
    const box=$('members'),scroll=box.scrollTop;
    $('membertitle').textContent='已选成员 · '+selected.length;
    box.innerHTML=selected.map((n,j)=>`<div class="melem"><span class="caption">${j+1}</span><span class="grow" title="${esc(n)}">${esc(n)}</span>${ib('u'+j,'上移 '+n,'up',j?'':'disabled')}${ib('d'+j,'下移 '+n,'lower',j<selected.length-1?'':'disabled')}${ib('x'+j,'移除 '+n,'close','','danger')}</div>`).join('')||'<p class="caption" style="padding:15px">勾选左侧成员后，可在这里调整顺序。</p>';
    box.scrollTop=scroll;
    selected.forEach((n,j)=>{
      const swap=delta=>{[selected[j],selected[j+delta]]=[selected[j+delta],selected[j]];drawMembers();$('x'+(j+delta)).parentElement.scrollIntoView({block:'nearest'})};
      on('u'+j,()=>swap(-1));on('d'+j,()=>swap(1));on('x'+j,()=>{selected.splice(j,1);drawMembers();drawChecks()});
    });
    if(def&&!selected.includes(def)&&orig.proxies?.includes(def))def='';
    $('gdefault').innerHTML=option('','不指定，沿用内核选择',!def)+[...new Set([...selected,...(def?[def]:[])])].map(n=>option(n,n,n===def)).join('');
  }
  function updateType(){
    const k=$('gtype').value;
    $('health').hidden=!['url-test','fallback','load-balance'].includes(k);$('defaultblock').hidden=k!=='select';
    $('typedesc').textContent=({select:'手动选择可在控制面板切换成员。',fallback:'故障转移优先使用排在前面的可用成员。','url-test':'自动测速根据延迟选择可用成员。','load-balance':'负载均衡会把连接分配给多个成员。'})[k]||'保留该组已有的高级设置。';
  }
  $('membersearch').oninput=drawChecks;$('gdefault').onchange=e=>def=e.target.value;
  $('gtype').onchange=updateType;
  on('allnodes',()=>{selected=[...new Set([...selected,...sections[0][1]])];drawChecks();drawMembers()});
  on('clear',()=>{selected=[];drawChecks();drawMembers()});
  drawChecks();drawMembers();updateType();
}
welcome();
