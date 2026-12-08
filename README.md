# Sand AI 控制台（DSH 插件）

基于 [Sand AI 开放平台接口](https://platform.sandai.cn/docs/create-generation/) 的视频生成控制台，安装后在 DSH 左侧边栏新增「Sand AI 控制台」面板。

## 功能

- **创作**：提示词 + 参考图片/视频/音频（上传到 `/v1/assets`）、时长 / 画面比例 / 音频 / 种子 / 水印设置，费用预估（magi-2：0.5 元/秒），一键创建生成任务（`POST /v2/generations`）。
- **提示词助手**：基于官方 [MAGI-2 提示词指南](https://sandai.cn/resource/magi-2-prompt-guide/) 的写作辅助。提供基础 / 进阶两套模板（中文 / English）、官方完整示例（便利店、屋顶跑酷）、随文案实时更新的检查清单，以及一键交给 DSH 助手、由官方 Skill `magi2-prompt-guide-skill` 改写的入口；任务详情里也可直接「AI 优化此提示词」。
- **任务**：生成任务画廊，排队 / 生成中 / 完成 / 失败状态实时轮询（`GET /v2/generations/{id}`，轮询节奏控制在组织限额 20 次/分钟内），完成后内嵌播放、复制链接、下载，支持复用参数再次生成。
- **离线任务**：按行输入提示词或上传 JSONL 创建离线批次（`POST /v2/batches`），查看进度、暂停原因，逐条查看结果（`GET /v2/batches/{id}/result`）并下载。

## 架构

- `index.js`（Host）：在 `/sandai/` 下注册同源路由，把浏览器请求转发到 `https://api.sandai.cn`，API Key 只存在于 Host 侧（凭据引用 `SAND_AI_API_KEY`）；同时在 `<profile>/data/sand-ai-console/history.json` 保存本控制台创建过的任务与批次（Sand API 不提供列表接口）。
- `client.js`（Client）：通过 `main` keyed slot + `sidebar.panellist` 注册左侧入口与页面，样式仅使用 `--dsw-*` 主题令牌，文案通过 `ctx.locale` 注册（中 / 英）。
- `skills/magi2-prompt-guide-skill/`：随插件分发的 Sand AI 官方提示词 Skill（`SKILL.md` + `references/`，来自 [SandAI-org/magi-skills](https://github.com/SandAI-org/magi-skills)）。插件加载时会把这份 Skill 同步到 `$DSH_HOME/skills/magi2-prompt-guide-skill`（默认 `~/.dsh/skills/`），逐字节比对、内容相同时不重复写入；`GET /sandai/skill` 返回同步状态，提示词助手面板据此提示是否可用。设置 `DSH_NO_SKILL_SYNC=1` 可关闭启动时的自动同步。

## 配置

在面板右上角「API 密钥」中填入 Sand AI 的组织 API Key（保存在本机凭据存储）。也可在启动 DSH 的环境中设置 `SAND_AI_API_KEY`。

## 提示词助手

「创作」页提示词框右上角的「提示词助手」按钮打开面板：

- **模板**：按当前时长和画幅生成占位内容，提供中文 / 英文的基础或进阶结构。基础模板只写主体、环境与按时间发生的剧情；进阶模板包含参考素材锁定、动作优先级、空间路线、摄影规划、逐镜分镜、声音与文字、关键约束。
- **官方示例**：载入 Sand AI 官方示例（同时切换到示例的时长与画幅），或只追加到当前提示词。
- **检查清单**：按官方 7 项自检自动核对时长是否一致、时间码是否从 0 秒连续覆盖到设定时长、画面文字是否加了引号、参考素材 `@图1 / @视频1` 是否与已上传数量一致；动作可观察性、拍法与风格三项留给人判断。
- **AI 助手**：把当前提示词、生成设置、参考素材数量和反馈组装成指令，打开一个新的 DSH 会话并预填，发送后由 `magi2-prompt-guide-skill` 输出可直接提交的提示词，再复制回提示词框即可。宿主没有可用会话时退回「复制指令」。

提示词框下方会实时显示检查结果（通过 / 需注意 / 待确认），点击可直接打开检查清单。参考素材的引用顺序遵循上传顺序：第 1 张图用 `@图1`（英文提示词用 `@image1`），第 1 段视频用 `@视频1`，以此类推。

## 许可证

本插件代码采用 [MIT 许可证](./LICENSE)。`skills/magi2-prompt-guide-skill/` 目录下的内容来自 Sand AI 官方仓库 [SandAI-org/magi-skills](https://github.com/SandAI-org/magi-skills)，版权归原作者所有，不在本插件 MIT 许可的授权范围内。
