/**
 * Sand AI Console — Client half.
 *
 * Registers a left-sidebar entry ("Sand AI 控制台") whose `main` panel is a
 * video-generation style console: a creation form (prompt, reference media,
 * settings), a gallery of generation tasks that polls while they run, and an
 * offline batch manager. All Sand AI traffic goes through the Host half under
 * `/sandai/` so the API key never reaches the browser.
 */
window.__ModuleLoader__.load({
  id: '@local/sand-ai-console',
  factory(require) {
    const React = require('react')
    const { useState, useEffect, useMemo, useRef, useCallback } = React
    const h = React.createElement
    const NS = 'sand-ai'
    const API = '/sandai'
    const API_KEY_REF = 'SAND_AI_API_KEY'
    const PANEL_ID = 'sand-ai'
    const PRICE_PER_SECOND = 0.5
    const ACTIVE = new Set(['queued', 'processing'])
    const TERMINAL = new Set(['succeeded', 'failed', 'canceled'])
    const RATIOS = ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9']
    const DURATIONS = [5, 10, 15, 20]
    const PROMPT_MAX = 20000
    const GUIDE_URL = 'https://sandai.cn/resource/magi-2-prompt-guide/'
    const SKILL_NAME = 'magi2-prompt-guide-skill'
    const SKILL_SOURCE = 'https://github.com/SandAI-org/magi-skills'
    const MEDIA_LIMITS = {
      image: { max: 10, accept: 'image/*', hint: 'media.hint.image' },
      video: { max: 5, accept: 'video/mp4,video/quicktime,video/*', hint: 'media.hint.video' },
      audio: { max: 5, accept: 'audio/wav,audio/mpeg,audio/x-wav,audio/*', hint: 'media.hint.audio' },
    }
    const DEFAULT_SETTINGS = {
      duration: 10,
      customDuration: '',
      aspectRatio: '16:9',
      generateAudio: true,
      seedMode: 'random',
      seed: '',
      watermark: false,
      enhancePrompt: false,
    }

    // ---------------------------------------------------------------- locale
    const zh = {
      panel: 'Sand AI 控制台',
      'guide.open': '提示词助手',
      'guide.title': 'MAGI-2 提示词助手',
      'guide.tab.templates': '模板',
      'guide.tab.examples': '官方示例',
      'guide.tab.checklist': '检查清单',
      'guide.tab.assistant': 'AI 助手',
      'guide.lang': '提示词语言',
      'guide.insert.replace': '替换当前提示词',
      'guide.insert.append': '追加到末尾',
      'guide.inserted': '已插入模板',
      'guide.example.load': '载入示例（{duration} 秒 · {ratio}）',
      'guide.example.loaded': '已载入示例：{title}（{duration} 秒 · {ratio}）',
      'guide.example.note': '示例来自 Sand AI 官方 Skill「{skill}」，载入后会同时切换时长和画幅。',
      'guide.official': 'Sand AI 官方提示词指南 ↗',
      'guide.template.basic': '基础模板',
      'guide.template.basic.desc': '主体 + 环境 + 动作与变化，按时间安排剧情。适合一句话创意、生活场景、产品短片。',
      'guide.template.advanced': '进阶模板',
      'guide.template.advanced.desc': '参考素材锁定、动作优先级、空间路线、摄影规划、逐镜分镜、声音与文字。适合动作、多镜头、角色一致性要求高的片子。',
      'guide.check.summary': '{ok} 项通过 · {warn} 项需注意 · {manual} 项待人工确认',
      'guide.check.ok': '通过',
      'guide.check.warn': '需注意',
      'guide.check.manual': '待确认',
      'guide.check.empty': '写下提示词后，这里会自动核对时长、时间码、参考素材和画面文字。',
      'guide.check.duration.mismatch': '提示词写了 {a} 秒，当前时长设置为 {b} 秒；设置更短时内容会被按比例压缩。',
      'guide.check.duration.ok': '提示词时长 {a} 秒与设置一致。',
      'guide.check.coverage.none': '未检测到「0—3秒」形式的时间码分段；单镜头可忽略。',
      'guide.check.coverage.ok': '时间码从 0 秒连续覆盖到 {end} 秒，共 {n} 段。',
      'guide.check.coverage.start': '时间码从 {v} 秒开始，应从 0 秒开始。',
      'guide.check.coverage.end': '时间码止于 {a} 秒，没有覆盖到设置的 {b} 秒。',
      'guide.check.coverage.gap': '{a}—{b} 秒之间存在空隙或重叠。',
      'guide.check.quotes.warn': '提示词提到了画面文字（字幕、标题、文案等），请用「」或引号标出原文。',
      'guide.check.references.unused': '已上传 {n} 份素材，建议用 @图1、@视频1 逐一说明用途和需要保持的特征。',
      'guide.check.references.extra': '提示词引用了 {label}，但只上传了 {n} 份该类素材。',
      'guide.check.references.ok': '参考素材引用与上传数量一致。',
      'guide.assistant.intro': '把创意或当前提示词交给 DSH 助手，由官方 Skill「{skill}」按 MAGI-2 的分镜、运镜、连续性和声音规范改写成可直接提交的提示词。',
      'guide.assistant.skill.ok': 'Skill 已安装到 DSH 技能目录',
      'guide.assistant.skill.updated': 'Skill 刚已安装 / 更新到 DSH 技能目录，新会话即可使用',
      'guide.assistant.skill.missing': 'Skill 尚未安装：请重新启用插件后再试',
      'guide.assistant.skill.checking': '正在检查 Skill 安装状态…',
      'guide.assistant.feedback': '反馈（可选）',
      'guide.assistant.feedback.placeholder': '例如：人物跑得太慢、每次落地都停住；或在第 6 秒切镜…',
      'guide.assistant.draft': '将基于当前提示词（{n} 字）改写',
      'guide.assistant.draft.empty': '当前提示词为空，将只根据生成设置和反馈撰写；可先在左侧写下创意。',
      'guide.assistant.open': '在 DSH 助手中打开',
      'guide.assistant.copy': '复制指令',
      'guide.assistant.opened': '已在新会话中预填指令，发送后把结果复制回提示词框即可',
      'guide.assistant.unavailable': '当前环境没有可用的 DSH 助手，请复制指令到会话中发送',
      'guide.assistant.copied': '指令已复制',
      'guide.assistant.hint': '点击后会打开一个新的 DSH 会话并预填指令，确认后发送；助手的输出可直接复制回左侧提示词框。',
      'guide.checklist.item.observable': '把抽象的情绪或形容词写成画面中可以观察到的动作',
      'guide.checklist.item.timepoints': '用具体时点安排动作与切镜，例如「在第 2.5 秒切镜」',
      'guide.checklist.item.duration': '提示词中的总时长与生成设置一致',
      'guide.checklist.item.quotes': '需要出现产品名、海报文案等文字时，用引号标出原文',
      'guide.checklist.item.shooting': '按 UGC / 电影 / 广告的质感选择拍法，如「手机拍摄，广角，自带抖动」「FPV 穿越机拍摄」',
      'guide.checklist.item.style': '需要手绘动画等特定风格时，结合参考图和文字描述',
      'guide.checklist.item.references': '逐一指定参考素材的作用，让主体在不同镜头中保持一致',
      'guide.lint.ok': '{n} 项检查通过',
      'guide.lint.warn': '{n} 项需注意',
      'guide.lint.manual': '{n} 项待确认',
      'guide.lint.empty': '写好后自动检查时长、时间码、参考素材',
      'task.assist': 'AI 优化此提示词',
      'status.connected': '已连接',
      'status.unset': '未配置 API 密钥',
      'status.checking': '检查中…',
      'key.button': 'API 密钥',
      'key.title': 'Sand AI API 密钥',
      'key.desc': '密钥保存在本机凭据存储（SAND_AI_API_KEY），所有对 api.sandai.cn 的请求都由本机 DSH 服务端转发，不会发送到浏览器。',
      'key.placeholder': '粘贴 Sand AI API Key',
      'key.save': '保存',
      'key.remove': '移除',
      'key.source': '来源：{source}',
      'key.current': '当前：{masked}',
      'key.hint': '在 platform.sandai.cn 的「API 密钥」页面创建组织 API Key。',
      'key.saved': 'API 密钥已保存',
      'key.removed': 'API 密钥已移除',
      'key.invalid': '密钥格式无效（不能含空白或特殊字符）',
      'key.failed': '保存失败：{message}',
      usage: '用量明细',
      'tab.create': '创作',
      'tab.tasks': '任务',
      'tab.batches': '离线任务',
      'tab.tasks.count': '任务 {n}',
      'tab.batches.count': '离线任务 {n}',
      'mode.label': '生成模式',
      'mode.text': '文生视频',
      'mode.image': '图生视频',
      'mode.video': '参考视频',
      'mode.audio': '参考音频',
      'prompt.label': '提示词',
      'prompt.placeholder': '描述你想生成的画面、动作与镜头，例如：清晨的海边，镜头缓慢推进，一只白色小狗追逐海鸥……',
      'prompt.enhance': '增强提示词（由模型扩写细节）',
      'media.label': '参考素材',
      'media.image': '图片',
      'media.video': '视频',
      'media.audio': '音频',
      'media.add': '添加',
      'media.hint.image': '最多 10 张，JPEG/PNG/WebP 等，单张 < 30 MB',
      'media.hint.video': '最多 5 段，共 ≤ 30 秒，MP4/MOV，单段 2–30 秒',
      'media.hint.audio': '最多 5 段，共 ≤ 30 秒，WAV/MP3，单段 2–30 秒',
      'media.drop': '拖拽文件到此处或点击添加',
      'media.uploading': '上传中…',
      'media.failed': '上传失败',
      'media.remove': '移除',
      'media.tooMany': '{kind}最多 {max} 个',
      'media.badType': '不支持的文件类型',
      'settings.title': '生成设置',
      'settings.model': '模型',
      'settings.duration': '时长',
      'settings.duration.custom': '自定义',
      'settings.ratio': '画面比例',
      'settings.resolution': '分辨率',
      'settings.audio': '生成音频',
      'settings.audio.hint': '为视频同步生成音效与对白',
      'settings.seed': '随机种子',
      'settings.seed.random': '随机',
      'settings.seed.fixed': '固定',
      'settings.watermark': '添加水印',
      'settings.cost': '预计费用',
      'settings.cost.value': '约 {cost} 元',
      'settings.cost.hint': '{duration} 秒 × {price} 元/秒',
      'settings.invalid': '时长需为正整数秒',
      generate: '生成视频',
      'generate.busy': '提交中…',
      'generate.needPrompt': '请先输入提示词',
      'generate.needKey': '请先配置 API 密钥',
      'generate.uploading': '参考素材仍在上传，请稍候',
      'generate.success': '任务已创建，正在排队生成',
      'generate.failed': '创建失败：{message}',
      'generate.view': '查看任务',
      'tasks.filter.all': '全部',
      'tasks.filter.active': '进行中',
      'tasks.filter.done': '已完成',
      'tasks.filter.failed': '失败',
      'tasks.empty': '还没有任务，去「创作」生成第一条视频',
      'tasks.clearEnded': '清除已结束',
      'tasks.clearConfirm': '移除所有已结束任务的本地记录？不会影响 Sand AI 侧的结果。',
      'tasks.loadFailed': '加载任务记录失败：{message}',
      'tasks.activeCount': '{n} 个任务进行中',
      'status.queued': '排队中',
      'status.processing': '生成中',
      'status.succeeded': '已完成',
      'status.failed': '失败',
      'status.canceled': '已取消',
      'status.unknown': '未知',
      'task.rerun': '复用参数',
      'task.copy': '复制链接',
      'task.download': '下载',
      'task.delete': '删除记录',
      'task.detail': '详情',
      'task.expired': '链接已过期，点击刷新',
      'task.refresh': '刷新',
      'task.elapsed': '已等待 {time}',
      'task.fromBatch': '来自离线任务 {id}',
      'task.detailTitle': '任务详情',
      'task.request': '请求参数',
      'task.error': '错误信息',
      'task.copied': '链接已复制',
      'task.deleted': '已删除本地记录',
      'task.noVideo': '视频链接暂不可用',
      'task.loadFailed': '查询失败：{message}',
      'tasks.title': '生成任务',
      'batches.title': '离线批量任务',
      'batches.new': '新建离线任务',
      'batches.empty': '还没有离线任务。新建后可用多行提示词或 JSONL 文件批量提交，结果可逐条查看。',
      'batches.progress': '{completed} / {total} 已完成',
      'batches.counts': '成功 {succeeded} · 失败 {failed} · 进行中 {running} · 等待 {pending}',
      'batches.window': '完成窗口 {hours} 小时',
      'batches.pause': '额度不足，批次已暂停',
      'batches.result': '查看结果',
      'batches.refresh': '刷新',
      'batches.delete': '删除记录',
      'batches.download': '下载结果',
      'batches.finish.completed': '已完成',
      'batches.finish.expired': '已过期',
      'batches.running': '进行中',
      'batches.finished': '已结束',
      'batches.lines': '{n} 行',
      'batches.loadFailed': '加载离线任务失败：{message}',
      'batch.modal.title': '新建离线批量任务',
      'batch.mode.prompts': '按行输入提示词',
      'batch.mode.file': '上传 JSONL 文件',
      'batch.prompts.placeholder': '每行一个提示词，将使用当前创作页的生成设置（时长、比例、音频、种子）',
      'batch.prompts.count': '{n} 条提示词',
      'batch.file.hint': '每行 {"custom_id":"…","body":{…}}，最多 50,000 行、200 MB',
      'batch.window': '完成窗口',
      'batch.submit': '提交批次',
      'batch.submitting': '提交中…',
      'batch.needKey': '请先配置 API 密钥',
      'batch.needLines': '请至少输入一行提示词或选择文件',
      'batch.success': '离线任务已创建',
      'batch.failed': '创建失败：{message}',
      'batch.permission': '当前组织未开通离线批量，请联系 Sand AI',
      'batch.note': '离线任务使用空闲算力，不保证完成时间；每行按相同单价（0.5 元/秒）计费。',
      'batch.file.invalid': '文件格式不正确：{message}',
      'result.title': '批次结果',
      'result.customId': '编号',
      'result.task': '任务 ID',
      'result.status': '状态',
      'result.video': '结果',
      'result.empty': '暂无结果行',
      'result.loading': '加载结果…',
      'result.failed': '加载失败：{message}',
      'result.refresh': '刷新链接',
      'common.close': '关闭',
      'common.cancel': '取消',
      'common.confirm': '确定',
      'common.refresh': '刷新',
      'common.loading': '加载中…',
      'common.retry': '重试',
      'common.copy': '复制',
      'common.open': '打开',
      'common.back': '返回',
      'notice.unreachable': '无法连接本机 DSH 服务，请确认 DSH 仍在运行',
      'notice.keyMissing': 'API 密钥未配置或无效，请检查「API 密钥」设置',
      'notice.slow': '请求过于频繁，已自动放慢刷新',
    }

    const en = {
      panel: 'Sand AI Console',
      'guide.open': 'Prompt assistant',
      'guide.title': 'MAGI-2 Prompt Assistant',
      'guide.tab.templates': 'Templates',
      'guide.tab.examples': 'Examples',
      'guide.tab.checklist': 'Checklist',
      'guide.tab.assistant': 'AI assistant',
      'guide.lang': 'Prompt language',
      'guide.insert.replace': 'Replace prompt',
      'guide.insert.append': 'Append to prompt',
      'guide.inserted': 'Template inserted',
      'guide.example.load': 'Load example ({duration}s · {ratio})',
      'guide.example.loaded': 'Loaded example: {title} ({duration}s · {ratio})',
      'guide.example.note': 'Examples come from Sand AI\'s official skill "{skill}". Loading one also switches duration and aspect ratio.',
      'guide.official': 'Sand AI official prompt guide ↗',
      'guide.template.basic': 'Basic template',
      'guide.template.basic.desc': 'Subject + setting + action and change, arranged on a timeline. Good for one-line ideas, everyday scenes and product clips.',
      'guide.template.advanced': 'Advanced template',
      'guide.template.advanced.desc': 'Reference roles, action priorities, space and route, camera plan, shot-by-shot breakdown, sound and text. Good for action, multi-shot films and strict character consistency.',
      'guide.check.summary': '{ok} passed · {warn} need attention · {manual} to confirm manually',
      'guide.check.ok': 'Passed',
      'guide.check.warn': 'Attention',
      'guide.check.manual': 'Confirm',
      'guide.check.empty': 'Once you write a prompt, duration, timecodes, references and on-screen text are checked here automatically.',
      'guide.check.duration.mismatch': 'The prompt says {a}s but duration is set to {b}s; a shorter setting compresses the content proportionally.',
      'guide.check.duration.ok': 'Prompt duration {a}s matches the setting.',
      'guide.check.coverage.none': 'No timecoded segments like "0—3s" found; fine for a single shot.',
      'guide.check.coverage.ok': 'Timecodes run continuously from 0s to {end}s in {n} segment(s).',
      'guide.check.coverage.start': 'Timecodes start at {v}s; they should start at 0s.',
      'guide.check.coverage.end': 'Timecodes stop at {a}s and do not reach the {b}s setting.',
      'guide.check.coverage.gap': 'Gap or overlap between {a}s and {b}s.',
      'guide.check.quotes.warn': 'The prompt mentions on-screen text; put the exact wording in quotes such as 「」 or "".',
      'guide.check.references.unused': '{n} asset(s) uploaded; describe each one with @图1 / @视频1 and what it controls.',
      'guide.check.references.extra': 'The prompt references {label} but only {n} asset(s) of that kind are uploaded.',
      'guide.check.references.ok': 'Reference labels match the uploaded assets.',
      'guide.assistant.intro': 'Hand your idea or current prompt to the DSH assistant; the official skill "{skill}" rewrites it into a submission-ready MAGI-2 prompt with shot timing, camera, continuity and sound.',
      'guide.assistant.skill.ok': 'Skill installed in the DSH skills directory',
      'guide.assistant.skill.updated': 'Skill just installed / updated in the DSH skills directory; usable in new sessions',
      'guide.assistant.skill.missing': 'Skill not installed: re-enable the plugin and try again',
      'guide.assistant.skill.checking': 'Checking skill installation…',
      'guide.assistant.feedback': 'Feedback (optional)',
      'guide.assistant.feedback.placeholder': 'e.g. the character runs too slowly and stops after every landing; or cut at 6s…',
      'guide.assistant.draft': 'Will rewrite the current prompt ({n} characters)',
      'guide.assistant.draft.empty': 'The prompt is empty, so only the settings and feedback will be used; write your idea on the left first.',
      'guide.assistant.open': 'Open in DSH assistant',
      'guide.assistant.copy': 'Copy instruction',
      'guide.assistant.opened': 'Instruction prefilled in a new session; send it and copy the result back into the prompt box',
      'guide.assistant.unavailable': 'No DSH assistant is available here; copy the instruction into a session instead',
      'guide.assistant.copied': 'Instruction copied',
      'guide.assistant.hint': 'Opens a new DSH session with the instruction prefilled; press send, then copy the assistant\'s prompt back into the box on the left.',
      'guide.checklist.item.observable': 'Turn abstract emotions or adjectives into actions visible on screen',
      'guide.checklist.item.timepoints': 'Schedule actions and cuts with concrete times, e.g. "cut at 2.5s"',
      'guide.checklist.item.duration': 'The total duration in the prompt matches the generation setting',
      'guide.checklist.item.quotes': 'When product names, poster copy or other text must appear, put the exact wording in quotes',
      'guide.checklist.item.shooting': 'Choose the camera style for UGC / film / commercial texture, e.g. "phone camera, wide angle, natural shake" or "FPV drone shot"',
      'guide.checklist.item.style': 'For a specific style such as hand-drawn animation, combine reference images with a text description',
      'guide.checklist.item.references': 'State what each reference asset controls so the subject stays consistent across shots',
      'guide.lint.ok': '{n} checks passed',
      'guide.lint.warn': '{n} need attention',
      'guide.lint.manual': '{n} to confirm',
      'guide.lint.empty': 'Duration, timecodes and references are checked automatically',
      'task.assist': 'Improve prompt with AI',
      'status.connected': 'Connected',
      'status.unset': 'API key not set',
      'status.checking': 'Checking…',
      'key.button': 'API key',
      'key.title': 'Sand AI API key',
      'key.desc': 'The key is stored in the local credential store (SAND_AI_API_KEY). Every request to api.sandai.cn is relayed by the local DSH host and never reaches the browser.',
      'key.placeholder': 'Paste your Sand AI API key',
      'key.save': 'Save',
      'key.remove': 'Remove',
      'key.source': 'Source: {source}',
      'key.current': 'Current: {masked}',
      'key.hint': 'Create an organization API key on platform.sandai.cn under "API 密钥".',
      'key.saved': 'API key saved',
      'key.removed': 'API key removed',
      'key.invalid': 'Invalid key format (no whitespace or special characters)',
      'key.failed': 'Save failed: {message}',
      usage: 'Usage',
      'tab.create': 'Create',
      'tab.tasks': 'Tasks',
      'tab.batches': 'Batches',
      'tab.tasks.count': 'Tasks {n}',
      'tab.batches.count': 'Batches {n}',
      'mode.label': 'Mode',
      'mode.text': 'Text to video',
      'mode.image': 'Image to video',
      'mode.video': 'Reference video',
      'mode.audio': 'Reference audio',
      'prompt.label': 'Prompt',
      'prompt.placeholder': 'Describe the scene, motion and camera, e.g. "Early morning at the beach, slow dolly-in, a white puppy chasing seagulls…"',
      'prompt.enhance': 'Enhance prompt (let the model expand details)',
      'media.label': 'Reference media',
      'media.image': 'Images',
      'media.video': 'Videos',
      'media.audio': 'Audio',
      'media.add': 'Add',
      'media.hint.image': 'Up to 10 images, JPEG/PNG/WebP, < 30 MB each',
      'media.hint.video': 'Up to 5 clips, ≤ 30 s total, MP4/MOV, 2–30 s each',
      'media.hint.audio': 'Up to 5 clips, ≤ 30 s total, WAV/MP3, 2–30 s each',
      'media.drop': 'Drop files here or click to add',
      'media.uploading': 'Uploading…',
      'media.failed': 'Upload failed',
      'media.remove': 'Remove',
      'media.tooMany': 'At most {max} {kind} items',
      'media.badType': 'Unsupported file type',
      'settings.title': 'Settings',
      'settings.model': 'Model',
      'settings.duration': 'Duration',
      'settings.duration.custom': 'Custom',
      'settings.ratio': 'Aspect ratio',
      'settings.resolution': 'Resolution',
      'settings.audio': 'Generate audio',
      'settings.audio.hint': 'Generate sound effects and speech in sync',
      'settings.seed': 'Seed',
      'settings.seed.random': 'Random',
      'settings.seed.fixed': 'Fixed',
      'settings.watermark': 'Add watermark',
      'settings.cost': 'Estimated cost',
      'settings.cost.value': '≈ {cost} CNY',
      'settings.cost.hint': '{duration} s × {price} CNY/s',
      'settings.invalid': 'Duration must be a positive whole number of seconds',
      generate: 'Generate video',
      'generate.busy': 'Submitting…',
      'generate.needPrompt': 'Enter a prompt first',
      'generate.needKey': 'Configure the API key first',
      'generate.uploading': 'Reference media is still uploading',
      'generate.success': 'Task created and queued',
      'generate.failed': 'Creation failed: {message}',
      'generate.view': 'View tasks',
      'tasks.filter.all': 'All',
      'tasks.filter.active': 'Active',
      'tasks.filter.done': 'Completed',
      'tasks.filter.failed': 'Failed',
      'tasks.empty': 'No tasks yet — create your first video under "Create"',
      'tasks.clearEnded': 'Clear ended',
      'tasks.clearConfirm': 'Remove all ended tasks from the local history? Results on Sand AI are not affected.',
      'tasks.loadFailed': 'Failed to load tasks: {message}',
      'tasks.activeCount': '{n} active',
      'status.queued': 'Queued',
      'status.processing': 'Processing',
      'status.succeeded': 'Succeeded',
      'status.failed': 'Failed',
      'status.canceled': 'Canceled',
      'status.unknown': 'Unknown',
      'task.rerun': 'Reuse settings',
      'task.copy': 'Copy link',
      'task.download': 'Download',
      'task.delete': 'Delete record',
      'task.detail': 'Details',
      'task.expired': 'Link expired — click to refresh',
      'task.refresh': 'Refresh',
      'task.elapsed': 'Waiting {time}',
      'task.fromBatch': 'From batch {id}',
      'task.detailTitle': 'Task details',
      'task.request': 'Request',
      'task.error': 'Error',
      'task.copied': 'Link copied',
      'task.deleted': 'Local record deleted',
      'task.noVideo': 'Video link unavailable',
      'task.loadFailed': 'Query failed: {message}',
      'tasks.title': 'Generation tasks',
      'batches.title': 'Offline batches',
      'batches.new': 'New batch',
      'batches.empty': 'No batches yet. Create one from multiple prompts or a JSONL file and review each row.',
      'batches.progress': '{completed} / {total} completed',
      'batches.counts': '{succeeded} succeeded · {failed} failed · {running} running · {pending} pending',
      'batches.window': 'Completion window {hours} h',
      'batches.pause': 'Paused: insufficient credits',
      'batches.result': 'Results',
      'batches.refresh': 'Refresh',
      'batches.delete': 'Delete record',
      'batches.download': 'Download results',
      'batches.finish.completed': 'Completed',
      'batches.finish.expired': 'Expired',
      'batches.running': 'Running',
      'batches.finished': 'Finished',
      'batches.lines': '{n} lines',
      'batches.loadFailed': 'Failed to load batches: {message}',
      'batch.modal.title': 'New offline batch',
      'batch.mode.prompts': 'One prompt per line',
      'batch.mode.file': 'Upload JSONL',
      'batch.prompts.placeholder': 'One prompt per line, using the settings currently chosen on the Create tab (duration, ratio, audio, seed)',
      'batch.prompts.count': '{n} prompts',
      'batch.file.hint': 'One {"custom_id":"…","body":{…}} per line, up to 50,000 lines / 200 MB',
      'batch.window': 'Completion window',
      'batch.submit': 'Submit batch',
      'batch.submitting': 'Submitting…',
      'batch.needKey': 'Configure the API key first',
      'batch.needLines': 'Enter at least one prompt or choose a file',
      'batch.success': 'Batch created',
      'batch.failed': 'Creation failed: {message}',
      'batch.permission': 'Offline batches are not enabled for this organization — contact Sand AI',
      'batch.note': 'Batches run on idle compute with no completion-time guarantee; each line is billed at the same rate (CNY 0.5/s).',
      'batch.file.invalid': 'Invalid file: {message}',
      'result.title': 'Batch results',
      'result.customId': 'ID',
      'result.task': 'Task',
      'result.status': 'Status',
      'result.video': 'Result',
      'result.empty': 'No result rows yet',
      'result.loading': 'Loading results…',
      'result.failed': 'Failed to load: {message}',
      'result.refresh': 'Refresh link',
      'common.close': 'Close',
      'common.cancel': 'Cancel',
      'common.confirm': 'OK',
      'common.refresh': 'Refresh',
      'common.loading': 'Loading…',
      'common.retry': 'Retry',
      'common.copy': 'Copy',
      'common.open': 'Open',
      'common.back': 'Back',
      'notice.unreachable': 'Cannot reach the local DSH host — make sure DSH is still running',
      'notice.keyMissing': 'API key is missing or invalid — check "API key"',
      'notice.slow': 'Too many requests — refresh slowed down automatically',
    }

    function translate(lang, key, params) {
      const table = lang === 'zh' ? zh : en
      let text = table[key] ?? zh[key] ?? key
      if (params) {
        for (const [name, value] of Object.entries(params)) text = text.split(`{${name}}`).join(String(value))
      }
      return text
    }

    // -------------------------------------------------------------- helpers
    async function api(path, options = {}) {
      let response
      try {
        response = await fetch(`${API}${path}`, { credentials: 'same-origin', ...options })
      } catch (error) {
        const failure = new Error(String(error?.message ?? error))
        failure.code = 'unreachable'
        throw failure
      }
      const type = response.headers.get('content-type') ?? ''
      const data = type.includes('json') ? await response.json().catch(() => null) : await response.text()
      if (!response.ok) {
        const failure = new Error((data && data.message) || (typeof data === 'string' && data) || `HTTP ${response.status}`)
        failure.status = response.status
        failure.code = data?.code
        failure.details = data?.details
        throw failure
      }
      return { data, response }
    }

    const promptOf = request => request?.parts?.find(part => part.type === 'text')?.text ?? ''
    const mediaOf = (request, type) => (request?.parts ?? []).filter(part => part.type === `reference_${type}`)
      .map(part => part[type]).filter(Boolean)

    function settingsOf(request) {
      if (!request) return { ...DEFAULT_SETTINGS }
      const custom = Number.isInteger(request.duration) && !DURATIONS.includes(request.duration)
      return {
        duration: custom ? 'custom' : (request.duration ?? DEFAULT_SETTINGS.duration),
        customDuration: custom ? String(request.duration) : '',
        aspectRatio: request.aspectRatio ?? DEFAULT_SETTINGS.aspectRatio,
        generateAudio: request.generateAudio ?? true,
        seedMode: typeof request.seed === 'number' && request.seed >= 0 ? 'fixed' : 'random',
        seed: typeof request.seed === 'number' && request.seed >= 0 ? String(request.seed) : '',
        watermark: request.watermark ?? false,
        enhancePrompt: request.enhancePrompt ?? false,
      }
    }

    function durationOf(settings) {
      const value = settings.duration === 'custom' ? Number(settings.customDuration) : settings.duration
      return Number.isInteger(value) && value > 0 ? value : null
    }

    function buildGenerationBody(prompt, media, settings) {
      const parts = [{ type: 'text', text: prompt }]
      for (const item of media.images) if (item.status === 'ok') parts.push({ type: 'reference_image', image: { assetId: item.id } })
      for (const item of media.videos) if (item.status === 'ok') parts.push({ type: 'reference_video', video: { assetId: item.id } })
      for (const item of media.audios) if (item.status === 'ok') parts.push({ type: 'reference_audio', audio: { assetId: item.id } })
      const body = {
        model: 'magi-2',
        parts,
        duration: durationOf(settings),
        aspectRatio: settings.aspectRatio,
        resolution: '1080p',
        generateAudio: settings.generateAudio,
        watermark: settings.watermark,
      }
      if (settings.enhancePrompt) body.enhancePrompt = true
      if (settings.seedMode === 'fixed') {
        const seed = Number(settings.seed)
        if (Number.isInteger(seed) && seed >= 0 && seed <= 4294967295) body.seed = seed
      }
      return body
    }

    const formatTime = value => {
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return ''
      return new Intl.DateTimeFormat(undefined, { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(date)
    }

    function formatElapsed(from, to = Date.now()) {
      const ms = to - new Date(from).getTime()
      if (!Number.isFinite(ms) || ms < 0) return ''
      const seconds = Math.floor(ms / 1000)
      if (seconds < 60) return `${seconds}s`
      const minutes = Math.floor(seconds / 60)
      if (minutes < 60) return `${minutes}m ${seconds % 60}s`
      return `${Math.floor(minutes / 60)}h ${minutes % 60}m`
    }

    const linkExpired = output => Boolean(output?.urlExpiresAt && Date.parse(output.urlExpiresAt) <= Date.now())

    const emptyMedia = () => ({ images: [], videos: [], audios: [] })

    // ---------------------------------------------------------------- styles
    const CSS = `
.sac-page { position: relative; display: flex; flex-direction: column; width: 100%; height: 100%; min-width: 0; min-height: 0; overflow: hidden; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); font-size: 14px; line-height: 1.6; }
.sac-heading { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 16px; padding: 20px clamp(20px, 4vw, 40px) 0; }
[data-platform='darwin'] .sac-heading { padding-top: calc(20px + var(--dsh-frame-top-clearance, 0px)); }
.sac-heading h1 { margin: 0; font-size: 20px; line-height: 28px; font-weight: 500; }
.sac-heading-left { display: flex; align-items: center; gap: 12px; min-width: 0; }
.sac-heading-right { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.sac-chip { display: inline-flex; align-items: center; gap: 6px; height: 26px; padding: 0 10px; border-radius: 13px; font-size: 12px; line-height: 1; border: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-1); white-space: nowrap; }
.sac-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--dsw-alias-state-idle-primary); flex: none; }
.sac-dot.ok { background: var(--dsw-alias-state-success-primary); }
.sac-dot.warn { background: var(--dsw-alias-state-warn-primary); }
.sac-dot.err { background: var(--dsw-alias-state-error-primary); }
.sac-dot.busy { background: var(--dsw-alias-brand-primary); animation: sac-pulse 1.2s ease-in-out infinite; }
@keyframes sac-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }
.sac-tabs { display: flex; gap: 4px; padding: 14px clamp(20px, 4vw, 40px) 0; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.sac-tab { position: relative; appearance: none; border: 0; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 14px; height: 36px; padding: 0 12px; cursor: pointer; border-radius: 6px 6px 0 0; }
.sac-tab:hover { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-1); }
.sac-tab[aria-selected='true'] { color: var(--dsw-alias-label-primary); font-weight: 500; }
.sac-tab[aria-selected='true']::after { content: ''; position: absolute; left: 12px; right: 12px; bottom: -1px; height: 2px; border-radius: 1px; background: var(--dsw-alias-brand-primary); }
.sac-tab-count { display: inline-block; margin-left: 6px; padding: 0 6px; height: 18px; line-height: 18px; border-radius: 9px; font-size: 11px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); }
.sac-body { flex: 1; min-height: 0; overflow: auto; scrollbar-gutter: stable; --dsh-scrollbar-width: 9px; --dsh-scrollbar-thumb-border: 2px; }
.sac-content { max-width: 1280px; margin: 0 auto; padding: 20px clamp(20px, 4vw, 40px) 48px; box-sizing: border-box; display: flex; flex-direction: column; gap: 16px; }
.sac-create { display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: 20px; align-items: start; }
@media (max-width: 980px) { .sac-create { grid-template-columns: minmax(0, 1fr); } }
.sac-card { background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; padding: 16px; display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.sac-card-title { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 13px; font-weight: 500; color: var(--dsw-alias-label-secondary); margin: 0; }
.sac-card-title strong { color: var(--dsw-alias-label-primary); font-weight: 500; font-size: 14px; }
.sac-segmented { display: inline-flex; flex-wrap: wrap; gap: 4px; padding: 3px; border-radius: 8px; background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1); }
.sac-seg { appearance: none; border: 0; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 13px; height: 28px; padding: 0 12px; border-radius: 6px; cursor: pointer; white-space: nowrap; }
.sac-seg:hover { color: var(--dsw-alias-label-primary); }
.sac-seg[aria-pressed='true'] { background: var(--dsw-alias-bg-overlay); color: var(--dsw-alias-label-primary); box-shadow: 0 1px 2px rgba(0,0,0,0.08); font-weight: 500; }
.sac-seg:disabled { opacity: 0.5; cursor: not-allowed; }
.sac-textarea { width: 100%; box-sizing: border-box; min-height: 150px; resize: vertical; padding: 12px 14px; border-radius: 10px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font: inherit; font-size: 14px; line-height: 1.6; }
.sac-textarea:focus { outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-alias-brand-primary); outline-offset: -1px; border-color: transparent; }
.sac-textarea::placeholder, .sac-input::placeholder { color: var(--dsw-alias-label-secondary); opacity: 0.75; }
.sac-input { width: 100%; box-sizing: border-box; height: 34px; padding: 0 12px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font: inherit; font-size: 14px; }
.sac-input:focus { outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-alias-brand-primary); outline-offset: -1px; border-color: transparent; }
.sac-hint { font-size: 12px; color: var(--dsw-alias-label-secondary); margin: 0; }
.sac-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.sac-row-left { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.sac-switch { position: relative; display: inline-flex; align-items: center; width: 36px; height: 20px; border-radius: 10px; border: 0; padding: 0; cursor: pointer; background: var(--dsw-alias-state-idle-primary); transition: background 0.15s; flex: none; }
.sac-switch[aria-checked='true'] { background: var(--dsw-alias-brand-primary); }
.sac-switch::after { content: ''; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%; background: #fff; transition: transform 0.15s; box-shadow: 0 1px 2px rgba(0,0,0,0.2); }
.sac-switch[aria-checked='true']::after { transform: translateX(16px); }
.sac-switch:focus-visible { outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.sac-btn { appearance: none; display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 34px; padding: 0 14px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; font-weight: 500; cursor: pointer; white-space: nowrap; transition: background 0.12s, border-color 0.12s; }
.sac-btn:hover { background: var(--dsw-alias-bg-layer-2); }
.sac-btn:disabled { opacity: 0.55; cursor: not-allowed; }
.sac-btn:focus-visible { outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.sac-btn.primary { background: var(--dsw-alias-brand-primary); border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-label-primary-foreground, #fff); }
.sac-btn.primary:hover { filter: brightness(1.05); }
.sac-btn.danger { color: var(--dsw-alias-state-error-primary); }
.sac-btn.big { height: 44px; font-size: 15px; border-radius: 10px; width: 100%; }
.sac-btn.sm { height: 28px; padding: 0 10px; font-size: 12px; }
.sac-icon-btn { appearance: none; display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; border-radius: 6px; border: 0; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; font-size: 18px; line-height: 1; }
.sac-icon-btn:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.sac-link { color: var(--dsw-alias-brand-primary); text-decoration: none; font-size: 13px; }
.sac-link:hover { text-decoration: underline; }
.sac-media-grid { display: flex; flex-wrap: wrap; gap: 10px; }
.sac-thumb { position: relative; width: 92px; height: 92px; border-radius: 8px; overflow: hidden; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); display: flex; align-items: center; justify-content: center; color: var(--dsw-alias-label-secondary); }
.sac-thumb img, .sac-thumb video { width: 100%; height: 100%; object-fit: cover; display: block; }
.sac-thumb .sac-thumb-label { position: absolute; left: 0; right: 0; bottom: 0; padding: 2px 6px; font-size: 10px; line-height: 14px; background: rgba(0,0,0,0.55); color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sac-thumb .sac-thumb-x { position: absolute; top: 3px; right: 3px; width: 20px; height: 20px; border-radius: 50%; border: 0; background: rgba(0,0,0,0.6); color: #fff; font-size: 14px; line-height: 1; cursor: pointer; display: flex; align-items: center; justify-content: center; opacity: 0; transition: opacity 0.12s; }
.sac-thumb:hover .sac-thumb-x { opacity: 1; }
.sac-thumb .sac-thumb-state { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; flex-direction: column; gap: 4px; background: color-mix(in srgb, var(--dsw-alias-bg-base) 80%, transparent); font-size: 11px; text-align: center; padding: 4px; }
.sac-thumb.err { border-color: var(--dsw-alias-state-error-primary); }
.sac-thumb .sac-thumb-state.err { color: var(--dsw-alias-state-error-primary); }
.sac-add { width: 92px; height: 92px; border-radius: 8px; border: 1px dashed var(--dsw-alias-border-l2); background: transparent; color: var(--dsw-alias-label-secondary); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; cursor: pointer; font: inherit; font-size: 11px; transition: border-color 0.12s, color 0.12s; }
.sac-add:hover, .sac-add.drag { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); }
.sac-add input { display: none; }
.sac-ratio { display: inline-flex; align-items: center; justify-content: center; border: 1.5px solid currentColor; border-radius: 2px; margin-right: 6px; flex: none; }
.sac-cost { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; padding: 10px 12px; border-radius: 8px; background: var(--dsw-alias-bg-layer-2); }
.sac-cost strong { font-size: 16px; font-weight: 600; }
.sac-field-error { color: var(--dsw-alias-state-error-primary); font-size: 12px; margin: 0; }
.sac-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.sac-filter { display: inline-flex; gap: 4px; padding: 3px; border-radius: 8px; background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); }
.sac-filter .sac-seg { height: 26px; }
.sac-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 16px; }
.sac-task { background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; overflow: hidden; display: flex; flex-direction: column; min-width: 0; transition: border-color 0.12s, transform 0.12s; }
.sac-task:hover { border-color: var(--dsw-alias-border-l2); }
.sac-task-frame { position: relative; aspect-ratio: 16 / 9; background: var(--dsw-alias-bg-layer-2); overflow: hidden; display: flex; align-items: center; justify-content: center; }
.sac-task-frame video { width: 100%; height: 100%; object-fit: contain; display: block; background: #000; }
.sac-task-frame.failed { color: var(--dsw-alias-state-error-primary); }
.sac-task-state { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; text-align: center; padding: 12px; background: var(--dsw-alias-bg-layer-2); }
.sac-task-state.shimmer { background: linear-gradient(100deg, var(--dsw-alias-bg-layer-2) 30%, var(--dsw-alias-bg-layer-1) 50%, var(--dsw-alias-bg-layer-2) 70%); background-size: 200% 100%; animation: sac-shimmer 1.6s linear infinite; }
@keyframes sac-shimmer { to { background-position: -200% 0; } }
.sac-task-state .sac-spinner { width: 28px; height: 28px; border-radius: 50%; border: 3px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 25%, transparent); border-top-color: var(--dsw-alias-brand-primary); animation: sac-spin 0.9s linear infinite; }
@keyframes sac-spin { to { transform: rotate(360deg); } }
.sac-task-state .sac-state-text { font-size: 13px; font-weight: 500; display: flex; align-items: center; gap: 6px; }
.sac-task-state .sac-state-sub { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.sac-task-state button { background: transparent; border: 0; color: var(--dsw-alias-brand-primary); cursor: pointer; font: inherit; font-size: 12px; padding: 0; text-decoration: underline; }
.sac-badge { position: absolute; top: 8px; left: 8px; display: inline-flex; align-items: center; gap: 5px; height: 22px; padding: 0 8px; border-radius: 11px; font-size: 11px; font-weight: 500; line-height: 1; background: var(--dsw-alias-bg-overlay); border: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary); backdrop-filter: blur(4px); }
.sac-badge .sac-dot { width: 6px; height: 6px; }
.sac-badge.ok { color: var(--dsw-alias-state-success-primary); } .sac-badge.ok .sac-dot { background: var(--dsw-alias-state-success-primary); }
.sac-badge.err { color: var(--dsw-alias-state-error-primary); } .sac-badge.err .sac-dot { background: var(--dsw-alias-state-error-primary); }
.sac-badge.busy { color: var(--dsw-alias-brand-primary); }
.sac-task-info { padding: 10px 12px 12px; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.sac-task-prompt { font-size: 13px; line-height: 1.45; margin: 0; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; word-break: break-word; }
.sac-task-meta { font-size: 12px; color: var(--dsw-alias-label-secondary); display: flex; gap: 8px; flex-wrap: wrap; }
.sac-task-actions { display: flex; gap: 4px; flex-wrap: wrap; margin-top: 2px; }
.sac-task-actions .sac-btn { height: 26px; padding: 0 8px; font-size: 12px; font-weight: 400; border-color: transparent; background: transparent; color: var(--dsw-alias-label-secondary); }
.sac-task-actions .sac-btn:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.sac-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; padding: 56px 20px; text-align: center; color: var(--dsw-alias-label-secondary); border: 1px dashed var(--dsw-alias-border-l2); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); }
.sac-empty-icon { width: 56px; height: 56px; color: var(--dsw-alias-state-idle-primary); }
.sac-batch { background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; padding: 14px 16px; display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.sac-batch-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.sac-batch-head .sac-batch-id { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 13px; }
.sac-batch-meta { font-size: 12px; color: var(--dsw-alias-label-secondary); display: flex; gap: 12px; flex-wrap: wrap; }
.sac-progress { position: relative; height: 6px; border-radius: 3px; background: var(--dsw-alias-bg-layer-2); overflow: hidden; }
.sac-progress > i { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 3px; background: var(--dsw-alias-brand-primary); transition: width 0.4s; }
.sac-progress > i.err { background: var(--dsw-alias-state-error-primary); }
.sac-progress > i.ok { background: var(--dsw-alias-state-success-primary); }
.sac-batch-actions { display: flex; gap: 6px; flex-wrap: wrap; }
.sac-notice { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 12px; border-radius: 8px; font-size: 13px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); }
.sac-notice.err { border-color: var(--dsw-alias-state-error-primary); color: var(--dsw-alias-state-error-primary); }
.sac-notice.ok { color: var(--dsw-alias-state-success-primary); }
.sac-toast { position: absolute; left: 50%; bottom: 24px; transform: translateX(-50%); max-width: min(520px, calc(100% - 32px)); padding: 10px 14px; border-radius: 8px; background: var(--dsw-alias-tooltip-key-bg, var(--dsw-alias-bg-overlay)); color: var(--dsw-alias-label-primary); border: 1px solid var(--dsw-alias-border-l1); box-shadow: var(--dsw-shadow-lv2, 0 4px 16px rgba(0,0,0,0.16)); font-size: 13px; z-index: 20; display: flex; align-items: center; gap: 10px; animation: sac-fade 0.15s ease-out; }
.sac-toast.err { color: var(--dsw-alias-state-error-primary); }
@keyframes sac-fade { from { opacity: 0; transform: translate(-50%, 6px); } to { opacity: 1; transform: translate(-50%, 0); } }
.sac-backdrop { position: fixed; inset: 0; z-index: 1000; background: rgba(0,0,0,0.45); display: flex; align-items: center; justify-content: center; padding: 24px; animation: sac-fade2 0.12s ease-out; }
@keyframes sac-fade2 { from { opacity: 0; } to { opacity: 1; } }
.sac-modal { width: 560px; max-width: 100%; max-height: calc(100vh - 48px); display: flex; flex-direction: column; border-radius: 12px; background: var(--dsw-alias-bg-overlay); color: var(--dsw-alias-label-primary); border: 1px solid var(--dsw-alias-border-l1); box-shadow: var(--dsw-shadow-lv3, 0 12px 40px rgba(0,0,0,0.24)); outline: none; }
.sac-modal-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 16px 10px 20px; }
.sac-modal-head h2 { margin: 0; font-size: 16px; font-weight: 500; line-height: 24px; }
.sac-modal-body { padding: 4px 20px 16px; display: flex; flex-direction: column; gap: 12px; overflow: auto; min-height: 0; }
.sac-modal-foot { display: flex; justify-content: flex-end; gap: 8px; padding: 12px 20px 16px; border-top: 1px solid var(--dsw-alias-border-l1); }
.sac-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.sac-table th, .sac-table td { text-align: left; padding: 8px 10px; border-bottom: 1px solid var(--dsw-alias-border-l1); vertical-align: middle; }
.sac-table th { color: var(--dsw-alias-label-secondary); font-weight: 500; font-size: 12px; }
.sac-table td.mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; }
.sac-table video { width: 120px; height: 68px; object-fit: contain; background: #000; border-radius: 4px; display: block; }
.sac-pre { margin: 0; padding: 10px 12px; border-radius: 8px; background: var(--dsw-alias-bg-layer-2); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; line-height: 1.5; white-space: pre-wrap; word-break: break-all; max-height: 240px; overflow: auto; }
.sac-detail-row { display: grid; grid-template-columns: 96px minmax(0, 1fr); gap: 8px; font-size: 13px; }
.sac-detail-row span:nth-child(1) { color: var(--dsw-alias-label-secondary); }
.sac-detail-row code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; word-break: break-all; }
.sac-dropzone { border: 1px dashed var(--dsw-alias-border-l2); border-radius: 10px; padding: 16px; display: flex; flex-direction: column; align-items: center; gap: 6px; color: var(--dsw-alias-label-secondary); text-align: center; cursor: pointer; }
.sac-dropzone:hover, .sac-dropzone.drag { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); }
.sac-dropzone input { display: none; }
.sac-media-row { display: grid; grid-template-columns: 64px minmax(0, 1fr); gap: 10px; align-items: start; }
.sac-media-row-label { font-size: 13px; color: var(--dsw-alias-label-primary); font-weight: 500; padding-top: 4px; }
.sac-media-row-label small { display: block; font-weight: 400; color: var(--dsw-alias-label-secondary); font-size: 11px; }
.sac-mode-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.sac-mode-chip { display: inline-flex; align-items: center; gap: 6px; height: 24px; padding: 0 10px; border-radius: 12px; font-size: 12px; border: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-1); }
.sac-mode-chip.on { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); }
.sac-mode-chip .sac-dot { width: 6px; height: 6px; background: var(--dsw-alias-state-idle-primary); }
.sac-mode-chip.on .sac-dot { background: var(--dsw-alias-brand-primary); }
.sac-kbd { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.sac-lint { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: -4px 0 4px; }
.sac-lint-chip { appearance: none; display: inline-flex; align-items: center; gap: 5px; height: 24px; padding: 0 9px; border-radius: 12px; font: inherit; font-size: 12px; border: 1px solid var(--dsw-alias-border-l1); background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; }
.sac-lint-chip.ok { color: var(--dsw-alias-state-success-primary); }
.sac-lint-chip.warn { color: #c98a1a; border-color: currentColor; font-weight: 500; }
.sac-lint-chip:hover { background: var(--dsw-alias-bg-layer-2); }
.sac-tabs { display: flex; gap: 4px; border-bottom: 1px solid var(--dsw-alias-border-l1); padding: 0 20px; }
.sac-tab { appearance: none; border: 0; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 13px; height: 38px; padding: 0 10px; margin-bottom: -1px; border-bottom: 2px solid transparent; cursor: pointer; white-space: nowrap; }
.sac-tab:hover { color: var(--dsw-alias-label-primary); }
.sac-tab[aria-selected='true'] { color: var(--dsw-alias-label-primary); border-bottom-color: var(--dsw-alias-brand-primary); font-weight: 500; }
.sac-tab .sac-lint-dot { display: inline-block; width: 6px; height: 6px; border-radius: 50%; background: #c98a1a; margin-left: 4px; vertical-align: middle; }
.sac-guide-card { display: flex; flex-direction: column; gap: 8px; padding: 12px 14px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; background: var(--dsw-alias-bg-base); }
.sac-guide-card h4 { margin: 0; font-size: 14px; font-weight: 500; line-height: 20px; }
.sac-preview { max-height: 220px; overflow: auto; white-space: pre-wrap; word-break: break-word; user-select: text; }
.sac-check-item { display: grid; grid-template-columns: 22px minmax(0, 1fr); gap: 10px; padding: 10px 4px; border-bottom: 1px solid var(--dsw-alias-border-l1); font-size: 13px; line-height: 20px; align-items: start; }
.sac-check-item:last-child { border-bottom: 0; }
.sac-check-icon { width: 18px; height: 18px; margin-top: 1px; display: inline-flex; align-items: center; justify-content: center; border-radius: 50%; font-size: 11px; font-weight: 600; }
.sac-check-icon.ok { color: var(--dsw-alias-state-success-primary); }
.sac-check-icon.warn { color: #c98a1a; }
.sac-check-icon.manual { color: var(--dsw-alias-label-tertiary); }
.sac-check-notes { display: flex; flex-direction: column; gap: 2px; margin-top: 2px; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.sac-check-item.warn .sac-check-notes { color: #c98a1a; }
.sac-check-item input[type='checkbox'] { width: 16px; height: 16px; margin: 2px 0 0; accent-color: var(--dsw-alias-brand-primary); }
.sac-check-item.done > label { color: var(--dsw-alias-label-secondary); text-decoration: line-through; }
.sac-skill-status { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.sac-skill-status code { font-size: 11px; word-break: break-all; }
@media (prefers-reduced-motion: reduce) { .sac-page *, .sac-page *::before, .sac-page *::after { animation: none !important; transition: none !important; } }
`

    // -------------------------------------------------------------- primitives
    function Switch({ checked, onChange, label }) {
      return h('button', {
        type: 'button', className: 'sac-switch', role: 'switch', 'aria-checked': checked ? 'true' : 'false',
        'aria-label': label, onClick: () => onChange(!checked),
      })
    }

    function Segmented({ options, value, onChange, ariaLabel }) {
      return h('div', { className: 'sac-segmented', role: 'group', 'aria-label': ariaLabel },
        options.map(option => h('button', {
          key: option.value, type: 'button', className: 'sac-seg', 'aria-pressed': value === option.value ? 'true' : 'false',
          onClick: () => onChange(option.value),
        }, option.label)))
    }

    function Modal({ title, onClose, footer, children, width }) {
      const ref = useRef(null)
      useEffect(() => {
        const previous = document.activeElement
        ref.current?.focus()
        const onKey = event => {
          if (event.key === 'Escape') { event.stopPropagation(); onClose() }
        }
        window.addEventListener('keydown', onKey, true)
        return () => { window.removeEventListener('keydown', onKey, true); if (previous && typeof previous.focus === 'function') previous.focus() }
      }, [onClose])
      return h('div', { className: 'sac-backdrop', onMouseDown: event => { if (event.target === event.currentTarget) onClose() } },
        h('div', { className: 'sac-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabIndex: -1, ref, style: width ? { width } : undefined },
          h('div', { className: 'sac-modal-head' },
            h('h2', null, title),
            h('button', { type: 'button', className: 'sac-icon-btn', onClick: onClose, 'aria-label': 'Close' }, '×')),
          h('div', { className: 'sac-modal-body' }, children),
          footer ? h('div', { className: 'sac-modal-foot' }, footer) : null))
    }

    function RatioGlyph({ ratio }) {
      const [w, hh] = ratio.split(':').map(Number)
      const width = w >= hh ? 22 : Math.round(22 * w / hh)
      const height = hh > w ? 22 : Math.round(22 * hh / w)
      return h('span', { className: 'sac-ratio', 'aria-hidden': 'true', style: { width: `${width}px`, height: `${height}px` } })
    }

    function MediaThumb({ item, onRemove, t }) {
      const label = item.kind === 'image' ? (item.previewUrl ? h('img', { src: item.previewUrl, alt: item.name }) : null)
        : item.kind === 'video' && item.previewUrl ? h('video', { src: item.previewUrl, muted: true }) : null
      return h('div', { className: `sac-thumb${item.status === 'error' ? ' err' : ''}`, title: item.name },
        label,
        h('span', { className: 'sac-thumb-label' }, item.status === 'ok' ? `#${item.id}` : item.name),
        item.status === 'uploading' ? h('div', { className: 'sac-thumb-state' }, h('span', { className: 'sac-spinner' }), h('span', null, t('media.uploading'))) : null,
        item.status === 'error' ? h('div', { className: 'sac-thumb-state err' }, h('span', null, t('media.failed')), h('span', { style: { fontSize: 10 } }, item.error ?? '')) : null,
        item.status !== 'uploading' ? h('button', { type: 'button', className: 'sac-thumb-x', 'aria-label': t('media.remove'), onClick: () => onRemove(item) }, '×') : null)
    }

    // ------------------------------------------------------------------ icons
    function Icon({ name, size = 18, className }) {
      const common = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', className, 'aria-hidden': 'true' }
      const paths = {
        film: [h('rect', { key: 'r', x: 3, y: 4, width: 18, height: 16, rx: 2.5 }), h('path', { key: 'p', d: 'M3 9h18M7 4v5M12 4v5M17 4v5' })],
        plus: [h('path', { key: 'p', d: 'M12 5v14M5 12h14' })],
        video: [h('rect', { key: 'r', x: 3, y: 6, width: 13, height: 12, rx: 2 }), h('path', { key: 'p', d: 'M16 10l5-3v10l-5-3z' })],
        image: [h('rect', { key: 'r', x: 3, y: 4, width: 18, height: 16, rx: 2.5 }), h('circle', { key: 'c', cx: 8.5, cy: 9.5, r: 1.5 }), h('path', { key: 'p', d: 'M21 16l-5-5-9 9' })],
        music: [h('path', { key: 'p', d: 'M9 18V6l10-2v12' }), h('circle', { key: 'c1', cx: 6.5, cy: 18, r: 2.5 }), h('circle', { key: 'c2', cx: 16.5, cy: 16, r: 2.5 })],
        play: [h('path', { key: 'p', d: 'M8 5.5v13l10-6.5z', fill: 'currentColor', stroke: 'none' })],
        refresh: [h('path', { key: 'p', d: 'M20 12a8 8 0 1 1-2.34-5.66' }), h('path', { key: 'q', d: 'M20 4v5h-5' })],
        link: [h('path', { key: 'p', d: 'M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1' }), h('path', { key: 'q', d: 'M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1' })],
        download: [h('path', { key: 'p', d: 'M12 4v12M7 11l5 5 5-5M5 20h14' })],
        trash: [h('path', { key: 'p', d: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13' })],
        info: [h('circle', { key: 'c', cx: 12, cy: 12, r: 9 }), h('path', { key: 'p', d: 'M12 11v5M12 8h.01' })],
        key: [h('circle', { key: 'c', cx: 8, cy: 15, r: 4 }), h('path', { key: 'p', d: 'M11 12l9-9M17 6l2 2M14 9l2 2' })],
        layers: [h('path', { key: 'p', d: 'M12 3l9 5-9 5-9-5z' }), h('path', { key: 'q', d: 'M3 13l9 5 9-5' })],
        external: [h('path', { key: 'p', d: 'M14 4h6v6M20 4l-9 9' }), h('path', { key: 'q', d: 'M19 13v6H5V5h6' })],
        alert: [h('path', { key: 'p', d: 'M12 4l9 16H3z' }), h('path', { key: 'q', d: 'M12 10v4M12 17h.01' })],
        spark: [h('path', { key: 'p', d: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z' })],
        book: [h('path', { key: 'p', d: 'M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z' }), h('path', { key: 'q', d: 'M4 19a2 2 0 0 1 2.5-2H20M8 7h8M8 11h5' })],
        check: [h('path', { key: 'p', d: 'M5 12.5l4.5 4.5L19 7.5' })],
        chat: [h('path', { key: 'p', d: 'M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4H6.5A2.5 2.5 0 0 1 4 13.5z' })],
        copy: [h('rect', { key: 'r', x: 8, y: 8, width: 12, height: 12, rx: 2 }), h('path', { key: 'p', d: 'M16 4H6a2 2 0 0 0-2 2v10' })],
      }
      return h('svg', common, ...(paths[name] ?? []))
    }

    function SandIcon({ size = 20 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('rect', { x: 2.5, y: 5.5, width: 19, height: 14, rx: 2.5 }),
        h('path', { d: 'M2.5 9.5h19M7.5 5.5v4M12.5 5.5v4M17.5 5.5v4' }),
        h('path', { d: 'M10.3 12.3v6.4l5.4-3.2z', fill: 'currentColor', stroke: 'none' }))
    }

    const StatusIcon = ({ status }) => status === 'failed' || status === 'canceled'
      ? h(Icon, { name: 'alert', size: 26 })
      : status === 'succeeded' ? h(Icon, { name: 'play', size: 26 }) : null

    // ------------------------------------------------------------ key modal
    function KeyModal({ onClose, credentials, status, onSaved, notify, t }) {
      const [value, setValue] = useState('')
      const [busy, setBusy] = useState(false)
      const [info, setInfo] = useState(status ? { configured: status.configured, source: status.source, masked: status.masked } : null)
      useEffect(() => {
        let alive = true
        ;(async () => {
          try {
            const result = await credentials.describe([API_KEY_REF])
            if (!alive) return
            if (result?.ok) {
              const entry = Array.isArray(result.value) ? result.value[0] : result.value?.[API_KEY_REF] ?? result.value
              setInfo({ configured: Boolean(entry?.configured), source: entry?.source, masked: entry?.masked })
            }
          } catch { /* host status is enough */ }
        })()
        return () => { alive = false }
      }, [credentials])
      const save = async () => {
        setBusy(true)
        try {
          const result = await credentials.set(API_KEY_REF, value.trim())
          if (!result?.ok) throw new Error(result?.error?.message ?? 'failed')
          notify(t('key.saved'), 'ok')
          onSaved()
          onClose()
        } catch (error) {
          notify(t('key.failed', { message: error.message }), 'err')
        } finally { setBusy(false) }
      }
      const remove = async () => {
        setBusy(true)
        try {
          const result = await credentials.unset(API_KEY_REF)
          if (!result?.ok) throw new Error(result?.error?.message ?? 'failed')
          notify(t('key.removed'), 'ok')
          onSaved()
          onClose()
        } catch (error) {
          notify(t('key.failed', { message: error.message }), 'err')
        } finally { setBusy(false) }
      }
      return h(Modal, { title: t('key.title'), onClose, width: 520,
        footer: [
          info?.configured ? h('button', { key: 'rm', type: 'button', className: 'sac-btn danger', onClick: remove, disabled: busy }, t('key.remove')) : null,
          h('button', { key: 'cancel', type: 'button', className: 'sac-btn', onClick: onClose }, t('common.cancel')),
          h('button', { key: 'save', type: 'button', className: 'sac-btn primary', onClick: save, disabled: busy || value.trim() === '' }, t('key.save')),
        ] },
        h('p', { className: 'sac-hint' }, t('key.desc')),
        info ? h('p', { className: 'sac-hint' }, [
          info.configured ? t('status.connected') : t('status.unset'),
          info.source ? ` · ${t('key.source', { source: info.source })}` : '',
          info.masked ? ` · ${t('key.current', { masked: info.masked })}` : '',
        ].join('')) : null,
        h('input', { className: 'sac-input', type: 'password', value, autoFocus: true, spellCheck: false,
          placeholder: t('key.placeholder'), onChange: e => setValue(e.target.value), onKeyDown: e => { if (e.key === 'Enter' && value.trim() !== '') save() } }),
        h('p', { className: 'sac-hint' }, t('key.hint')))
    }

    // --------------------------------------------------------- prompt guide
    // Templates follow Sand AI's MAGI-2 prompt guide: timecodes on their own line, action on the next.
    const TEMPLATES = {
      basic: {
        zh: [
          '@图1：主体（可选）。保持参考图中的脸、发型和服装；不沿用站姿、背景。',
          '生成一段 {d} 秒、{ratio} 的（写实 / 动画 / 手绘……）视频：（主体）在（环境）。（起因 → 发生了什么变化 → 如何结束）。',
          '',
          '【画面过程】',
          '0—{a}秒',
          '（谁做了什么；道具交给了谁；台词写明说话人和原句；音效写在出现的时段）',
          '',
          '{a}—{b}秒',
          '（需要切镜时写明切换时点和下一镜内容）',
          '',
          '{b}—{d}秒',
          '（结尾画面停在哪里）',
          '',
          '【全局要求】',
          '（全片共用的画风、光线、色彩；需要保持一致的外观；环境声 / 配乐；是否需要字幕、对白）',
        ].join('\n'),
        en: [
          '@image1: subject (optional). Keep the face, hairstyle and clothing of the reference; ignore its pose and background.',
          'Generate a {d}-second, {ratio} (live-action / animated / hand-drawn…) video: (subject) in (setting). (Setup → what changes → how it ends).',
          '',
          '[Picture]',
          '0—{a}s',
          '(Who does what; who hands over which prop; dialogue with speaker and exact line; sound cues in the interval where they occur)',
          '',
          '{a}—{b}s',
          '(For a cut, state the cut time and what the next shot shows)',
          '',
          '{b}—{d}s',
          '(Where the final frame rests)',
          '',
          '[Global requirements]',
          '(Shared style, light and color; appearance that must stay consistent; ambience / music; whether subtitles or dialogue are needed)',
        ].join('\n'),
      },
      advanced: {
        zh: [
          '【参考素材】',
          '@图1：主体 A。保持参考图中的（脸、发型、服装、配饰、身体比例）；不沿用站姿、背景或排版。',
          '@图2：主体 B。（需要保持的特征）',
          '（全片始终是同一个 A 和同一个 B；快速运动、背面、遮挡之后外观不变。）',
          '',
          '【核心创意】',
          '{d}秒，{ratio}，（写实电影 / UGC 手机拍摄 / 广告……），共 N 个镜头。（谁）在（哪里）（做什么），从（起始状态）到（结局）。',
          '',
          '【动作表现与优先级】',
          '（最重要的动作：步态、重心、接地、发力、衔接；需要排除的停顿或姿势；升格 / 快放的时段与恢复点）',
          '',
          '【主体与空间】',
          '（稳定的人名与外观特征、数量；地点与地标；前进路线；每次跳跃的起点与落点；角色左右与画面方向）',
          '',
          '【摄影规划】',
          '（摄影机由谁 / 什么平台操控：手持、稳定器、FPV、摇臂；观看重点的顺序；景别分配；节奏；运动模糊与清晰区域）',
          '',
          '【分镜过程】',
          '0.0—{a}秒',
          '首帧状态；机位与摄影机路径；主体动作与局部变化；镜尾状态（下一镜承接什么）。',
          '',
          '{a}—{b}秒',
          '硬切 / 接动作：（景别与机位）；（动作、接触、结果）；（镜尾状态）。',
          '',
          '{b}—{d}秒',
          '（最后一镜：结局画面与收尾）',
          '',
          '【声音与文字】',
          '（持续的环境声；关键音效的声源与时点；对白的说话人、原句与时段；画面文字的原文（用引号标出）、位置与呈现方式；明确不需要的音乐 / 对白 / 字幕）',
          '',
          '【全局画面】',
          '（全片持续成立的光线、色彩、材质、清晰度；哪些区域可以模糊、哪些动作仍需看清）',
          '',
          '【关键约束】',
          '（总时长、镜头数与切点；唯一的升格区间；必须保持的身份、数量与状态；必要的排除项）',
        ].join('\n'),
        en: [
          '[References]',
          '@image1: subject A. Keep the (face, hairstyle, clothing, accessories, body proportions) of the reference; ignore its pose, background or layout.',
          '@image2: subject B. (Features that must stay fixed)',
          '(The same A and the same B throughout; appearance unchanged after fast motion, back views and occlusion.)',
          '',
          '[Core idea]',
          '{d}s, {ratio}, (cinematic live action / UGC phone footage / commercial…), N shots in total. (Who) (does what) (where), from (initial state) to (ending).',
          '',
          '[Action and priorities]',
          '(The most important action: gait, weight, ground contact, push-off, transitions; poses or pauses to avoid; slow-motion / fast-playback intervals and when normal speed returns)',
          '',
          '[Subjects and space]',
          '(Stable names and appearance traits, counts; location and landmarks; route; take-off and landing points of every jump; left/right and screen direction)',
          '',
          '[Camera plan]',
          '(Who or what carries the camera: handheld, gimbal, FPV, crane; order of viewing priorities; shot-size allocation; pacing; motion blur vs. readable areas)',
          '',
          '[Shots]',
          '0.0—{a}s',
          'First-frame state; camera position and path; subject action and local change; end-of-shot state that the next shot inherits.',
          '',
          '{a}—{b}s',
          'Hard cut / match on action: (shot size and position); (action, contact, result); (end-of-shot state).',
          '',
          '{b}—{d}s',
          '(Final shot: the ending image and how it settles)',
          '',
          '[Sound and text]',
          '(Continuous ambience; source and time of key sound effects; speaker, exact line and interval of dialogue; exact on-screen text in quotes, placement and how it appears; any music / dialogue / subtitles that must be absent)',
          '',
          '[Global look]',
          '(Light, color, material and sharpness that hold for the whole piece; which areas may blur and which actions must stay readable)',
          '',
          '[Key constraints]',
          '(Total duration, shot count and cut points; the only slow-motion interval; identity, counts and states that must hold; necessary exclusions)',
        ].join('\n'),
      },
    }

    const EXAMPLES = [
      {
        id: 'store', mode: 'basic', title: '便利店买东西', duration: 15, aspectRatio: '16:9',
        prompt: [
          '【整体内容】',
          '15秒，16:9，自然写实的生活轻喜剧。一名女孩带着一只小猴子去社区便利店买东西。她只打算买口香糖，准备付款时，小猴子抱来香蕉请她一起结账；她无奈地停顿一下，最终还是替它买下。',
          '',
          '成年女孩留深棕色短发，穿浅蓝衬衫、深色牛仔裤；小猴子体型轻巧，毛色浅棕。傍晚的便利店明亮柔和，收银台旁是糖果架，附近有水果架。全片人物外观保持一致。',
          '',
          '【画面过程】',
          '0—3秒',
          '女孩把一盒绿白包装口香糖放上收银台，收银员扫码，响一声短促的「滴」。她拿出手机准备付款。',
          '',
          '3—6秒',
          '小猴子双手抱着两根相连的香蕉，从水果架走到她腿边，把香蕉举起，抬头看她。女孩准备付款的手停住。',
          '',
          '6—10秒',
          '女孩看看香蕉，再看看小猴子，轻轻呼气，嘴角露出一点无奈的笑。她接稳香蕉后，小猴子松手。她将香蕉放上收银台。',
          '',
          '10—15秒',
          '香蕉扫码后，女孩完成付款，再递回小猴子。小猴子接稳后开心地抱紧，靠到她腿边。女孩摸摸它的头，笑着摇头。最后一秒留给这段互动。',
          '',
          '【全局要求】',
          '表演自然克制，肤色自然，商品与角色特征持续一致。香蕉始终为两根，物品交接先接稳再松手。保留轻微店内环境声、脚步、包装摩擦、扫码与付款提示音，无音乐、无对白、无新增字幕。',
        ].join('\n'),
      },
      {
        id: 'parkour', mode: 'advanced', title: '屋顶跑酷竞速', duration: 20, aspectRatio: '16:9',
        prompt: [
          '【参考素材】',
          '@图片1：女孩。保持参考图中的脸、发型、服装、鞋子、配饰与身体比例。只参考人物外形，不沿用站姿、背景或排版。',
          '',
          '@图片2：一只小猴子。保持参考图中的面部、毛色、体型、四肢比例、尾巴及已有配饰。动作按真实猴子的四肢奔跑、抓握和攀跳生成。',
          '',
          '全片始终是同一名女孩和同一只小猴子。快速运动、背面、腾空与遮挡后，外观持续一致。',
          '',
          '【核心创意】',
          '20秒，16:9横屏，写实电影动作短片，共7个镜头。女孩与小猴子在欧洲海滨小镇的屋顶上高速竞速，终点是面向落日的钟楼露台。两者熟悉路线，首帧已经奔跑，一路连贯越障。小猴子最后抢先到达，女孩紧跟冲上来，两者在运动中交换默契的眼神，镜头随即展开海岸落日。',
          '',
          '【动作表现：最高优先级】',
          '女孩像训练有素的跑酷运动员。身体轻微前倾，步频紧凑，脚掌落在重心附近，接地短促，向后蹬离干脆；手臂与步伐协调，肩膀放松，头部相对稳定。身体沿前进方向持续移动。',
          '',
          '越障借已有速度完成，最后一步自然调整步幅，落地后立即接下一步。小猴子前后肢交替承重，后肢蹬出、前爪接触、身体随即通过，尾巴顺应惯性调整平衡。切镜改变观察角度，动作承接同一次持续前进。',
          '',
          '【主体与空间】',
          '傍晚小镇有赭黄石墙、干燥红陶瓦、烟囱、低矮天窗、白床单、铁栏杆和石砌钟楼。',
          '',
          '路线：低坡屋顶→天窗旁通道→一米多宽的窄巷→晾晒平台→开阔屋面→四级宽石阶→钟楼露台。女孩沿主屋面跑，小猴子沿相邻矮墙和栏杆穿行，多次与她交汇，始终向同一座钟楼推进。障碍适合连续通过。',
          '',
          '【摄影规划】',
          '画外操控的FPV负责贴近屋面穿行和揭示纵深；摄影师用稳定器平行侧跟，展示全身动作；低位追拍贴近小猴子；片尾模拟摇臂升高后撤。',
          '',
          '观看重点依次是奔跑主体、天窗接触点、并行腾空、床单下的小猴子、反超关系、撑越上阶和抵达互动。主体大小在同速跟拍时相对稳定，瓦片、烟囱和前景高速掠过体现速度。关键动作清晰，前景与背景承担主要运动模糊。',
          '',
          '整体持续推进，仅6.0—6.5秒升格，其余常速。切点落在动作相位或遮挡节点，下一镜接住原有速度，不重新起跑。',
          '',
          '【分镜过程】',
          '0.0—2.5秒',
          '首帧两者已经在前方奔跑，远处钟楼交代方向。FPV从侧后上方俯冲，在屋面上方拉平，穿过两座烟囱，贴瓦追近至能看清全身。女孩连续蹬地，小猴子沿右侧矮墙奔跃。镜尾接近天窗，保持速度。',
          '',
          '2.5—5.0秒',
          '硬切侧面全身跟拍。摄影师沿相邻通道快速平行移动，角色大小基本稳定。女孩轻快跨过天窗边框，前脚落地后脚立即蹬出，顺前进方向经过屋脊；小猴子跃到下一段屋沿，落地继续跑。镜尾女孩距巷口只剩最后两步。',
          '',
          '5.0—7.5秒',
          '硬切对面屋沿的低机位侧前方全景，起跳屋沿、身体和落脚屋面完整可见。5.0—6.0秒，女孩借最后两步蹬地跃出；小猴子从右侧较高处提前半拍跳出。6.0—6.5秒升格：女孩前脚伸向落脚点，衣发滞后摆动；小猴子前爪伸向屋沿，沿原轨迹前进。摄影机小幅侧移，显出巷隙纵深。6.5秒恢复常速，两者先后落地，吸收冲击并立即继续奔跑，冲向晾晒平台。',
          '',
          '7.5—10.0秒',
          '硬切小猴子身后的低位近距离追拍。它从床单下的空隙穿过，地面与布角近距离掠过。女孩在旁边通道并行，左手顺势拨开床单，脚步持续。布角短暂擦过镜头后滑出，露出开阔屋面；同镜持续前进，不跳换位置。',
          '',
          '10.0—13.0秒',
          '硬切侧后方FPV全景。摄影机追上后向屋沿外侧掠出短弧，摇摄跟住两者，再略微抬高，显露窄巷和钟楼。女孩持续冲刺，小猴子从右侧矮墙斜跃回主屋面，落在她前方半个身位，落地继续跑。位置关系显露后立即切走。',
          '',
          '13.0—16.5秒',
          '硬切低机位侧面中全景。女孩左手短暂撑住腰部以下的低矮石墙，双腿从旁边顺势越过，前脚落地立即蹬出，冲上四级石阶。摄影师侧跟，随她起身抬高并摇向入口，拍清撑越、落脚与上阶。小猴子沿石栏两次短促攀跳，先进入露台。镜尾女孩正跨最后一级台阶。',
          '',
          '16.5—20.0秒',
          '硬切露台内侧中全景，接完女孩上阶的动作。小猴子在前方短暂回头，女孩用两三步自然减速，喘着气笑一下。约18秒，两者转向海面，继续走近。摄影机同步升高后撤，展开红陶屋顶、石墙与金色海面，后撤干净连贯。20秒结束时仍有自然步伐与呼吸。',
          '',
          '【声音】',
          '无背景音乐、对白、旁白或字幕。海风与远处小镇环境声持续存在，近处脚步、呼吸和衣料声突出，远景自然减弱。奔跑脚步紧凑，越障接触与落脚有短促重音，小猴子声音更轻、更密。',
          '',
          '6.0—6.5秒风声和动作尾音短暂拉长；6.5秒后清晰落脚声带回常速。7.5—10.0秒床单经过有短促扑动声。13.0—16.5秒上阶脚步加密，呼吸加重。约18秒钟声进入，延续至片尾。FPV拍摄不添加螺旋桨噪声。',
          '',
          '【全局画面】',
          '暖金夕阳侧逆光，阴影保留细节，肤色自然。衣料、皮肤、毛发、瓦片和石材有真实质感。运动模糊主要在高速掠过的前后景，身体、抓握与落脚关键动作保持可读，建筑结构稳定。',
          '',
          '【关键约束】',
          '7个镜头，切点为2.5、5.0、7.5、10.0、13.0、16.5秒。只在6.0—6.5秒升格，其余常速，无其他渐慢或定格。摄影师与设备不入画。',
          '',
          '女孩持续向前，不原地踏步、夸张弹跳、深蹲蓄力、反复找落点或落地停住；小猴子不拟人直立小跑。两者真实接触、抓握和落地，不漂浮、不无步态滑行、不无故改向。结尾不增加休息或新剧情。',
        ].join('\n'),
      },
    ]

    // The seven checks from the official guide; `auto` names the heuristic that can evaluate them.
    const CHECKLIST = [
      { key: 'observable', auto: null },
      { key: 'timepoints', auto: 'timepoints' },
      { key: 'duration', auto: 'duration' },
      { key: 'quotes', auto: 'quotes' },
      { key: 'shooting', auto: null },
      { key: 'style', auto: null },
      { key: 'references', auto: 'references' },
    ]

    const TIME_RANGE = /^(?:镜头\s*\d+\s*[｜|:：]\s*)?(\d+(?:\.\d+)?)\s*(?:秒|s)?\s*[—–\-~～至到]\s*(\d+(?:\.\d+)?)\s*(?:秒|s)?(?:\s*[｜|:：].*)?$/
    const REF_PATTERN = /@(图片|图|image|img|视频|video|音频|audio)\s*(\d+)/gi
    const REF_KIND = label => /^(图片|图|image|img)/i.test(label) ? 'images' : /^(视频|video)/i.test(label) ? 'videos' : 'audios'
    const REF_LABEL = { images: '图', videos: '视频', audios: '音频' }
    const WARN_COLOR = '#c98a1a'

    /** Timecoded picture segments: a line holding only `0—3秒` (optionally prefixed with 镜头 N｜ or followed by ｜title). */
    function parseTimecodes(text) {
      const found = []
      for (const raw of String(text ?? '').split(/\r?\n/)) {
        const match = raw.trim().match(TIME_RANGE)
        if (match) found.push({ start: Number(match[1]), end: Number(match[2]) })
      }
      return found
    }

    function templateText(kind, lang, settings) {
      const duration = durationOf(settings) ?? 10
      const split = value => Math.abs(value - Math.round(value)) < 1e-9 ? String(Math.round(value)) : value.toFixed(1)
      return TEMPLATES[kind][lang === 'en' ? 'en' : 'zh']
        .replaceAll('{d}', String(duration))
        .replaceAll('{ratio}', settings.aspectRatio)
        .replaceAll('{a}', split(Math.round(duration / 3 * 10) / 10))
        .replaceAll('{b}', split(Math.round(duration * 2 / 3 * 10) / 10))
    }

    /** Heuristic pass over a prompt; returns one entry per checklist item plus the timecodes it found. */
    function lintPrompt(prompt, settings, media = emptyMedia()) {
      const text = String(prompt ?? '')
      const duration = durationOf(settings)
      const segments = parseTimecodes(text)
      const near = (a, b) => Math.abs(a - b) <= 0.3
      const result = { observable: { state: 'manual' }, shooting: { state: 'manual' }, style: { state: 'manual' } }

      const declared = text.match(/(\d+(?:\.\d+)?)\s*秒/)
      if (!declared) result.duration = { state: 'ok' }
      else if (duration !== null && Math.abs(Number(declared[1]) - duration) > 0.05) result.duration = { state: 'warn', notes: [{ detail: 'duration.mismatch', params: { a: declared[1], b: duration } }] }
      else result.duration = { state: 'ok', notes: [{ detail: 'duration.ok', params: { a: declared[1] } }] }

      if (segments.length === 0) {
        result.timepoints = { state: 'manual', notes: [{ detail: 'coverage.none' }] }
      } else {
        const notes = []
        const last = segments[segments.length - 1]
        if (!near(segments[0].start, 0)) notes.push({ detail: 'coverage.start', params: { v: segments[0].start } })
        if (duration !== null && !near(last.end, duration)) notes.push({ detail: 'coverage.end', params: { a: last.end, b: duration } })
        for (let index = 1; index < segments.length; index++) {
          if (!near(segments[index - 1].end, segments[index].start)) notes.push({ detail: 'coverage.gap', params: { a: segments[index - 1].end, b: segments[index].start } })
        }
        result.timepoints = notes.length ? { state: 'warn', notes } : { state: 'ok', notes: [{ detail: 'coverage.ok', params: { end: last.end, n: segments.length } }] }
      }

      const mentionsText = [...text.matchAll(/字幕|文字|标题|招牌|海报|文案|标语|写字|logo/gi)].some(match => {
        const clause = text.slice(text.lastIndexOf(/[。；;\n]/, match.index) + 1, match.index)
        return !/无|没有|不加|不含|不要|不需要|不需/.test(clause)
      })
      result.quotes = mentionsText && !/[「」“”‘’"']/.test(text) ? { state: 'warn', notes: [{ detail: 'quotes.warn' }] } : { state: 'ok' }

      const refs = {}
      for (const match of text.matchAll(REF_PATTERN)) {
        const kind = REF_KIND(match[1])
        refs[kind] = Math.max(refs[kind] ?? 0, Number(match[2]))
      }
      const uploaded = { images: media.images?.length ?? 0, videos: media.videos?.length ?? 0, audios: media.audios?.length ?? 0 }
      const totalUploaded = uploaded.images + uploaded.videos + uploaded.audios
      const totalRefs = Object.values(refs).reduce((sum, value) => sum + value, 0)
      const notes = []
      if (totalUploaded > 0 && totalRefs === 0) notes.push({ detail: 'references.unused', params: { n: totalUploaded } })
      for (const kind of ['images', 'videos', 'audios']) {
        if ((refs[kind] ?? 0) > uploaded[kind]) notes.push({ detail: 'references.extra', params: { label: `@${REF_LABEL[kind]}${refs[kind]}`, n: uploaded[kind] } })
      }
      result.references = notes.length ? { state: 'warn', notes } : { state: 'ok', notes: totalRefs > 0 ? [{ detail: 'references.ok' }] : [] }

      const items = CHECKLIST.map(item => ({ key: item.key, state: result[item.key].state, notes: result[item.key].notes ?? [] }))
      const count = state => items.filter(entry => entry.state === state).length
      return { items, segments, counts: { ok: count('ok'), warn: count('warn'), manual: count('manual') } }
    }

    /** Instruction prefilled into a new DSH session so the official skill writes or revises the prompt. */
    function buildAssistantPrompt({ prompt, settings, media = emptyMedia(), feedback, lang }) {
      const zh = lang !== 'en'
      const duration = durationOf(settings)
      const refs = [
        media.images?.length ? (zh ? `图片 ${media.images.length} 张` : `${media.images.length} image(s)`) : null,
        media.videos?.length ? (zh ? `视频 ${media.videos.length} 段` : `${media.videos.length} video(s)`) : null,
        media.audios?.length ? (zh ? `音频 ${media.audios.length} 段` : `${media.audios.length} audio clip(s)`) : null,
      ].filter(Boolean)
      const lines = [
        zh
          ? `请使用技能 ${SKILL_NAME}（MAGI-2 视频提示词指南），为 Sand AI 的 MAGI-2 模型写一段可直接提交的视频提示词。只输出最终提示词正文，不要解释。`
          : `Use the ${SKILL_NAME} skill (MAGI-2 video prompt guide) to write a submission-ready prompt for Sand AI's MAGI-2 model. Output only the final prompt text, without explanation.`,
        zh
          ? `生成设置（提示词必须与之保持一致；这些参数由控制台设置，不要写进 API 字段）：时长 ${duration ?? '未定'} 秒，画幅 ${settings.aspectRatio}，声音${settings.generateAudio ? '开启' : '关闭'}，提示词增强${settings.enhancePrompt ? '开启' : '关闭'}。参考素材：${refs.length ? `${refs.join('、')}（按上传顺序标为 @图1、@图2…）` : '无'}。`
          : `Generation settings (the prompt must match them; they are configured in the console, not through API fields): duration ${duration ?? 'undecided'}s, aspect ratio ${settings.aspectRatio}, audio ${settings.generateAudio ? 'on' : 'off'}, prompt enhancement ${settings.enhancePrompt ? 'on' : 'off'}. Reference assets: ${refs.length ? `${refs.join(', ')} (labelled @image1, @image2… in upload order)` : 'none'}.`,
      ]
      if (feedback?.trim()) {
        lines.push(zh
          ? `上一版生成结果的问题或我的反馈：${feedback.trim()}\n请先找出最主要的原因并针对性修改，同时保留已经有效的决定。`
          : `Problems with the previous generation or my feedback: ${feedback.trim()}\nFix the most consequential cause first and keep the decisions that already work.`)
      }
      lines.push(prompt.trim()
        ? (zh ? `我的创意 / 当前提示词：\n"""\n${prompt.trim()}\n"""` : `My idea / current prompt:\n"""\n${prompt.trim()}\n"""`)
        : (zh ? '我的创意：请根据上面的设置和反馈撰写，主体、环境、事件和结局可以合理发挥。' : 'My idea: write from the settings and feedback above; invent the subject, setting, event and ending sensibly.'))
      lines.push(zh
        ? `要求：用${zh ? '中文' : '英文'}书写；时间码从 0 秒连续覆盖到 ${duration ?? '设定的'} 秒；画面文字用引号标出原文；每份参考素材都用 @图1 / @视频1 说明用途和需要保持的特征。`
        : `Requirements: write in ${zh ? 'Chinese' : 'English'}; timecodes must run continuously from 0s to ${duration ?? 'the configured'}s; put on-screen text in quotes; state what each reference asset (@image1 / @video1) controls and what must stay fixed.`)
      return lines.join('\n\n')
    }

    /** Compact lint summary under the prompt box; click opens the checklist. */
    function LintRow({ lint, prompt, t, onClick }) {
      if (!prompt.trim()) return h('div', { className: 'sac-lint' }, h('span', { className: 'sac-hint' }, t('guide.lint.empty')))
      const chip = (state, label) => h('button', { key: state, type: 'button', className: `sac-lint-chip ${state}`, onClick, title: t('guide.tab.checklist') }, label)
      return h('div', { className: 'sac-lint' },
        lint.counts.ok ? chip('ok', t('guide.lint.ok', { n: lint.counts.ok })) : null,
        lint.counts.warn ? chip('warn', `⚠ ${t('guide.lint.warn', { n: lint.counts.warn })}`) : null,
        lint.counts.manual ? chip('manual', t('guide.lint.manual', { n: lint.counts.manual })) : null)
    }

    function PromptGuideModal({ t, draft, seed, initialTab, skillStatus, onClose, onInsert, onLoadExample, onAssist, notify }) {
      const [tab, setTab] = useState(initialTab ?? 'templates')
      const [lang, setLang] = useState(navigator.language?.startsWith('zh') ? 'zh' : 'en')
      const [manual, setManual] = useState({})
      const [feedback, setFeedback] = useState(seed?.feedback ?? '')
      const source = useMemo(() => {
        if (seed) return { prompt: seed.prompt ?? '', settings: seed.request ? settingsOf(seed.request) : draft?.settings ?? DEFAULT_SETTINGS, media: emptyMedia() }
        return { prompt: draft?.prompt ?? '', settings: draft?.settings ?? DEFAULT_SETTINGS, media: draft?.media ?? emptyMedia() }
      }, [seed, draft])
      const lint = useMemo(() => lintPrompt(source.prompt, source.settings, source.media), [source])
      const tabs = ['templates', 'examples', 'checklist', 'assistant']
      const insert = (text, mode, message) => { onInsert(text, mode); if (message) notify(message, 'ok'); onClose() }

      const templatesTab = () => h(React.Fragment, null,
        h('div', { key: 'lang', className: 'sac-row', style: { justifyContent: 'space-between', alignItems: 'center' } },
          h('span', { className: 'sac-hint' }, t('guide.lang')),
          h(Segmented, { ariaLabel: t('guide.lang'), value: lang, onChange: setLang, options: [{ value: 'zh', label: '中文' }, { value: 'en', label: 'English' }] })),
        ...['basic', 'advanced'].map(kind => h('div', { key: kind, className: 'sac-guide-card' },
          h('h4', null, t(`guide.template.${kind}`)),
          h('p', { className: 'sac-hint' }, t(`guide.template.${kind}.desc`)),
          h('pre', { className: 'sac-pre sac-preview' }, templateText(kind, lang, source.settings)),
          h('div', { className: 'sac-row' },
            h('button', { type: 'button', className: 'sac-btn sm', onClick: () => insert(templateText(kind, lang, source.settings), 'replace', t('guide.inserted')) }, t('guide.insert.replace')),
            h('button', { type: 'button', className: 'sac-btn sm', onClick: () => insert(templateText(kind, lang, source.settings), 'append', t('guide.inserted')) }, t('guide.insert.append'))))))

      const examplesTab = () => [
        h('p', { key: 'note', className: 'sac-hint' }, t('guide.example.note', { skill: SKILL_NAME })),
        ...EXAMPLES.map(example => h('div', { key: example.id, className: 'sac-guide-card' },
          h('h4', null, example.title, h('span', { className: 'sac-chip', style: { marginLeft: 8 } }, t(`guide.template.${example.mode}`), ` · ${example.duration}s · ${example.aspectRatio}`)),
          h('pre', { className: 'sac-pre sac-preview' }, example.prompt),
          h('div', { className: 'sac-row' },
            h('button', { type: 'button', className: 'sac-btn sm primary', onClick: () => { onLoadExample(example); onClose() } }, t('guide.example.load', { duration: example.duration, ratio: example.aspectRatio })),
            h('button', { type: 'button', className: 'sac-btn sm', onClick: () => insert(example.prompt, 'append', t('guide.inserted')) }, t('guide.insert.append'))))),
      ]

      const checklistTab = () => {
        const summary = source.prompt.trim()
          ? h('p', { className: 'sac-hint' }, t('guide.check.summary', lint.counts))
          : h('p', { className: 'sac-hint' }, t('guide.check.empty'))
        return h('div', { className: 'sac-check' }, summary, lint.items.map(item => {
          const icon = item.state === 'manual'
            ? h('input', { type: 'checkbox', checked: Boolean(manual[item.key]), 'aria-label': t(`guide.checklist.item.${item.key}`), onChange: event => setManual(prev => ({ ...prev, [item.key]: event.target.checked })) })
            : h('span', { className: `sac-check-icon ${item.state}`, title: t(`guide.check.${item.state}`) }, item.state === 'ok' ? '✓' : '!')
          return h('div', { key: item.key, className: `sac-check-item ${item.state}${manual[item.key] ? ' done' : ''}` },
            icon,
            h('div', null,
              h('label', null, t(`guide.checklist.item.${item.key}`)),
              item.notes.length ? h('div', { className: 'sac-check-notes' }, item.notes.map((note, index) => h('span', { key: index }, t(`guide.check.${note.detail}`, note.params ?? {})))) : null))
        }))
      }

      const assistantTab = () => {
        const status = skillStatus == null ? t('guide.assistant.skill.checking')
          : skillStatus.error ? t('guide.assistant.skill.missing')
            : t(skillStatus.updated ? 'guide.assistant.skill.updated' : 'guide.assistant.skill.ok')
        const instruction = buildAssistantPrompt({ prompt: source.prompt, settings: source.settings, media: source.media, feedback, lang })
        const open = () => {
          if (onAssist?.(instruction)) { notify(t('guide.assistant.opened'), 'ok'); onClose() } else notify(t('guide.assistant.unavailable'), 'warn')
        }
        const copy = async () => {
          try { await navigator.clipboard.writeText(instruction); notify(t('guide.assistant.copied'), 'ok') } catch (error) { notify(error.message, 'err') }
        }
        return h(React.Fragment, null,
          h('div', { className: 'sac-skill-status' },
            h('span', { className: `sac-check-icon ${skillStatus?.error ? 'warn' : 'ok'}` }, skillStatus?.error ? '!' : '✓'),
            h('span', null, status),
            skillStatus?.path ? h('code', null, skillStatus.path) : null),
          h('p', { className: 'sac-hint' }, t('guide.assistant.intro', { skill: SKILL_NAME })),
          h('p', { className: 'sac-hint', style: { color: 'var(--dsw-alias-label-primary)' } },
            source.prompt.trim() ? t('guide.assistant.draft', { n: source.prompt.trim().length }) : t('guide.assistant.draft.empty')),
          h('div', { className: 'sac-row' }, h('span', { className: 'sac-hint' }, t('guide.lang')),
            h(Segmented, { ariaLabel: t('guide.lang'), value: lang, onChange: setLang, options: [{ value: 'zh', label: '中文' }, { value: 'en', label: 'English' }] })),
          h('label', { className: 'sac-hint', style: { display: 'flex', flexDirection: 'column', gap: 6 } }, t('guide.assistant.feedback'),
            h('textarea', { className: 'sac-textarea', style: { minHeight: 84 }, value: feedback, placeholder: t('guide.assistant.feedback.placeholder'), maxLength: 2000, onChange: event => setFeedback(event.target.value) })),
          h('pre', { className: 'sac-pre sac-preview', style: { maxHeight: 180 } }, instruction),
          h('div', { className: 'sac-row' },
            h('button', { type: 'button', className: 'sac-btn primary', disabled: !onAssist, onClick: open }, h(Icon, { name: 'chat', size: 16 }), t('guide.assistant.open')),
            h('button', { type: 'button', className: 'sac-btn', onClick: copy }, h(Icon, { name: 'copy', size: 16 }), t('guide.assistant.copy'))),
          h('p', { className: 'sac-hint' }, t('guide.assistant.hint')),
          h('p', { className: 'sac-hint' }, h('a', { href: SKILL_SOURCE, target: '_blank', rel: 'noreferrer' }, SKILL_SOURCE)))
      }

      const tabBody = { templates: templatesTab, examples: examplesTab, checklist: checklistTab, assistant: assistantTab }[tab]
      return h(Modal, { title: t('guide.title'), onClose, width: 800,
        footer: [
          h('a', { key: 'guide', href: GUIDE_URL, target: '_blank', rel: 'noreferrer', className: 'sac-hint', style: { marginRight: 'auto', alignSelf: 'center' } }, t('guide.official')),
          h('button', { key: 'close', type: 'button', className: 'sac-btn', onClick: onClose }, t('common.close')),
        ] },
        h('div', { className: 'sac-tabs', role: 'tablist' }, tabs.map(key => h('button', { key, type: 'button', role: 'tab', className: 'sac-tab', 'aria-selected': tab === key ? 'true' : 'false', onClick: () => setTab(key) },
          t(`guide.tab.${key}`),
          key === 'checklist' && lint.counts.warn ? h('i', { key: 'dot', className: 'sac-lint-dot' }) : null))),
        h('div', { className: 'sac-modal-body', role: 'tabpanel', style: { paddingTop: 14 } }, tabBody()))
    }

    // ------------------------------------------------------------ create pane
    function CreatePane({ t, settings, onSettings, keyConfigured, onSubmit, busy, prefill, onPrefillConsumed, pendingInsert, onInsertConsumed, onOpenGuide, onDraftChange, notify }) {
      const [prompt, setPrompt] = useState('')
      const [media, setMedia] = useState(emptyMedia)
      const [dragging, setDragging] = useState(null)
      const uploadQueue = useRef(Promise.resolve())
      const insertRequest = useRef(null)
      const textareaRef = useRef(null)

      useEffect(() => {
        if (!prefill) return
        setPrompt(prefill.prompt ?? '')
        onSettings(settingsOf(prefill.request))
        setMedia(emptyMedia())
        onPrefillConsumed()
      }, [prefill])

      // Template / example insertion requested from the prompt assistant modal.
      useEffect(() => {
        if (!pendingInsert || insertRequest.current === pendingInsert) return
        insertRequest.current = pendingInsert
        const { text, mode } = pendingInsert
        setPrompt(prev => mode === 'append' && prev.trim() ? `${prev.replace(/\s+$/, '')}\n\n${text}` : text)
        onInsertConsumed()
      }, [pendingInsert])

      useEffect(() => { onDraftChange?.({ prompt, settings, media }) }, [prompt, settings, media])

      const duration = durationOf(settings)
      const cost = duration ? (duration * PRICE_PER_SECOND).toFixed(1) : null
      const uploading = [...media.images, ...media.videos, ...media.audios].some(item => item.status === 'uploading')
      const lint = useMemo(() => lintPrompt(prompt, settings, media), [prompt, settings, media])
      const modes = [
        { key: 'text', label: t('mode.text'), on: true },
        { key: 'image', label: t('mode.image'), on: media.images.length > 0 },
        { key: 'video', label: t('mode.video'), on: media.videos.length > 0 },
        { key: 'audio', label: t('mode.audio'), on: media.audios.length > 0 },
      ]
      const canSubmit = prompt.trim() !== '' && duration !== null && keyConfigured && !uploading && !busy

      const upload = useCallback((kind, file) => {
        const limit = MEDIA_LIMITS[kind]
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
        const item = { id, kind, name: file.name, size: file.size, status: 'uploading', previewUrl: kind === 'image' || kind === 'video' ? URL.createObjectURL(file) : null, error: null }
        setMedia(prev => ({ ...prev, [`${kind}s`]: [...prev[`${kind}s`], item] }))
        uploadQueue.current = uploadQueue.current.then(async () => {
          try {
            const form = new FormData()
            form.append('file', file, file.name)
            const { data } = await api('/assets', { method: 'POST', body: form })
            setMedia(prev => ({ ...prev, [`${kind}s`]: prev[`${kind}s`].map(entry => entry.id === id ? { ...entry, status: 'ok', id: String(data.id) } : entry) }))
          } catch (error) {
            setMedia(prev => ({ ...prev, [`${kind}s`]: prev[`${kind}s`].map(entry => entry.id === id ? { ...entry, status: 'error', error: error.message } : entry) }))
          }
        })
        return uploadQueue.current
      }, [])

      const addFiles = useCallback((kind, fileList) => {
        const limit = MEDIA_LIMITS[kind]
        const current = media[`${kind}s`].length
        const files = Array.from(fileList ?? [])
        if (files.length === 0) return
        if (current + files.length > limit.max) {
          notify(t('media.tooMany', { kind: t(`media.${kind}`), max: limit.max }), 'err')
          return
        }
        files.forEach(file => { void upload(kind, file) })
      }, [media, notify, t, upload])

      const remove = useCallback(item => {
        setMedia(prev => ({ ...prev, [`${item.kind}s`]: prev[`${item.kind}s`].filter(entry => entry.id !== item.id) }))
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl)
      }, [])

      const submit = async () => {
        if (!prompt.trim()) return notify(t('generate.needPrompt'), 'err')
        if (duration === null) return notify(t('settings.invalid'), 'err')
        if (!keyConfigured) return notify(t('generate.needKey'), 'err')
        if (uploading) return notify(t('generate.uploading'), 'err')
        const body = buildGenerationBody(prompt.trim(), media, settings)
        await onSubmit(body)
      }

      const mediaRow = kind => h('div', { className: 'sac-media-row' },
        h('div', { className: 'sac-media-row-label' }, t(`media.${kind}`), h('small', null, `${media[`${kind}s`].length}/${MEDIA_LIMITS[kind].max}`)),
        h('div', { className: 'sac-media-grid', onDragOver: e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDragging(kind) } }, onDragLeave: () => setDragging(null),
          onDrop: e => { e.preventDefault(); setDragging(null); addFiles(kind, e.dataTransfer.files) } },
          media[`${kind}s`].map(item => h(MediaThumb, { key: item.id, item, onRemove: remove, t })),
          h('label', { className: `sac-add${dragging === kind ? ' drag' : ''}` },
            h(Icon, { name: kind === 'image' ? 'image' : kind === 'video' ? 'video' : 'music', size: 20 }),
            h('span', null, t('media.add')),
            h('input', { type: 'file', accept: MEDIA_LIMITS[kind].accept, multiple: true, onChange: e => { addFiles(kind, e.target.files); e.target.value = '' } }))))

      return h('div', { className: 'sac-create' },
        h('div', { className: 'sac-card' },
          h('div', { className: 'sac-row' }, h('h3', { className: 'sac-card-title' }, h('strong', null, t('prompt.label'))),
            h('div', { className: 'sac-row-left' },
              h('div', { className: 'sac-mode-chips', 'aria-label': t('mode.label') }, modes.map(mode => h('span', { key: mode.key, className: `sac-mode-chip${mode.on ? ' on' : ''}` }, h('i', { className: 'sac-dot' }), mode.label))),
              onOpenGuide ? h('button', { type: 'button', className: 'sac-btn', onClick: () => onOpenGuide('templates') }, h(Icon, { name: 'book', size: 15 }), t('guide.open')) : null)),
          h('textarea', { ref: textareaRef, className: 'sac-textarea', value: prompt, placeholder: t('prompt.placeholder'), maxLength: PROMPT_MAX,
            onChange: e => setPrompt(e.target.value) }),
          h('div', { className: 'sac-row' },
            h('label', { className: 'sac-row-left', style: { flexDirection: 'row', alignItems: 'center', gap: 8, cursor: 'pointer' } },
              h(Switch, { checked: settings.enhancePrompt, onChange: v => onSettings({ ...settings, enhancePrompt: v }), label: t('prompt.enhance') }),
              h('span', { className: 'sac-hint' }, t('prompt.enhance'))),
            h('span', { className: 'sac-kbd' }, `${prompt.length} / ${PROMPT_MAX}`)),
          onOpenGuide ? h(LintRow, { lint, prompt, t, onClick: () => onOpenGuide('checklist') }) : null,
          h('h3', { className: 'sac-card-title' }, h('strong', null, t('media.label'))),
          mediaRow('image'), h('p', { className: 'sac-hint', style: { marginTop: -6 } }, t('media.hint.image')),
          mediaRow('video'), h('p', { className: 'sac-hint', style: { marginTop: -6 } }, t('media.hint.video')),
          mediaRow('audio'), h('p', { className: 'sac-hint', style: { marginTop: -6 } }, t('media.hint.audio'))),
        h('div', { className: 'sac-card' },
          h('h3', { className: 'sac-card-title' }, h('strong', null, t('settings.title'))),
          h('div', { className: 'sac-row' }, h('span', { className: 'sac-hint' }, t('settings.model')), h('span', { className: 'sac-chip' }, 'magi-2')),
          h('div', { className: 'sac-row-left' }, h('span', { className: 'sac-hint' }, t('settings.duration')),
            h(Segmented, { ariaLabel: t('settings.duration'), value: settings.duration,
              options: [...DURATIONS.map(value => ({ value, label: `${value}s` })), { value: 'custom', label: t('settings.duration.custom') }],
              onChange: value => onSettings({ ...settings, duration: value }) })),
          settings.duration === 'custom' ? h('input', { className: 'sac-input', type: 'number', min: 1, step: 1, value: settings.customDuration, placeholder: '秒',
            onChange: e => onSettings({ ...settings, customDuration: e.target.value }) }) : null,
          settings.duration === 'custom' && duration === null ? h('p', { className: 'sac-field-error' }, t('settings.invalid')) : null,
          h('div', { className: 'sac-row-left' }, h('span', { className: 'sac-hint' }, t('settings.ratio')),
            h('div', { className: 'sac-segmented' }, RATIOS.map(ratio => h('button', { key: ratio, type: 'button', className: 'sac-seg', 'aria-pressed': settings.aspectRatio === ratio ? 'true' : 'false',
              onClick: () => onSettings({ ...settings, aspectRatio: ratio }), title: ratio }, h(RatioGlyph, { ratio }), ratio)))),
          h('div', { className: 'sac-row' }, h('span', { className: 'sac-hint' }, t('settings.resolution')), h('span', { className: 'sac-chip' }, '1080p')),
          h('div', { className: 'sac-row' }, h('div', { className: 'sac-row-left' }, h('span', { className: 'sac-hint', style: { color: 'var(--dsw-alias-label-primary)' } }, t('settings.audio')), h('span', { className: 'sac-hint' }, t('settings.audio.hint'))),
            h(Switch, { checked: settings.generateAudio, onChange: v => onSettings({ ...settings, generateAudio: v }), label: t('settings.audio') })),
          h('div', { className: 'sac-row' }, h('span', { className: 'sac-hint' }, t('settings.seed')),
            h('div', { className: 'sac-segmented' },
              h('button', { type: 'button', className: 'sac-seg', 'aria-pressed': settings.seedMode === 'random' ? 'true' : 'false', onClick: () => onSettings({ ...settings, seedMode: 'random' }) }, t('settings.seed.random')),
              h('button', { type: 'button', className: 'sac-seg', 'aria-pressed': settings.seedMode === 'fixed' ? 'true' : 'false', onClick: () => onSettings({ ...settings, seedMode: 'fixed' }) }, t('settings.seed.fixed')))),
          settings.seedMode === 'fixed' ? h('input', { className: 'sac-input', type: 'number', min: 0, max: 4294967295, step: 1, value: settings.seed, placeholder: '0 – 4294967295',
            onChange: e => onSettings({ ...settings, seed: e.target.value }) }) : null,
          h('div', { className: 'sac-row' }, h('span', { className: 'sac-hint' }, t('settings.watermark')),
            h(Switch, { checked: settings.watermark, onChange: v => onSettings({ ...settings, watermark: v }), label: t('settings.watermark') })),
          h('div', { className: 'sac-cost' }, h('span', { className: 'sac-hint' }, t('settings.cost')),
            h('span', { style: { textAlign: 'right' } }, h('strong', null, cost !== null ? t('settings.cost.value', { cost }) : '—'),
              h('div', { className: 'sac-hint' }, cost !== null ? t('settings.cost.hint', { duration, price: PRICE_PER_SECOND }) : t('settings.invalid')))),
          h('button', { type: 'button', className: 'sac-btn primary big', disabled: !canSubmit, onClick: submit },
            h(Icon, { name: 'spark', size: 18 }), busy ? t('generate.busy') : t('generate'))))
    }

    // ------------------------------------------------------------- tasks pane
    function TaskCard({ task, t, onRerun, onDelete, onRefresh, onDetail, notify, now = Date.now() }) {
      const { status, output } = task
      const expired = linkExpired(output)
      const badgeClass = status === 'succeeded' ? 'ok' : status === 'failed' || status === 'canceled' ? 'err' : 'busy'
      const copyLink = async () => {
        try { await navigator.clipboard.writeText(output?.videoUrl ?? ''); notify(t('task.copied'), 'ok') } catch { notify(t('task.noVideo'), 'err') }
      }
      const download = () => { if (output?.videoUrl && !expired) window.open(output.videoUrl, '_blank', 'noopener') }
      const errorText = task.error?.message ?? task.error?.code
      return h('div', { className: 'sac-task' },
        h('div', { className: `sac-task-frame${status === 'failed' || status === 'canceled' ? ' failed' : ''}` },
          status === 'succeeded' && output?.videoUrl && !expired
            ? [h('video', { key: 'v', src: output.videoUrl, controls: true, preload: 'metadata', playsInline: true }),
               h('span', { key: 'b', className: `sac-badge ${badgeClass}` }, h('i', { className: 'sac-dot' }), t(`status.${status}`))]
            : h('div', { className: `sac-task-state${ACTIVE.has(status) ? ' shimmer' : ''}` },
                h(StatusIcon, { status }),
                h('span', { className: 'sac-state-text' }, h('i', { className: `sac-dot ${badgeClass === 'ok' ? 'ok' : badgeClass === 'err' ? 'err' : 'busy'}` }), t(`status.${status}` ?? status)),
                ACTIVE.has(status) && task.createdAt ? h('span', { className: 'sac-state-sub' }, t('task.elapsed', { time: formatElapsed(task.createdAt, now) })) : null,
                status === 'succeeded' && (!output?.videoUrl || expired) ? h('button', { type: 'button', onClick: onRefresh }, t('task.expired')) : null,
                status === 'failed' && errorText ? h('span', { className: 'sac-state-sub', title: errorText }, errorText) : null,
                status === 'succeeded' && !output?.videoUrl && !expired ? h('span', { className: 'sac-state-sub' }, t('task.noVideo')) : null)),
        h('div', { className: 'sac-task-info' },
          h('p', { className: 'sac-task-prompt', title: promptOf(task.request) }, promptOf(task.request) || task.customId || task.id),
          h('div', { className: 'sac-task-meta' },
            task.request?.duration ? h('span', null, `${task.request.duration}s`) : null,
            task.request?.aspectRatio ? h('span', null, task.request.aspectRatio) : null,
            task.request?.generateAudio === false ? h('span', null, '无声') : null,
            task.batchId ? h('span', { title: t('task.fromBatch', { id: task.batchId }) }, t('task.fromBatch', { id: task.batchId.length > 10 ? `${task.batchId.slice(0, 6)}…` : task.batchId })) : null,
            task.createdAt ? h('span', null, formatTime(task.createdAt)) : null),
          h('div', { className: 'sac-task-actions' },
            task.request ? h('button', { type: 'button', className: 'sac-btn', onClick: onRerun }, t('task.rerun')) : null,
            status === 'succeeded' && output?.videoUrl && !expired ? [
              h('button', { key: 'c', type: 'button', className: 'sac-btn', onClick: copyLink }, t('task.copy')),
              h('button', { key: 'd', type: 'button', className: 'sac-btn', onClick: download }, t('task.download'))] : null,
            ACTIVE.has(status) || expired ? h('button', { type: 'button', className: 'sac-btn', onClick: onRefresh }, t('task.refresh')) : null,
            h('button', { type: 'button', className: 'sac-btn', onClick: onDetail }, t('task.detail')),
            h('button', { type: 'button', className: 'sac-btn', onClick: onDelete }, t('task.delete')))))
    }

    function TaskDetailModal({ task, onClose, onAssist, t }) {
      const line = (label, value) => h('div', { className: 'sac-detail-row' }, h('span', null, label), typeof value === 'string' ? h('code', null, value) : value)
      const prompt = promptOf(task.request)
      return h(Modal, { title: t('task.detailTitle'), onClose, width: 600,
        footer: [
          onAssist && prompt ? h('button', { key: 'assist', type: 'button', className: 'sac-btn', style: { marginRight: 'auto' }, onClick: () => onAssist({ prompt, request: task.request,
            feedback: task.error ? `${task.error.code ?? ''} ${task.error.message ?? ''}`.trim() : '' }), title: t('guide.assistant.hint') },
            h(Icon, { name: 'chat', size: 16 }), t('task.assist')) : null,
          h('button', { key: 'close', type: 'button', className: 'sac-btn', onClick: onClose }, t('common.close')),
        ] },
        line('ID', task.id),
        line(t('result.status'), t(`status.${task.status}`) ?? task.status),
        task.createdAt ? line('createdAt', task.createdAt) : null,
        task.customId ? line('custom_id', task.customId) : null,
        task.output?.videoUrl ? line('videoUrl', task.output.videoUrl) : null,
        task.output?.urlExpiresAt ? line('urlExpiresAt', task.output.urlExpiresAt) : null,
        task.error ? h('div', { className: 'sac-detail-row' }, h('span', null, t('task.error')), h('code', { style: { color: 'var(--dsw-alias-state-error-primary)' } }, `${task.error.code ?? ''} ${task.error.message ?? ''}`.trim())) : null,
        task.request ? [h('h4', { key: 'h', className: 'sac-card-title', style: { marginTop: 4 } }, t('task.request')), h('pre', { key: 'p', className: 'sac-pre' }, JSON.stringify(task.request, null, 2))] : null)
    }

    // ------------------------------------------------------------ batches pane
    function BatchCard({ batch, t, onRefresh, onResults, onDelete, busy }) {
      const progress = batch.progress ?? { total: batch.lineCount ?? 0, completed: 0, succeeded: 0, failed: 0, running: 0, pending: 0 }
      const ratio = progress.total > 0 ? Math.min(1, (progress.ratio ?? progress.completed / progress.total)) : 0
      const statusLabel = batch.status !== 'finished' ? t('batches.running')
        : batch.finishReason === 'expired' ? t('batches.finish.expired') : t('batches.finish.completed')
      const statusClass = batch.status !== 'finished' ? 'busy' : batch.finishReason === 'expired' ? 'warn' : batch.progress?.failed > 0 ? 'warn' : 'ok'
      const hours = batch.completionWindow ? String(batch.completionWindow).replace(/[^0-9]/g, '') : null
      return h('div', { className: 'sac-batch' },
        h('div', { className: 'sac-batch-head' },
          h('div', { className: 'sac-row-left' },
            h('span', { className: 'sac-batch-id' }, `#${batch.id}`),
            h('span', { className: 'sac-batch-meta' },
              h('span', null, t('batches.lines', { n: progress.total })),
              hours ? h('span', null, t('batches.window', { hours })) : null,
              batch.createdAt ? h('span', null, formatTime(batch.createdAt)) : null,
              batch.finishedAt ? h('span', null, `→ ${formatTime(batch.finishedAt)}`) : null)),
          h('span', { className: `sac-badge ${statusClass}`, style: { position: 'static' } }, h('i', { className: 'sac-dot' }), statusLabel)),
        h('div', { className: 'sac-progress', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(ratio * 100) },
          h('i', { className: batch.progress?.failed > 0 && progress.completed === progress.total ? 'ok' : '', style: { width: `${ratio * 100}%` } })),
        h('div', { className: 'sac-batch-meta' },
          h('span', null, t('batches.progress', { completed: progress.completed, total: progress.total })),
          h('span', null, t('batches.counts', progress))),
        batch.pause?.reason ? h('div', { className: 'sac-notice err' }, t('batches.pause')) : null,
        h('div', { className: 'sac-batch-actions' },
          h('button', { type: 'button', className: 'sac-btn sm', onClick: onRefresh, disabled: busy }, h(Icon, { name: 'refresh', size: 14 }), t('batches.refresh')),
          h('button', { type: 'button', className: 'sac-btn sm', onClick: onResults }, h(Icon, { name: 'layers', size: 14 }), t('batches.result')),
          progress.completed > 0 ? h('button', { type: 'button', className: 'sac-btn sm', onClick: () => onResults(true) }, h(Icon, { name: 'download', size: 14 }), t('batches.download')) : null,
          h('button', { type: 'button', className: 'sac-btn sm danger', onClick: onDelete }, t('batches.delete'))))
    }

    function NewBatchModal({ t, settings, onClose, onCreated, keyConfigured, notify }) {
      const [mode, setMode] = useState('prompts')
      const [text, setText] = useState('')
      const [file, setFile] = useState(null)
      const [window_, setWindow] = useState('72')
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState(null)
      const lines = useMemo(() => text.split(/\r?\n/).map(line => line.trim()).filter(Boolean), [text])
      const canSubmit = keyConfigured && !busy && (mode === 'prompts' ? lines.length > 0 : file !== null)

      const buildFile = () => {
        if (mode === 'prompts') {
          const rows = lines.map((prompt, index) => ({ custom_id: `p-${String(index + 1).padStart(3, '0')}`, body: buildGenerationBody(prompt, emptyMedia(), settings) }))
          return { blob: new Blob([rows.map(row => JSON.stringify(row)).join('\n')], { type: 'application/x-ndjson' }), name: `sand-batch-${Date.now()}.jsonl`, rows }
        }
        return { blob: file, name: file.name, rows: null }
      }

      const submit = async () => {
        if (!keyConfigured) return notify(t('batch.needKey'), 'err')
        if (!canSubmit) return notify(t('batch.needLines'), 'err')
        setError(null)
        setBusy(true)
        try {
          const { blob, name } = buildFile()
          const form = new FormData()
          form.append('file', blob, name)
          form.append('completionWindow', `${window_}h`)
          const response = await fetch(`${API}/batches`, { method: 'POST', body: form, credentials: 'same-origin', headers: { 'idempotency-key': `console-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` } })
          const data = await response.json().catch(() => null)
          if (!response.ok) {
            if (response.status === 403) throw new Error(t('batch.permission'))
            throw new Error(data?.message ?? `HTTP ${response.status}`)
          }
          notify(t('batch.success'), 'ok')
          onCreated(data, { lineCount: data.totalCount ?? rows?.length ?? lines.length, request: { completionWindow: `${window_}h`, settings: { ...settings } } })
          onClose()
        } catch (error) {
          setError(error.message)
        } finally { setBusy(false) }
      }

      const pickFile = async candidate => {
        if (!candidate) return
        if (!/\.jsonl$/i.test(candidate.name)) { notify(t('batch.file.invalid', { message: candidate.name }), 'err'); return }
        try {
          const text = await candidate.text()
          const bad = text.split(/\r?\n/).filter(Boolean).findIndex(line => { try { const row = JSON.parse(line); return typeof row.custom_id !== 'string' || !row.body } catch { return true } })
          if (bad !== -1) throw new Error(`line ${bad + 1}`)
        } catch (error) { notify(t('batch.file.invalid', { message: error.message }), 'err'); return }
        setFile(candidate)
      }

      return h(Modal, { title: t('batch.modal.title'), onClose, width: 620,
        footer: [h('button', { key: 'c', type: 'button', className: 'sac-btn', onClick: onClose }, t('common.cancel')),
          h('button', { key: 's', type: 'button', className: 'sac-btn primary', onClick: submit, disabled: !canSubmit }, busy ? t('batch.submitting') : t('batch.submit'))] },
        h(Segmented, { ariaLabel: t('batch.modal.title'), value: mode, onChange: setMode,
          options: [{ value: 'prompts', label: t('batch.mode.prompts') }, { value: 'file', label: t('batch.mode.file') }] }),
        mode === 'prompts'
          ? [h('textarea', { key: 't', className: 'sac-textarea', style: { minHeight: 180 }, value: text, placeholder: t('batch.prompts.placeholder'), onChange: e => setText(e.target.value) }),
              h('div', { key: 'c', className: 'sac-row' }, h('span', { className: 'sac-hint' }, t('batch.prompts.count', { n: lines.length })),
               h('span', { className: 'sac-hint' }, `${durationOf(settings) ?? '—'}s · ${settings.aspectRatio} · ≈ ${((durationOf(settings) ?? 0) * PRICE_PER_SECOND * lines.length).toFixed(1)} CNY`))]
          : h('label', { className: 'sac-dropzone' },
              h(Icon, { name: 'layers', size: 28 }),
              h('span', null, file ? file.name : t('batch.mode.file')),
              h('span', { className: 'sac-hint' }, t('batch.file.hint')),
              h('input', { type: 'file', accept: '.jsonl,application/x-ndjson', onChange: e => { void pickFile(e.target.files?.[0]); e.target.value = '' } })),
        h('div', { className: 'sac-row' }, h('span', { className: 'sac-hint' }, t('batch.window')),
          h('select', { className: 'sac-input', style: { width: 120 }, value: window_, onChange: e => setWindow(e.target.value) },
            ['24', '48', '72', '168'].map(value => h('option', { key: value, value }, `${value}h`)))),
        h('p', { className: 'sac-hint' }, t('batch.note')),
        error ? h('div', { className: 'sac-notice err' }, t('batch.failed', { message: error })) : null)
    }

    function BatchResultsModal({ batch, t, onClose, onSyncRows, notify }) {
      const [rows, setRows] = useState(null)
      const [error, setError] = useState(null)
      const [loading, setLoading] = useState(false)
      const load = useCallback(async () => {
        setLoading(true)
        setError(null)
        try {
          const response = await fetch(`${API}/batches/${encodeURIComponent(batch.id)}/result`, { credentials: 'same-origin' })
          if (!response.ok) { const data = await response.json().catch(() => null); throw new Error(data?.message ?? `HTTP ${response.status}`) }
          const text = await response.text()
          const parsed = text.split(/\r?\n/).filter(Boolean).map(line => { try { return JSON.parse(line) } catch { return null } }).filter(Boolean)
          setRows(parsed)
          onSyncRows(parsed)
        } catch (error_) { setError(error_.message) }
        finally { setLoading(false) }
      }, [batch.id])
      useEffect(() => { void load() }, [load])
      const download = async () => {
        const blob = new Blob([(rows ?? []).map(row => JSON.stringify(row)).join('\n')], { type: 'application/x-ndjson' })
        const url = URL.createObjectURL(blob)
        const anchor = document.createElement('a')
        anchor.href = url; anchor.download = `sand-batch-${batch.id}.jsonl`; anchor.click()
        URL.revokeObjectURL(url)
      }
      return h(Modal, { title: `${t('result.title')} #${batch.id}`, onClose, width: 760,
        footer: [h('button', { key: 'd', type: 'button', className: 'sac-btn', onClick: download, disabled: !rows?.length }, t('batches.download')),
          h('button', { key: 'c', type: 'button', className: 'sac-btn', onClick: onClose }, t('common.close'))] },
        error ? h('div', { className: 'sac-notice err' }, t('result.failed', { message: error })) : null,
        loading && rows === null ? h('div', { className: 'sac-empty' }, t('result.loading')) : null,
        rows && rows.length === 0 ? h('div', { className: 'sac-empty' }, t('result.empty')) : null,
        rows?.length ? h('table', { className: 'sac-table' },
          h('thead', null, h('tr', null, [t('result.customId'), t('result.status'), t('result.video'), t('result.task')].map(label => h('th', { key: label }, label)))),
          h('tbody', null, rows.map(row => h('tr', { key: row.custom_id },
            h('td', { className: 'mono' }, row.custom_id),
            h('td', null, t(`status.${row.status}`) ?? row.status),
            h('td', null, row.output?.videoUrl && !linkExpired(row.output)
              ? h('video', { src: row.output.videoUrl, controls: true, preload: 'metadata', playsInline: true })
              : row.status === 'succeeded' ? h('span', { className: 'sac-hint' }, row.error?.message ?? t('task.noVideo')) : h('span', { className: 'sac-hint', title: row.error?.message }, row.error?.code ?? '')),
            h('td', { className: 'mono' }, row.task_id ?? '—'))))) : null)
    }

    // ----------------------------------------------------------------- page
    function SandConsolePage(props) {
      const { t: frameworkT, credentials } = props
      // The framework's `t` walks the active language's fallback chain for this
      // namespace; missing keys fall back to the bundled Chinese copy and the
      // `{name}` placeholders are filled here so both dictionaries share one syntax.
      const t = useCallback((key, params) => {
        let text = typeof frameworkT === 'function' ? frameworkT(key) : key
        if (text === undefined || text === null || text === '' || text === key) text = translate('zh', key)
        if (params) {
          for (const [name, value] of Object.entries(params)) text = String(text).split(`{${name}}`).join(String(value))
        }
        return text
      }, [frameworkT])
      const [tab, setTab] = useState('create')
      const [settings, setSettings] = useState(DEFAULT_SETTINGS)
      const [generations, setGenerations] = useState([])
      const [batches, setBatches] = useState([])
      const [status, setStatus] = useState(null)
      const [prefill, setPrefill] = useState(null)
      const [detail, setDetail] = useState(null)
      const [resultsBatch, setResultsBatch] = useState(null)
      const [keyOpen, setKeyOpen] = useState(false)
      const [batchOpen, setBatchOpen] = useState(false)
      const [filter, setFilter] = useState('all')
      const [notice, setNotice] = useState(null)
      const [loading, setLoading] = useState(true)
      const [submitting, setSubmitting] = useState(false)
      const [now, setNow] = useState(Date.now())
      const noticeTimer = useRef(null)
      const generationsRef = useRef(generations)
      const batchesRef = useRef(batches)
      const keyOkRef = useRef(false)
      const pollBusy = useRef(false)
      const slowUntil = useRef(0)
      generationsRef.current = generations
      batchesRef.current = batches

      const notify = useCallback((text, kind = 'info') => {
        setNotice({ text, kind })
        clearTimeout(noticeTimer.current)
        noticeTimer.current = setTimeout(() => setNotice(null), kind === 'err' ? 6000 : 3200)
      }, [])

      const refreshStatus = useCallback(async () => {
        try {
          const { data } = await api('/status')
          setStatus(data)
          keyOkRef.current = Boolean(data.configured)
        } catch (error) {
          setStatus({ configured: false, error: error.message })
          keyOkRef.current = false
          if (error.code === 'unreachable') notify(t('notice.unreachable'), 'err')
        }
      }, [notify, t])

      const loadHistory = useCallback(async () => {
        try {
          const { data } = await api('/history')
          setGenerations(Array.isArray(data.generations) ? data.generations : [])
          setBatches(Array.isArray(data.batches) ? data.batches : [])
        } catch (error) {
          if (error.code !== 'unreachable') notify(t('tasks.loadFailed', { message: error.message }), 'err')
        } finally { setLoading(false) }
      }, [notify, t])

      useEffect(() => {
        void refreshStatus()
        void loadHistory()
        const clock = window.setInterval(() => setNow(Date.now()), 30_000)
        return () => window.clearInterval(clock)
      }, [refreshStatus, loadHistory])

      const syncGenerations = useCallback(records => {
        api('/history/sync', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ generations: records }) }).catch(() => {})
      }, [])

      const syncBatch = useCallback((id, snapshot) => {
        api(`/batches/${encodeURIComponent(id)}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(snapshot) }).catch(() => {})
      }, [])

      const queryGeneration = useCallback(async (id, { quiet = true } = {}) => {
        try {
          const { data } = await api(`/generations/${encodeURIComponent(id)}`)
          const record = { id, status: data.status, error: data.error ?? null, output: data.output ?? null, createdAt: data.createdAt }
          setGenerations(prev => prev.map(item => item.id === id ? { ...item, ...record, lastChecked: Date.now() } : item))
          syncGenerations([record])
          return record
        } catch (error) {
          if (error.status === 429) { slowUntil.current = Date.now() + 60_000; return null }
          if (error.status === 404) {
            setGenerations(prev => prev.map(item => item.id === id ? { ...item, status: 'unknown', lastChecked: Date.now() } : item))
            return null
          }
          if (!quiet) notify(t('task.loadFailed', { message: error.message }), 'err')
          return null
        }
      }, [notify, syncGenerations, t])

      const queryBatch = useCallback(async id => {
        try {
          const { data } = await api(`/batches/${encodeURIComponent(id)}`)
          const snapshot = { status: data.status, progress: data.progress, finishReason: data.finishReason, finishedAt: data.finishedAt, expiresAt: data.expiresAt, pause: data.pause, completionWindow: data.completionWindow }
          setBatches(prev => prev.map(item => item.id === id ? { ...item, ...snapshot, lastChecked: Date.now() } : item))
          syncBatch(id, snapshot)
          return snapshot
        } catch (error) {
          if (error.status === 429) slowUntil.current = Date.now() + 60_000
          return null
        }
      }, [syncBatch])

      // Round-robin polling: one generation every 3.5 s, one running batch every eighth tick
      // (~28 s per batch, as the docs recommend 30–60 s), keeping a full board under the
      // organization's 20 requests / minute budget per endpoint.
      useEffect(() => {
        let tick = 0
        const timer = window.setInterval(async () => {
          if (pollBusy.current) return
          if (slowUntil.current > Date.now()) return
          tick += 1
          pollBusy.current = true
          try {
            if (tick % 8 === 0) {
              const running = batchesRef.current.filter(batch => batch.status === 'running').sort((a, b) => (a.lastChecked ?? 0) - (b.lastChecked ?? 0))
              if (running.length > 0) await queryBatch(running[0].id)
            } else {
              const active = generationsRef.current.filter(item => ACTIVE.has(item.status) || item.status === 'unknown').sort((a, b) => (a.lastChecked ?? 0) - (b.lastChecked ?? 0))
              if (active.length > 0) await queryGeneration(active[0].id)
            }
          } finally { pollBusy.current = false }
        }, 3500)
        return () => window.clearInterval(timer)
      }, [queryBatch, queryGeneration])

      // Resume polling right after a reload: active tasks have no lastChecked yet.
      useEffect(() => {
        if (loading) return
        const active = generations.filter(item => ACTIVE.has(item.status)).slice(0, 3)
        active.forEach((item, index) => { window.setTimeout(() => { void queryGeneration(item.id) }, index * 1500) })
        const running = batches.filter(batch => batch.status === 'running').slice(0, 2)
        running.forEach((batch, index) => { window.setTimeout(() => { void queryBatch(batch.id) }, 800 + index * 2500) })
      }, [loading]) // eslint-disable-line react-hooks/exhaustive-deps

      const createGeneration = async body => {
        setSubmitting(true)
        try {
          const { data, response } = await api('/generations', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
          if (response.status >= 300 || !data?.id) {
            const message = data?.message ?? data?.code ?? `HTTP ${response.status}`
            if (response.status === 401 || response.status === 403) { void refreshStatus() }
            notify(t('generate.failed', { message }), 'err')
            return false
          }
          setGenerations(prev => [{ id: String(data.id), status: 'queued', createdAt: new Date().toISOString(), request: body, source: 'console' }, ...prev])
          notify(t('generate.success'), 'ok')
          setTab('tasks')
          setFilter('all')
          window.setTimeout(() => { void queryGeneration(String(data.id)) }, 2500)
          return true
        } catch (error) {
          if (error.code === 'unreachable') notify(t('notice.unreachable'), 'err')
          else notify(t('generate.failed', { message: error.message }), 'err')
          return false
        } finally { setSubmitting(false) }
      }

      const rerun = task => {
        setPrefill({ prompt: promptOf(task.request), request: task.request })
        setTab('create')
      }

      // Prompt assistant: live draft from CreatePane, template/example insertions, and the AI hand-off.
      const [guide, setGuide] = useState(null) // { tab, seed? }
      const [draft, setDraft] = useState(null)
      const [pendingInsert, setPendingInsert] = useState(null)
      const [skillStatus, setSkillStatus] = useState(undefined)
      const { startSession } = props
      useEffect(() => {
        if (!guide) return
        api('/skill').then(result => setSkillStatus(result.data), error => setSkillStatus({ error: error.message }))
      }, [guide])
      const loadExample = example => {
        setPendingInsert({ text: example.prompt, mode: 'replace', nonce: Date.now() })
        setSettings(prev => ({ ...prev, duration: DURATIONS.includes(example.duration) ? example.duration : 'custom', customDuration: String(example.duration), aspectRatio: example.aspectRatio }))
        setTab('create')
        notify(t('guide.example.loaded', { title: example.title, duration: example.duration, ratio: example.aspectRatio }), 'ok')
      }
      const assist = input => {
        setDetail(null)
        setGuide({ tab: 'assistant', seed: input })
      }
      const handToAssistant = useCallback(instruction => {
        if (typeof startSession !== 'function') return false
        try { return Boolean(startSession(instruction)) } catch { return false }
      }, [startSession])

      const deleteGeneration = async id => {
        setGenerations(prev => prev.filter(item => item.id !== id))
        try { await api(`/history?type=generation&id=${encodeURIComponent(id)}`, { method: 'DELETE' }) } catch { /* already hidden locally */ }
        notify(t('task.deleted'), 'ok')
      }

      const clearEnded = async () => {
        if (!window.confirm(t('tasks.clearConfirm'))) return
        const { data } = await api('/history?type=ended', { method: 'DELETE' })
        setGenerations(data.generations ?? [])
        setBatches(data.batches ?? [])
      }

      const deleteBatch = async id => {
        setBatches(prev => prev.filter(item => item.id !== id))
        setGenerations(prev => prev.filter(item => item.batchId !== id))
        try { await api(`/history?type=batch&id=${encodeURIComponent(id)}`, { method: 'DELETE' }) } catch { /* already hidden locally */ }
        notify(t('task.deleted'), 'ok')
      }

      const onBatchCreated = (data, meta = {}) => {
        const record = {
          id: String(data.id), status: data.status ?? 'running', completionWindow: data.completionWindow ?? meta.request?.completionWindow ?? null,
          createdAt: data.createdAt, expiresAt: data.expiresAt ?? null, lineCount: meta.lineCount ?? data.totalCount ?? null, request: meta.request ?? null,
          progress: { total: meta.lineCount ?? data.totalCount ?? 0, completed: 0, succeeded: 0, failed: 0, running: 0, pending: 0 }, rowIds: [],
        }
        setBatches(prev => [record, ...prev])
        syncBatch(record.id, { status: record.status, completionWindow: record.completionWindow, expiresAt: record.expiresAt, lineCount: record.lineCount, request: record.request })
        setTab('batches')
        window.setTimeout(() => { void queryBatch(String(data.id)) }, 3000)
      }

      const syncRows = rows => {
        const known = new Set(generationsRef.current.map(item => item.id))
        const fresh = rows.filter(row => row.task_id && !known.has(String(row.task_id))).map(row => ({
          id: String(row.task_id), status: row.status, error: row.error ?? null, output: row.output ?? null, createdAt: row.completedAt, batchId: resultsBatch?.id ?? null, customId: row.custom_id, request: null,
        }))
        if (fresh.length > 0) setGenerations(prev => [...fresh.filter(item => !prev.some(existing => existing.id === item.id)), ...prev])
        syncGenerations(rows.filter(row => row.task_id).map(row => ({ id: String(row.task_id), status: row.status, error: row.error ?? null, output: row.output ?? null, createdAt: row.completedAt, batchId: resultsBatch?.id ?? null, customId: row.custom_id })))
        if (resultsBatch) syncBatch(resultsBatch.id, { rowIds: JSON.stringify(rows.map(row => String(row.task_id ?? '')).filter(Boolean)) })
      }

      const activeCount = generations.filter(item => ACTIVE.has(item.status)).length
      const visible = generations.filter(item => filter === 'all' || (filter === 'active' ? ACTIVE.has(item.status) : filter === 'done' ? item.status === 'succeeded' : item.status === 'failed' || item.status === 'canceled'))
      const keyConfigured = Boolean(status?.configured)

      return h('div', { className: 'sac-page' },
        h('style', null, CSS),
        h('div', { className: 'sac-heading' },
          h('div', { className: 'sac-heading-left' },
            h('h1', null, t('panel')),
            h('span', { className: 'sac-chip', title: status?.masked ?? '' },
              h('i', { className: `sac-dot ${keyConfigured ? 'ok' : status === null ? 'busy' : 'warn'}` }),
              status === null ? t('status.checking') : keyConfigured ? t('status.connected') : t('status.unset'))),
          h('div', { className: 'sac-heading-right' },
            h('button', { type: 'button', className: 'sac-btn sm', onClick: () => setKeyOpen(true) }, h(Icon, { name: 'key', size: 14 }), t('key.button')),
            h('a', { className: 'sac-link', href: 'https://platform.sandai.cn/app/general/', target: '_blank', rel: 'noopener noreferrer' }, t('usage'), ' ↗'))),
        h('div', { className: 'sac-tabs', role: 'tablist' },
          [['create', 'tab.create', null], ['tasks', 'tab.tasks', generations.length], ['batches', 'tab.batches', batches.length]].map(([id, label, count]) =>
            h('button', { key: id, type: 'button', role: 'tab', className: 'sac-tab', 'aria-selected': tab === id ? 'true' : 'false', onClick: () => setTab(id) },
              t(label), count !== null && count > 0 ? h('span', { className: 'sac-tab-count' }, id === 'tasks' && activeCount > 0 ? activeCount : count) : null))),
        h('div', { className: 'sac-body' },
          h('div', { className: 'sac-content' },
            notice ? h('div', { className: `sac-notice ${notice.kind}`, role: 'status' }, h('span', null, notice.text),
              h('button', { type: 'button', className: 'sac-icon-btn', 'aria-label': t('common.close'), onClick: () => setNotice(null) }, '×')) : null,
            status?.error && status.error !== 'unreachable' ? h('div', { className: 'sac-notice err' }, t('notice.keyMissing')) : null,
            tab === 'create' ? h(CreatePane, { key: 'create', t, settings, onSettings: setSettings, keyConfigured, onSubmit: createGeneration, busy: submitting, prefill, onPrefillConsumed: () => setPrefill(null),
              pendingInsert, onInsertConsumed: () => setPendingInsert(null), onOpenGuide: tabName => setGuide({ tab: tabName }), onDraftChange: setDraft, notify }) : null,
            tab === 'tasks' ? [
              h('div', { key: 'toolbar', className: 'sac-toolbar' },
                h('div', { className: 'sac-filter', role: 'group', 'aria-label': t('tasks.title') },
                  [['all', 'tasks.filter.all'], ['active', 'tasks.filter.active'], ['done', 'tasks.filter.done'], ['failed', 'tasks.filter.failed']].map(([value, label]) =>
                    h('button', { key: value, type: 'button', className: 'sac-seg', 'aria-pressed': filter === value ? 'true' : 'false', onClick: () => setFilter(value) }, t(label)))),
                h('div', { className: 'sac-row', style: { gap: 8 } },
                  activeCount > 0 ? h('span', { className: 'sac-hint' }, t('tasks.activeCount', { n: activeCount })) : null,
                  h('button', { type: 'button', className: 'sac-btn sm', onClick: () => { void loadHistory() }, disabled: loading }, h(Icon, { name: 'refresh', size: 14 }), t('common.refresh')),
                  generations.some(item => TERMINAL.has(item.status)) ? h('button', { type: 'button', className: 'sac-btn sm', onClick: clearEnded }, t('tasks.clearEnded')) : null)),
              loading && generations.length === 0 ? h('div', { className: 'sac-empty' }, t('common.loading')) : null,
              !loading && visible.length === 0 ? h('div', { className: 'sac-empty' }, h(Icon, { name: 'film', size: 40, className: 'sac-empty-icon' }), h('span', null, generations.length === 0 ? t('tasks.empty') : t('result.empty'))) : null,
              h('div', { key: 'grid', className: 'sac-grid' }, visible.map(task => h(TaskCard, {
                key: task.id, task, t, notify, now,
                onRerun: () => rerun(task),
                onDelete: () => { void deleteGeneration(task.id) },
                onRefresh: () => { void queryGeneration(task.id, { quiet: false }) },
                onDetail: () => setDetail(task),
              }))),
            ] : null,
            tab === 'batches' ? [
              h('div', { key: 'toolbar', className: 'sac-toolbar' },
                h('span', { className: 'sac-hint' }, t('batches.title')),
                h('button', { type: 'button', className: 'sac-btn primary sm', onClick: () => setBatchOpen(true) }, h(Icon, { name: 'plus', size: 14 }), t('batches.new'))),
              loading && batches.length === 0 ? h('div', { className: 'sac-empty' }, t('common.loading')) : null,
              !loading && batches.length === 0 ? h('div', { className: 'sac-empty' }, h(Icon, { name: 'layers', size: 40, className: 'sac-empty-icon' }), h('span', null, t('batches.empty'))) : null,
              h('div', { key: 'list', style: { display: 'flex', flexDirection: 'column', gap: 12 } }, batches.map(batch => h(BatchCard, {
                key: batch.id, batch, t, busy: loading,
                onRefresh: () => { void queryBatch(batch.id) },
                onResults: download => { setResultsBatch({ ...batch, download }) },
                onDelete: () => { void deleteBatch(batch.id) },
              }))),
            ] : null)),
        keyOpen ? h(KeyModal, { onClose: () => setKeyOpen(false), credentials, status, onSaved: () => { void refreshStatus() }, notify, t }) : null,
        batchOpen ? h(NewBatchModal, { t, settings, onClose: () => setBatchOpen(false), onCreated: onBatchCreated, keyConfigured, notify }) : null,
        resultsBatch ? h(BatchResultsModal, { batch: resultsBatch, t, onClose: () => setResultsBatch(null), onSyncRows: syncRows, notify }) : null,
        detail ? h(TaskDetailModal, { task: detail, onClose: () => setDetail(null), onAssist: assist, t }) : null,
        guide ? h(PromptGuideModal, { t, draft, seed: guide.seed, initialTab: guide.tab, skillStatus, onClose: () => setGuide(null),
          onInsert: (text, mode) => setPendingInsert({ text, mode, nonce: Date.now() }), onLoadExample: loadExample, onAssist: handToAssistant, notify }) : null)
    }

    // ---------------------------------------------------------------- apply
    return {
      inject: ['slots', 'locale', 'remote', 'remote.credentials'],
      *apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'sand-ai-console: dictionaries')
        const t = ctx.locale.bind(NS)
        const credentials = {
          describe: refs => ctx.remote.credentials.describe(refs),
          set: (ref, value) => ctx.remote.credentials.set(ref, value),
          unset: ref => ctx.remote.credentials.unset(ref),
        }
        yield ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          locale: NS,
          inject: () => ({
            credentials,
            // Prefills a new DSH session with the assembled instruction; returns whether a workspace was available.
            startSession: instruction => {
              const workspace = ctx.get('uiWorkspace')
              if (!workspace?.startSession) return false
              workspace.startSession(undefined, { prompt: instruction, whenDraftExists: 'replace' })
              return true
            },
          }),
        }, SandConsolePage))
        yield ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 15,
          locale: NS,
          label: () => t('panel'),
        }, SandIcon))
      },
    }
  },
})
