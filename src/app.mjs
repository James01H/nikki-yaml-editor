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
  modal.innerHTML=`<div class="dialogtop"><h2 id="dlgTitle">${esc(title)}</h2>${ib('close','关闭','close')}</div><div class="content"><div class="stack">${html}</div></div><div class="error" id="dlgerr" role="alert" hidden></div><div class="dialogfoot"><span class="caption">${esc(opts.note||'')}</span><div class="actions">${submit?btn('cancel',opts.back?'上一步':'取消'):''}${btn('confirm',yes,opts.danger?'delete':'primary')}</div></div>`;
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
  <section><h3>3　管理策略组</h3><p>新增或编辑策略组，勾选节点、其他组或内置策略。故障转移按成员顺序尝试。要让新组参与分流，可将它加入上级组，或在「分流规则」更换规则目标。删除策略组时，如果仍有规则或其他组使用它，请指定接替项。</p></section>
  <section><h3>4　导出与验证</h3><p>新文件会带有时间戳，内含真实密钥，请妥善保存。编辑器会复核 YAML 和常见静态引用，排版与注释位置可能调整。保留旧版，在 Nikki 中另行上传并启用配置检查，确认正常后再切换。</p></section>
  ${hint('编辑器不会启动 Mihomo 或测试网络。动态订阅、过滤条件、内核版本及 Nikki 混入设置会影响最终行为。')}
  </div>`,'知道了');
}
$('help').innerHTML=I('help')+'使用说明';on('help',guide);
function welcome(){
  main.innerHTML=`<div class="welcome"><h1>打开 Nikki 配置</h1><p>导入原有 YAML，更新代理节点、管理策略组，再导出新文件。</p>
  <div class="paper"><div class="drop" id="drop">${art}<h2>将配置文件拖到这里</h2><p>支持 .yaml 和 .yml 文件，最大 4 MB</p>
  <div class="center">${btn('open','选择 YAML 文件','primary wide','folder')}${btn('pastecfg','粘贴配置','','clipboard')}</div></div>
  <div class="herofoot"><div class="line">${I('lock',16)}文件只在此页面处理，不会上传</div>${btn('sample','用示例体验 '+I('arrow',15),'link small')}</div></div>
  <div class="guide">v1.1　·　适用于 OpenWrt Nikki / Mihomo 配置</div></div>`;
  on('open',choose);on('sample',()=>ingest(example,'示例配置.yaml',true));on('pastecfg',()=>dialog('粘贴原配置',`<label class="field">完整 YAML<textarea id="cfgtext" rows="12" data-focus spellcheck="false" autocorrect="off" autocomplete="off" placeholder="proxies:&#10;  - name: …&#10;proxy-groups: …&#10;rules: …"></textarea></label>`,'打开配置',()=>ingest($('cfgtext').value,'Nikki.yaml'),{large:true}));
}
function choose(){picker.value='';picker.click()}
function readFile(file){if(!file||file.size>limit)throw Error('请选择一个不超过 4 MB 的配置文件。');return file.text()}
async function openFile(file){
  try{const text=await readFile(file);ingest(text,file.name)}
  catch(e){dialog('未能打开文件',`<p class="error">${esc(e.message)}</p><p class="caption">请确认选择的是 UTF-8 编码的完整 YAML。${base?'当前配置仍然保留。':''}</p>`,'知道了')}
}
picker.onchange=()=>{if(picker.files.length)openFile(picker.files[0])};
for(const evt of ['dragover','dragenter'])document.addEventListener(evt,e=>{if(!e.dataTransfer.types.includes('Files'))return;e.preventDefault();if(!modal.open)$('drop')?.classList.add('over')});
document.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('drop')?.classList.remove('over')});
document.addEventListener('drop',e=>{if(!e.dataTransfer.files.length)return;e.preventDefault();$('drop')?.classList.remove('over');if(modal.open)return;if(e.dataTransfer.files.length!==1)return toast('一次请打开一个配置文件');openFile(e.dataTransfer.files[0])});
function ingest(src,name,sample=false){
  const next=load(src);
  const go=()=>{
    close();base=next;config=base.data;saved=config;filename=name;demo=sample;changed=false;showHosts=false;
    history=[{value:config,note:'打开 '+filename,at:time()}];pointer=0;tab=P;page=0;query='';draw();
    window.scrollTo(0,0);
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
  ${tab===P?ib('reveal',showHosts?'隐藏地址':'显示地址',showHosts?'hide':'eye')+btn('add','粘贴节点','primary','plus'):tab===G?btn('add','新增策略组','primary','plus'):'<span class="caption">可更换规则目标，匹配顺序保持不变</span>'}</div></div><div id="grid"></div>`}</section>
  <div class="under">${I('lock',14)}<span>${tab===P?'只显示内嵌节点，远程订阅集合保留在原配置中。':tab===G?'成员顺序会影响故障转移。新增的组可在分流规则中设为目标。':''} 导出的文件包含连接凭据，请妥善保管。上线前请用 Nikki 做内核检查。</span></div>`;
  on('other',choose);on('undo',()=>jump(pointer-1));on('redo',()=>jump(pointer+1));on('export',download);
  Object.keys(names).forEach(k=>on('t-'+k,()=>{tab=k;query='';page=0;draw()}));
  on('reveal',()=>{showHosts=!showHosts;draw()});on('add',()=>tab===P?pasteNodes():groupForm(-1));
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
  const items=list.map((x,i)=>[x,i]).filter(([x])=>!q||(tab===R?x:[x.name,x.type,typeText(x.type),...(x.proxies||[])].join(' ')).toLowerCase().includes(q));
  const pages=Math.max(1,Math.ceil(items.length/rows));page=Math.min(page,pages-1);
  const heading=tab===P?['节点名称','协议','服务器地址','所在组','操作']:tab===G?['策略组名称','类型','成员','首选 / 第一项','操作']:['顺序','类型','匹配条件','目标','操作'];
  $('grid').innerHTML=!items.length?`<div class="empty">${q?'没有匹配的结果':tab===P?'未找到内嵌节点。可以粘贴新节点，原有代理集合会保留。':tab===G?'还没有策略组，点击「新增策略组」开始。':'原配置没有内嵌规则。'}</div>`:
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
       return `<tr><td>${title('groups')}</td><td>${badge(typeText(x.type),x.type==='select'?'teal':x.type==='url-test'?'blue':x.type==='fallback'?'orange':'violet')}</td><td class="num">${x.proxies?.length||0}${dyn?' + 动态':''}</td><td class="caption">${clip(x['default-selected']||x.proxies?.[0]||'—')}</td><td><div class="actions end">${edit('编辑')}${del}</div></td></tr>`
     }
     const target=ruleTarget(x),type=x.split(',')[0],fields=x.split(',');
     const cond=type.trim().toUpperCase()==='MATCH'?'其余流量':target?fields.slice(1,/^(AND|OR|NOT)$|-REGEX$/i.test(type.trim())?-1:2).join(','):x;
     return `<tr><td class="mono">${i+1}</td><td>${badge(type)}</td><td class="mono">${clip(cond)}</td><td>${clip(target||'—')}</td><td>${target?edit('更换目标'):'—'}</td></tr>`;
   }).join('')}</tbody></table></div><div class="spread tfoot"><span>共 ${items.length} ${tab===P?'个节点':tab===G?'个策略组':'条规则'}</span>
   ${pages>1?`<div class="actions">${btn('prev','上一页','small','',page?'':'disabled')}${page+1} / ${pages}${btn('next','下一页','small','',page+1<pages?'':'disabled')}</div>`:''}</div>`;
  for(const [x,i] of items.slice(page*rows,(page+1)*rows)){
    on('edit'+i,()=>tab===P?address(i):tab===G?groupForm(i):editRule(i));on('del'+i,()=>deleteForm(i));on('replace'+i,()=>pasteNodes(i))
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
    ${!edit?hint('新建后，可在上级组中勾选它，或在「分流规则」中把目标改成这个组。'):''}`,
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
