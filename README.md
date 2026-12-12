# 纳英特 M4e 代码编写系统 V3.1

面向纳英特 M4e 教育机器人的路径规划与代码生成工具：在网格场地上点选起点、终点与途经点，
自动规划路径并生成可直接粘贴进 M4e 开发环境的 C 语言控制代码。
V3.1 起改为**单页面**：方案、文档与新手引导入口全部合并进 `index.html`，不再跳转第二个页面。

## 目录结构

```
index.html                      唯一入口：编辑器 + 方案与文档弹窗 + 服务条款 + 各类弹窗
纳英特M4e代码编写系统V3.1.html      旧入口，保留为跳转页
assets/css/tokens.css           设计变量：亮色 / 暗色两套配色、圆角、阴影、字体
assets/css/base.css             基础层：重置、排版、图标、按钮、表单控件
assets/css/app.css              组件层：顶栏、栅格、画布、指标、代码、提示
assets/css/components.css       控件层：开关、步骤清单、合并后的方案弹窗、主题覆盖
assets/css/layout.css           布局层：顶栏与内容对齐、主栅格、输出分栏、响应式
assets/css/tour.css             新手引导的遮罩、高亮框与说明卡片
assets/js/core/utils.js         DOM 取值、耗时换算、方向判定
assets/js/core/state.js         全局状态：点位、路径、步骤、动画、生成选项
assets/js/core/toast.js         轻提示（同一句文案只保留一条）
assets/js/core/settings.js      参数本地保存与恢复默认
assets/js/core/theme.js         深浅色切换 + 圆形扩散转场
assets/js/planner.js            曼哈顿拼接、转向计数、耗时估算
assets/js/codegen.js            C 代码生成（生成选项 + 每条指令的行号）
assets/js/grid.js               场地渲染、路径逐段绘制、机器人位置
assets/js/code-view.js          代码逐行着色、行高亮（只滚自身容器）
assets/js/animation.js          播放 / 暂停 / 重置 / 进度
assets/js/export.js             复制、方案 JSON 校验、跨会话方案缓存
assets/js/samples.js            示例路线
assets/js/onboarding.js         新手引导步骤与完成标记
assets/js/terms.js              服务条款滚动确认门
assets/js/app.js                装配、事件绑定、方案与文档弹窗逻辑
tests/verify.js                 回归测试
tests/golden-codegen.json       代码生成基线
desktop/                        Electron 桌面壳（main.js + package.json）
tools/build-desktop.ps1         Electron + NSIS 打包脚本
tools/icon.ico                  应用与安装包图标
assets/img/app-icon.png         顶栏品牌与桌面端共用的应用图标
```

## 使用逻辑

1. **先服务条款**：首次打开弹出条款全文，必须滚动到末尾才能点「同意条款」；点「确定」只关闭、不记录同意。
2. **再新手引导**：同意条款后，如果还没看过引导，接续弹出询问框（开始引导 / 先自己看看）。
3. 之后正常使用；条款和引导都能从右上角「方案与文档」重新打开。

## 功能

- **场地与参数**：行 / 列（输入 2–10，实际路口数 = 输入值 + 1）、速度、灰度阈值 HD0–HD2、左右电机端口、初始朝向。
- **路径规划**：起点、终点、途经点数量不限；曼哈顿算法先纵向再横向拼接，起点与终点相同会直接拦下。规划后路线按行进方向**逐段画出来**（手绘效果），工具栏「绘制动画」可切换为一次性显示。
- **点位重选**：起点 / 终点设置后按钮不再禁用，点一下即可改选；`Esc` 退出选点模式。
- **指标条**：起点、终点、途经点、步数、转向次数、预估耗时；播放进度并入播放条尾行。
- **步骤清单**：等高固定、可独立滚动；标题右侧显示「共 N 条」，播放时切换为「第 n / N 步」，当前行自动居中，点行定位右侧代码。
- **代码视图**：逐行着色、行号定位、一键复制（不提供导出 `.c`）。
- **生成选项**：LCD 文案、蜂鸣提示、终点冲刺、耗时注释四项可独立开关；「绘制动画」开关位于路径规划工具栏。
- **方案与文档弹窗**：保存 / 导入方案 JSON、恢复默认参数、打开使用指南与算法说明、重置引导、立即开始引导、查看服务条款。
- **服务条款**：首次进入先阅读，滚到底才可同意；同意状态记录在本地，可在弹窗中随时复看。
- **播放**：播放 / 暂停合并为一个切换按钮，另有重置、三档速度、显隐机器人、进度条与剩余时间。
- **主题**：跟随系统深浅色，也可手动切换，切换时圆形扩散转场。
- **新手引导**：10 步讲解，卡片跟随目标移动，支持上一步 / 下一步 / 跳过与 ← → Esc；完成后弹出完成提示。
- **示例路线**：一键载入两站巡线示例。

## 打开方式

双击 `index.html`，用 Chrome / Edge 等新版浏览器打开即可，不需要本地服务器。
`assets` 目录必须与 `index.html` 保持同级。

## 本地存储说明

