# Nikki YAML 编辑器

在浏览器里编辑 OpenWrt Nikki 使用的 Mihomo YAML 配置。可以更新代理节点、调整策略组、更换分流目标，再导出一份带时间戳的新文件。无需服务器端程序或浏览器扩展。

这是独立的社区工具，与 Nikki 和 Mihomo 官方项目无隶属关系。

## 开始使用

下载 [单文件编辑器](docs/index.html?raw=1)。如果浏览器显示源码，请使用 GitHub 文件页面上的 **Download raw file**。双击保存的 HTML 即可离线运行。也可以先点「用示例体验」，里面的节点均为虚构示例。

1. 打开现有的完整 YAML。支持选择文件、拖放或粘贴，单个文件最大 4 MB。
2. 在「代理节点」中粘贴分享链接，每行一条。预览时可选择新增、替换或跳过，也可直接粘贴节点 YAML。只需修改入口 IP 或域名时，点「地址」即可。
3. 在「策略组」中添加或编辑手动选择、自动测速、故障转移和负载均衡组。调整成员顺序，再到「分流规则」中为已有规则选择目标。
4. 点「导出 YAML」下载新文件。保留原版，使用对应版本的 Mihomo 或 Nikki 检查配置后再切换。

## 删除节点时会怎样

假设「手动选择」包含 A、B、C。删除 B 后成员变为 A、C，顺序不变。如果原来的默认选择是 B，编辑器会清除这项默认设置。

若 B 是某组唯一的成员，或规则、前置代理等直接使用 B，编辑器会列出仍需目标的位置。选择接替项后，只有这些位置会改用新目标。普通组只移除 B。

## 支持范围

- 支持常见的 VLESS、Hysteria2、Trojan、无插件 Shadowsocks 和 VMess 分享链接。遇到不支持的传输选项，请粘贴对应的 Mihomo 节点 YAML。
- 默认保留被替换节点的名称和组内位置。地址编辑只修改 `server`，不会同步改写 TLS 服务器名或 WebSocket Host。
- 检查重复名称、常见静态引用、空组和循环引用，导出前重新读入并比对数据。YAML 排版和注释位置可能变化。
- 只编辑内嵌节点，不请求订阅链接，不展开远程代理集合。部分自定义标签、复杂锚点和未知规则可能无法写回。
- 不运行 Mihomo，不连接节点，也不验证网络可用性。动态筛选结果和 Nikki 混入设置需在实际环境中确认。

## 隐私

编辑器在当前标签页内存里处理文本，不上传 YAML、分享链接或凭据，不写入浏览器本地存储。刷新或关闭页面会清除编辑记录。导出的 YAML 可能含有明文凭据，请妥善保管。

在线打开时，托管平台会接收网页请求。[GitHub Pages 会记录访客 IP 地址](https://docs.github.com/zh/pages/getting-started-with-github-pages/what-is-github-pages)。处理敏感配置时，可以下载并核对文件后离线打开。新策略组表单中的检测地址供 Mihomo 使用，编辑器不会发起测速。

**请勿向公开仓库、Issue 或截图中提交真实订阅、节点、令牌和配置。** 反馈问题时，请使用虚构数据复现。

## 开发与校验

预构建网页位于 `docs/index.html`，可直接使用。修改源码后，在 Node.js 20 或更新版本中执行以下命令。

```sh
npm ci
npm run build
npm test
```

用 macOS 校验项目中的单文件网页。

```sh
shasum -a 256 -c SHA256SUMS
```

发布新版本前请重新生成 `SHA256SUMS`，并在浏览器里验证导入、编辑和导出的完整流程。网页内嵌脚本、样式和 YAML 解析库，第三方声明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## GitHub Pages

使用已有的 `docs/index.html` 发布，无需配置构建脚本。在仓库 **Settings → Pages → Build and deployment** 中选择 **Deploy from a branch**，选取 `main` 分支和 `/docs` 目录，再点击 **Save**。详见 [GitHub Pages 发布源设置](https://docs.github.com/zh/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)。
