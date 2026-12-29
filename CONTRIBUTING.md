# 开发与复核

## 结构

- `app/index.html` 和 `app/guardian.js` 提供家长界面和不连接真实设备的本地体验。
- `app/setup.html` 和 `app/home.html` 负责角色选择、知情配对与设备状态。
- `app/worker.js` 在接收资料内管理动态规则、浏览器计时器、可选导航事件和回执。
- `app/lib/engine.js` 统一处理网址、分组、时段、优先级、预演、动态规则和摘要。
- `app/lib/catalog.js` 仅包含人工维护的候选入口。扩展入口前需要核对用途，默认不批准共享托管或通用下载服务。
- `app/lib/wire.js` 与 `app/lib/flow.js` 分别负责标准密码接口和传输状态。`app/lib/store.js` 处理 IndexedDB 与固定文件名。
- `app/lib/import.js` 限定旧清单及明文模板的可导入范围。`app/lib/trial.js` 生成模拟设备和虚构事件，不加载到接收端后台。

## 本地验证

建议使用 Node.js 24 和最新受支持的桌面 Chrome。在项目根目录直接运行核心用例和打包检查。

```powershell
node --test tests/core.test.cjs
node tools/preflight.cjs
```

开发者如需运行浏览器测试，请安装锁文件中列出的 Playwright Core，并按 [Chrome for Testing 官方说明](https://developer.chrome.com/blog/chrome-for-testing)准备独立测试用浏览器。不要使用日常用户资料，测试工具会创建临时资料。以下示例假定测试专用浏览器解压在项目同级的 `qa-browser` 下。

```powershell
npm ci --ignore-scripts
$env:FG_CHROME = (Resolve-Path -LiteralPath '..\qa-browser\chrome-win64\chrome.exe').Path
node tests/browser.cjs all
```

可用 `ui`、`manual`、`sync` 单独选择浏览器测试组。`FG_ARTIFACTS` 可以指定源码目录以外的测试输出目录。最后一组需等真实的一分钟计时器，另有浏览器启动和关闭时间。脚本只在本机回环地址临时启动一个模拟课程，停测后关闭，不需要公网端口。

`sync` 测试将可选权限提前声明在用完即弃的测试副本中。该副本不得分发。正常发布包不会预授予导航权限。文件夹测试使用真实浏览器的私有文件系统句柄，无法验收操作系统文件选择器及具体云盘产品。

## 资源

家长手册的源文件为 `docs/GUIDE.md`。修改后执行 `node tools/guide.cjs` 生成可双击阅读的 `GUIDE.html`。打包前会检查两份说明一致，并核对离线链接和插图是否已包含。

运行 `node tools/icons.cjs` 重建项目自绘窗口标志和 Windows 图标。若需更新域名数据，使用 `node tools/suffixes.cjs <本机上游文件路径>` 并核对 [第三方说明](THIRD_PARTY.md)。运行时不从远端下载脚本、列表或图片。

## 发布准备

```powershell
.\tools\release.ps1 -OutputDirectory '..\release-candidate'
```

从本地工作目录使用允许执行本地脚本的 PowerShell 7，遵守设备策略。若脚本不被允许，先阅读并审查构建流程，不要降低执行策略。打包清单固定，输出必须位于仓库以外，不会自动发布或覆盖先前的包。每次发布前都要重新执行浏览器测试、核对素材来源、许可证、清单权限、压缩包内容和校验值。

## 提交前

1. 仅使用合成数据。不要上传邀请码、规则模板、密钥、浏览器存储、截图中的账户或家庭日志。
2. 新增网站候选入口时，写明用途和风险，加入允许、单独禁用、同名前后缀和跨站跳转的测试。
3. 变更规则引擎时，同时验证浏览器判定和预演结果。变更传输字段时，更新验证器、状态恢复、拒绝旧包的测试及版本兼容方案。
4. 若涉及新权限，请说明必要性、如何拒绝和如何撤回。公开问题中只描述不含个人数据的复现过程。

项目当前没有任何自动上传、云构建、外部账号或发布工作流。
