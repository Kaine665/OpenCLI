# UPA 平台能力移植到 OpenCLI

本 Fork 将八个平台的已有实现直接注册为 OpenCLI 原生 JS 命令。OpenCLI 负责发现、参数解析、执行、输出和服务管理。平台的业务代码在相应的 clis/<site>/capabilities/ 中；少量共享工具位于 clis/_shared/capabilities/，负责外置数据、专用 profile 核验、账号约束和原实现结果转换。

| 原平台 | OpenCLI 平台 | 迁入实现 |
| --- | --- | ---: |
| chrome | chrome-store | 16 |
| codex | codex | 27 |
| doubao | doubao | 14 |
| hn | hackernews | 4 |
| upwork | upwork | 15 |
| x | twitter | 14 |
| xhs | xiaohongshu | 8 |
| zhihu | zhihu | 15 |
| 合计 | | 113 |

已有 389 项能力名称登记中，113 项接入 OpenCLI，其余保留为未实现。OpenCLI 的社区命令也可直接使用。命令的稳定 slug 与具体 OpenCLI 命令名一一登记在各平台 capabilities/abilities.yaml 的 opencli-command 字段中。若已有同名社区命令，移植入口添加 upa- 前缀。比如 twitter/upa-reply。原始能力描述、未实现范围、来源与版本、多个来源的引用及历史验收记录也保留在各平台目录中。

## 安装和调用

本 Fork 需要 Node.js 22.19 或更新版本，迁入实现继续使用原来验证过的依赖版本。安装并构建：

~~~sh
npm ci --ignore-scripts
npm run build
npm link --ignore-scripts
opencli list --site upwork
opencli hackernews post-detail --id 8863
opencli upwork search-jobs --query "AI automation" --limit 2
opencli codex cli-version
opencli doubao list-models
~~~

直接运行本地入口也可以使用 node dist/src/main.js，参数相同。

## 既有账号和浏览器

Chrome Store、X、小红书和知乎继续使用原有专用 Chrome profile 和 CDP 实现，相关命令通过原平台代码连接已运行的实例。在 Windows 下，browser-profile ensure 可检查专用 profile 的真实归属，显式指定 --exec 才会按需调用原 launch.ps1 启动。

~~~sh
opencli browser-profile ensure --profile Publish
opencli browser-profile ensure --profile Publish --exec
opencli xiaohongshu maintain-session
opencli zhihu upa-whoami
~~~

这些命令使用原外部数据目录和认证配置。默认 Windows 数据路径是 %LOCALAPPDATA%/UniversalPlatformAdapter，可通过绝对路径 UPA_DATA_DIR 配置。注册账号的 ID 在该目录的 opencli-accounts.json 中，键名为 chrome、x、xhs 和 zhihu；也可通过 OPENCLI_CHROME_IDENTITY、OPENCLI_X_IDENTITY、OPENCLI_XHS_IDENTITY、OPENCLI_ZHIHU_IDENTITY 配置。数据目录、凭据、个人账号标识均应保存在本机。已有 CWS_SECRETS、CWS_SA_KEY、UPA_CODEX_CLI、UPA_CODEX_APP_SERVER、UPA_DOUBAO_CLI 和 UPWORK_ACCOUNT 等环境变量可以继续使用。

## 验收与能力演进

来源表中的 previous-tested-* 字段代表原适配器的历史证据。迁移后的 tested-time 初始为空，opencli-verification 为 pending，直到在新入口中完成相应核对。历史证据不足以证明新调用参数、执行和输出完全等价。

~~~sh
node scripts/verify-migrated.mjs
node scripts/verify-migrated.mjs --live
opencli adapter check upwork
opencli adapter check twitter
~~~

第一条校验全部能力标识、注册命令、实现文件、来源引用。--live 会执行公共 API、已配置账号的身份核验、官方 CLI 版本核验、Upwork 只读查询和写操作干跑。该脚本不会发帖、提交申请、删除内容或发起模型推理。需要相关服务和已有授权可用。验收失败时修复实际能力后重新核对。

迁移写操作继续采用显式 --exec + --allow-untested，保留原有前置检查与回读逻辑。出现 RESULT_UNCONFIRMED 应查看原操作的实际结果再决定后续处理。Upwork authorize 也要求显式执行开关。旧平台维护能力按照原有需要维护凭据或查询登录状态。

新增或替换某个能力时，先查阅稳定 slug 及其来源记录，结合 OpenCLI 已有命令选择合适实现，可以使用官方 CLI、API、MCP、自写代码或可合法复用的开源代码。多个来源集中登记，通过 ref 记录其贡献。源版本未知时如实记录。对替代实现进行事实验证后再切换，并更新登记与验收结论。独立 CLI 与 App Server 两种 Codex 能力仍各自保留其实现通道。

每次本 Fork 的改动都须通过 Git 记录实际 Client、Model、Changes、Reason 四项字段。本地克隆后运行 git config --local core.hooksPath .githooks 以及 git config --local commit.template .gitmessage。

## 移植验收记录（2026-12-20）

- 已构建 OpenCLI 原生命令清单。与 Fork 原始 1,232 项命令逐项比较，原有定义完整保留；新增 113 项平台能力及 1 项专用 profile 检查入口，共 1,346 项。
- 全部 389 项能力名称、113 项可调用实现及多来源引用已通过结构核验。
- Hacker News 的真实条目、评论、用户信息及 top 榜单样本，与独立公开 API 查询相符。其他榜单类型保留待复验。
- Chrome Store、X、小红书、知乎读取实际登录账号并与本机配置 ID 核对一致。小红书重复查询曾出现一次临时失败，单独重试恢复。
- Codex 及豆包的原生版本分别为 0.169.0、2.37.2，与源登记一致。Codex 的登录状态和豆包的模型清单读取也成功。
- Upwork 官方 MCP 授权身份读取、找单、投递记录、个人资料读取成功，找单结果的首条真实详情 ID 和标题相符。
- Chrome Store 的发布、X 的删除和 Codex 的执行任务完成干跑；实际提交、删除及模型推理待真实业务验收。
- 上游全量测试运行通过 7,865 项，失败 15 项，跳过 7 项。已观察到 Windows 路径差异、浏览器扩展和代理相关测试失败，需后续逐项核实原因；移植入口的结构及代表性真实验收另行记录于对应能力表。
