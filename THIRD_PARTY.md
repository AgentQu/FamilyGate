# 第三方资料

## Public Suffix List

[Public Suffix List](https://publicsuffix.org/list/) 的 [官方数据文件](https://publicsuffix.org/list/public_suffix_list.dat) 随项目以离线形式提供。上游数据依据 [MPL 2.0](third_party/MPL-2.0.txt) 发布，生成的数据文件沿用此许可。

- 上游版本为 2026-12-23_14-22-00_UTC，提交号 `fb7b2f6c14cfb03225337305b59adbc9a0fadc1e`。
- 上游原文件 SHA-256 为 `1e517643606d13f3eff2f0b10e76e2617a257784f0737cd1e75e11134b6b52c7`。
- `app/lib/suffixes.js` 包含 10,637 条经转换的规则。处理时去掉空行与注释，将国际化域名规范化为 ASCII，并保留例外和通配条目。
- 该数据文件就是随程序交付、可阅读和编辑的源形式。完整源码包另含生成脚本 `tools/suffixes.cjs`。重新生成时请从上游下载新数据并同步更新版本、哈希和测试记录。上游归属与贡献者见 [项目主页](https://publicsuffix.org/)。

## 其他说明

应用不捆绑 Chrome、Node.js、Playwright、同步工具、网站图标、第三方内容推荐列表或此前的家庭配置。开发测试依赖仅在开发电脑上使用。商标名称方便家长识别相关入口，不表示平台背书或认证。