| 键 | 内容 |
| --- | --- |
| `m4e.settings.v1` | 场地尺寸、速度、HD 阈值、电机端口、初始朝向、动画速度 |
| `m4e.theme.v1` | 当前主题（light / dark） |
| `m4e.terms.accepted.v1` | 是否已同意《服务条款》（`1` 表示不再自动弹出） |
| `m4e.onboarded.v1` | 新手引导是否已完成 |
| `m4e.onboarding.resetAt` | 重置引导的时间戳；刷新后才重新询问 |
| `m4e.onboarding.force.v1` | 「立即开始引导」的一次性标记 |
| `m4e.plan.latest` | 最近一次规划的快照，供方案弹窗导出 |
| `m4e.plan.pending` | 导入方案后的排队标记，编辑器打开时自动载入 |

不写入 IndexedDB，也不请求任何后端接口；隐私模式下存储不可用时会自动降级。

## 测试

```bash
node tests/verify.js
```

- 6 组典型路径的代码生成结果与 `tests/golden-codegen.json` 逐字比对。
- DOM 桩中加载全部模块：初始化、条款优先 → 同意 → 引导询问、选点 → 规划、指标、步骤、逐段绘制、播放/暂停、Esc、主题、方案快照与 JSON 往返、引导标记。
- 结构审计：首页 ID / `data-action` / 图标符号 / 脚本与样式引用；确认 `more.html` 已移除。

## 打包桌面安装程序（Electron + NSIS）

```powershell
cd desktop
npm install                     # 首次需联网
powershell -ExecutionPolicy Bypass -File ..\tools\build-desktop.ps1
```

- 产物：`dist\desktop\纳英特M4e代码编写系统V3.1安装程序.exe`，构建成功后脚本会再复制一份到仓库根目录（即当前文件夹），直接双击即可进入安装向导。
- 许可页来源：脚本把 `服务条款.txt` 转成 RTF 写入 `desktop\build\license.rtf`（即 buildResources）。`nsis.license` 是相对 buildResources 解析的——V3.1 早期版本写到 `desktop\license.rtf`，NSIS 找不到许可页导致打包失败，现已修正。
- 缓存与临时目录重定向到仓库内 `.cache\`（`ELECTRON_BUILDER_CACHE`、`TMP`），不写系统目录；`.cache\`、`dist\`、`desktop\app\`、`desktop\node_modules\` 均不入库。
- 打包脚本直接调用 `node node_modules/electron-builder/cli.js`，不经过 npx 包装，少一层子进程。
- 安装程序在安装前会强制结束旧版主程序与卸载器（`tools/installer.nsh` 的 `customInit`），避免旧卸载器被占用导致「不能打开要写入的文件」；若仍失败，删除 `%LOCALAPPDATA%\Programs\nanotech-m4e-code-writer` 后重试。
- 安装包使用自签证书签名，首次运行可能被 SmartScreen 提示，选择「仍要运行」即可。

## 安装被 SmartScreen / Defender 拦截时

- **“Windows 已保护你的电脑 / 无法识别发布者”**：安装包没有受信任 CA 签发的代码签名证书，属于 Windows 对新程序的信誉提示，不代表文件被感染。
  - 点「更多信息 → 仍要运行」可继续安装；
  - 想彻底去掉“未知发布者”，先把 `tools\m4e-codesign.cer` 导入本机信任存储：`powershell -ExecutionPolicy Bypass -File tools\trust-publisher.ps1`（会弹一次安全警告，点「是」），之后发布者显示为证书名称；
  - 要在**所有电脑**上去掉提示，只能购买受信任的代码签名证书（OV/EV）重新签名。
- **“不能打开要写入的文件 …Uninstall …exe”**：旧卸载器进程占用文件。运行 `powershell -ExecutionPolicy Bypass -File tools\install-local.ps1`，它会解除文件锁定、结束旧进程、清理残留目录、尝试添加 Defender 排除项再启动安装。
- **实在装不上**：直接用免安装包，二选一：
  - `纳英特M4e代码编写系统V3.1-便携版.zip`（解压后双击 exe，功能与安装版一致）；
  - `纳英特M4e代码编写系统V3.1-网页版.zip`（解压后双击 index.html，用浏览器打开，零安装）。
- Defender 若确实报毒，可在「Windows 安全中心 → 病毒和威胁防护 → 保护历史记录」确认文件名与路径：本项目安装包只包含 Electron 运行时、app.asar 与许可页；把样本提交到 Microsoft 误报反馈可加速解除。

## 使用要点

- 行 / 列填写的是路口数减一：实际 7×7 场地应填 6×6；改尺寸会清空当前点位。
- 调整运动速度、HD 或初始朝向后需要再点一次「规划路线」；动画速度只影响预览播放。
- 分享方案用「方案与文档」里的「保存方案 JSON」，对方导入后会立即重新规划。
- 想再看引导：方案与文档里点「重置（刷新后生效）」再刷新，或直接点「立即开始引导」。

## 兼容性

需要支持 ES2018+、`String.padStart`、正则后行断言与 `View Transitions` 的新版 Chrome / Edge。
不支持 `View Transitions` 时主题切换退化为瞬时切换，其余功能不受影响。

## 开发约定

结构、提交、测试与交付规范见 [AGENTS.md](AGENTS.md)：约定式提交 `type(scope): message`，改动即提交并推送。

## 维护

AlanLumier &lt;1957784559@qq.com&gt;
