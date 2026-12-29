const paths={
 folder:'M3 9V6a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v1M4 20l-2-8a1.5 1.5 0 0 1 1.5-2h17a1.5 1.5 0 0 1 1.5 2l-2 8Z',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4.5 2.6Q12 12.5 12 14m0 3h.01',
 file:'M13.5 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9.5zM13 3v7h7M8 13h8m-8 4h5',
 lock:'M6 10h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2ZM7 10V7a5 5 0 0 1 10 0v3m-5 5v2',
 down:'M12 3v12m-5-5 5 5 5-5M4 15v4a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-4',
 arrow:'M4 12h16m-6-6 6 6-6 6',
 up:'m6 15 6-6 6 6', lower:'m6 9 6 6 6-6',
 search:'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0m-2 5.5 5 5.5',
 plus:'M12 5v14M5 12h14', close:'M6 6l12 12M6 18 18 6',
 undo:'M9 5l-6 6 6 6m-6-6h11c5 0 7 3 7 8',
 redo:'m15 5 6 6-6 6m6-6H10c-5 0-7 3-7 8',
 nodes:'M15 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM8 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm14 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM10.5 8l-4 7m7-7 4 7M8 18h8',
 groups:'M12 2 2 7l10 5 10-5Z M2 12l10 5 10-5M2 17l10 5 10-5',
 rules:'M3 6h2m4 0h12M3 12h2m4 0h12M3 18h2m4 0h12',
 history:'M3 12a9 9 0 1 1 3 7m-3-7V6m0 6h6m3-5v5l3 2',
 server:'M5 3h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm0 10h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2ZM7 7h.02M7 17h.02',
 remove:'M3 6h18M9 6V3h6v3m-10 0 1 14a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1l1-14m-9 4v7m4-7v7',
 info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6m0-10h.01',
 check:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M7.5 12l3 3 6-6',
 eye:'M2 12Q12-4 22 12 12 28 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 hide:'M3 3l18 18M6 6q-2 2-4 6 6 9 14 6M10 5q7-1 12 7l-3 4M10 10a3 3 0 0 0 4 4',
 edit:'m14 6 4 4m-15 11 5-1 13-13q1-1 0-2l-2-2q-1-1-2 0L4 16Z',
 clipboard:'M8 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M8 3h8v4H8zm0 9h8m-8 4h5'
};
export function icon(key,size=17){return '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+paths[key]+'"/></svg>'}
export const art=`<svg class="illus" viewBox="0 0 356 152" aria-hidden="true">
<defs><linearGradient id="sheet" x1="0" y1="0" x2="0.8" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#f1fbf8"/></linearGradient>
<linearGradient id="label" x1="0" y1="0" x2="1" y2=".7"><stop stop-color="#19a587"/><stop offset="1" stop-color="#087566"/></linearGradient>
<filter id="sh" x="-40%" y="-40%" width="180%" height="195%"><feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="#125c4d" flood-opacity=".10"/></filter></defs>
<ellipse cx="179" cy="133" rx="66" ry="6" fill="#216954" opacity=".045"/>
<g stroke="#7fbfb0" fill="none" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="3 5">
<path d="M48 68h46q9 0 9 10v9q0 10 11 10h38M207 64h39q9 0 9 10v13q0 9 10 9h48"/></g>
<g fill="#60ba9d"><circle cx="95" cy="68" r="3"/><circle cx="256" cy="84" r="3"/><path d="M115 24q0 7 7 7-7 0-7 7 0-7-7-7 7 0 7-7M242 109q0 6 6 6-6 0-6 6 0-6-6-6 6 0 6-6"/></g>
<g filter="url(#sh)"><g transform="rotate(9 188 75)"><rect x="148" y="20" width="74" height="106" rx="10" fill="#c0ebde" stroke="#8acdb8"/></g>
<g transform="rotate(-6 168 72)"><path d="M141 17h43l26 27v72q0 11-11 11h-58q-11 0-11-11V28q0-11 11-11Z" fill="url(#sheet)" stroke="#91c5b8" stroke-width="1.4"/><path d="M184 17v18q0 9 9 9h17" fill="#d0ece3" stroke="#91c5b8" stroke-linejoin="round"/>
<path d="M146 42h19m-19 11h45m-45 11h31m-31 11h40" fill="none" stroke="#a6cfc4" stroke-width="4" stroke-linecap="round"/>
<rect x="121" y="86" width="66" height="28" rx="7" fill="url(#label)"/><text x="154" y="105.5" text-anchor="middle" fill="#fff" font-family="-apple-system, sans-serif" font-weight="700" font-size="15" letter-spacing="1">YAML</text></g>
<rect x="32" y="47" width="42" height="42" rx="13" fill="white" stroke="#c1dfd6"/><rect x="283" y="74" width="42" height="42" rx="13" fill="#fff" stroke="#c1dfd6"/></g>
<g stroke="#168d77" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none">
<path d="M51 64l-5 9m9-9 5 9m-11 2h8"/><g fill="#d9f3eb"><circle cx="53" cy="61" r="3.5"/><circle cx="45" cy="75" r="3.5"/><circle cx="61" cy="75" r="3.5"/></g>
<path d="M304 84l-11 5.5 11 5.5 11-5.5Z M293 95l11 5.5 11-5.5m-22 5.5 11 5.5 11-5.5"/></g></svg>`;
export const example=`# 演示数据，仅用于体验编辑功能
mixed-port: 7890
mode: rule
proxies:
  - { name: 东京 01, type: vless, server: tokyo.example.invalid, port: 443, uuid: 11111111-1111-4111-8111-111111111111, network: ws, tls: true }
  - { name: 新加坡 01, type: hysteria2, server: sg.example.invalid, port: 443, password: sample }
  - { name: 香港 01, type: trojan, server: hk.example.invalid, port: 443, password: sample }
  - { name: 洛杉矶 01, type: vless, server: la.example.invalid, port: 443, uuid: 22222222-2222-4222-8222-222222222222, tls: true }
proxy-groups:
  - name: 节点选择
    type: select
    proxies: [手动选择, 自动测速, 故障转移, DIRECT]
  - name: 手动选择
    type: select
    proxies: [东京 01, 新加坡 01, 香港 01, 洛杉矶 01]
  - name: 自动测速
    type: url-test
    url: https://www.gstatic.com/generate_204
    interval: 300
    proxies: [东京 01, 新加坡 01, 香港 01]
  - name: 故障转移
    type: fallback
    url: https://www.gstatic.com/generate_204
    interval: 300
    proxies: [香港 01, 洛杉矶 01]
  - name: 流媒体
    type: select
    proxies: [节点选择, 手动选择, 洛杉矶 01]
rules:
  - DOMAIN-SUFFIX,example.org,流媒体
  - DOMAIN-SUFFIX,example.net,手动选择
  - IP-CIDR,192.168.0.0/16,DIRECT,no-resolve
  - MATCH,节点选择
`;
