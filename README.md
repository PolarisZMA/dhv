# DHV — DeepSeek Harness Voice

## 一、DHV 简略

DHV 是 DeepSeek Harness 的桌面语音前端，它是包含ASR、TTS、语音唤醒、语句结束判断为一体的调控端；TTS 全部使用断句流式合成与播放。

## 二、工作详情

### 2.1 运行流程

呼唤助手名称或按下热键 → 录音 → 判断“语句结束否”（TurnSense + 静音窗口；ASR 回来后规则再判）→ ASR 转文字 → （可选整理（LLM删除重复错误词句等））→ 交给 DSH 会话 → 回答 → TTS 断句流式合成播放。默认不开启说话打断与答完续听，可在配置里开（`bargeInEnabled` / `followUpListen`）。

热键：
- `Alt+X`：说话 / 在听时退出 / 朗读时停读并开始听 / 收起小窗。
- `Alt+Z`：长按式说话——按一下开始一直听（不自动断句），再按一下发送。
- `Alt+C`：静音说话——按一下开始听，说完自动断句发送；只回文字、不合成语音（不花 TTS 费用），也不会自动续听；在听时再按一下立即发送。下一次用 `Alt+X` / `Alt+Z` 恢复朗读。
- 按键或喊名字唤起时，小窗只显示、不抢焦点（游戏 / 手柄输入不会被打断）；三个热键都有唤醒提示音。

### 2.2 ASR（听）

默认分工：**词句主识别走云端 ASR**；**唤醒全程在本机**（个人模板 / openWakeWord + 声纹门，不调云端 ASR）；**Probe（断句试探）默认关闭**，不再常驻本地 ASR（0 显存）。TTS 默认云端 TTS，安装相应模型后也可以运行本地 TTS。
具体：
主识别（`asrBackend: cloud`） ：百炼 Qwen-Audio-3.1-ASR-Flash（默认）/ DeepSeek ASR / OpenAI 兼容（可填 baseURL、Key、模型）本地：Qwen3-ASR 0.6B / 1.7B（需自备环境）
唤醒复核：**已不再用于唤醒**（唤醒只走本地模板/OWW + 声纹）；`wakeVerify` 仅保留配置兼容 |
Probe（`probeAsr`）：默认 `off`（关闭）；可选 `local` / `cloud`（`local` 需自备本地 ASR） |

建议：
- 普通用户：保持默认即可——主识别云、唤醒本机、Probe 关、本地 ASR 不加载（不占显存）。主识别走云端时，中度使用大概一天一块上下。
- 想离线 / 省云调用：装本地 0.6B（README 后文有步骤），设 `asrBackend: local`；`probeAsr: local` 可选（会加载本地 ASR，约 3.9G 显存）。
- 云端可换 DeepSeek ASR 或任意 OpenAI 兼容接口；本地可选 0.6B 或 1.7B。

### 2.3 TTS
| 接口 | 说明 | 克隆 |
|---|---|---|
| DeepSeek TTS（默认，`ttsProvider: deepseek`） | stella / tide，固定音色 | 不支持克隆 |
| 百炼 Qwen-Audio-3.1-TTS-Plus / Cosy（`bailian`） | 预置音色 + 克隆音色 | **支持**（参考音频/克隆 ID） |
| OpenAI 兼容（`openai`） | tts-1 / alloy 等，取决于服务商 | 看服务商 |
| Edge 免费（`ttsBackend: edge`） | 微软晓晓等，0 元，联网 | 不支持克隆 |
| 本地 F5 / IndexTTS（`ttsBackend: local`） | 需自备权重与环境；F5 权重 CC-BY-NC-4.0 非商用 | F5 支持参考音频克隆 |

断句流式：应用层按句切段、逐段合成、边合成边播，不依赖厂商原生流式。百炼 Cosy 云 TTS 使用**按句懒分段**：
- 整条 ≤30 汉字（英文为主时 ≤60 计费字符）一次整段合成；
- 超过时：首段由整句累计到 ≥30 汉字（英文为主 ≥60 计费字符）；第二段起每次只取**一整句**，单句不足 20 计费字符才并入下一整句；尾部不足 20 的并入上一段，不按逗号拆句；
- 首段只先合成第一段；首段播到约 **80%** 才提交第二段；之后每段播到约 **55%** 才提交下一句；
- 打断 / 暂停时取消定时器并中止在途请求，后面不再提交，最多浪费已提交的一句；
- 计费字符按 TTS 供应商口径：汉字算 2 个字符，字母、数字、标点、空格各算 1 个字符（空格与标点也会计入）。

其余 TTS 接口按句切 1–3 段并行合成，同样边合成边播；打断/暂停取消未提交段。

### 2.4 语音唤醒判断

默认（`wakeEnabled: true`）：**本地两条路，都要过声纹门**（确认是机主本人；CAM++，192 维，本地 CPU、0 显存）。给助手起名字后，读 3 遍名字 + 2 句日常话：同时生成 MFCC+DTW 唤醒模板、录入机主声纹。之后：

1. **个人模板**：切出 0.3–2.8 秒的说话段，与模板比 MFCC+DTW（基频须像男声或测不出）：
   - `dist ≤ 0.30`：过**声纹门** → **直接唤醒**；
   - `dist > 0.30`：不唤醒（不再走云端复核）。
2. **openWakeWord**（`owwEnabled: true` 开启，默认关；英文唤醒词，CPU、0 显存，随包 `Lyra` 示例模型）：命中（默认 ≥0.5）→ 过**声纹门** → **直接唤醒**。没录声纹时 OWW 不参与；它擅长清晰、稍慢的英文词，短促快喊靠个人模板，中文名用个人模板。要认自己的英文名字，见 `tools/oww-train/README.md`。

**普通用户不用训练 OWW**：首次只需读 3 遍名字 + 2 句日常话（约 1 分钟），同时生成个人模板和声纹。只有想用 OWW 认自己的英文名字，才需要按 `tools/oww-train/README.md` 在本机训练一个词头模型（约 18.3GB 数据、约 1 小时）；不训练也能正常用（模板 + 声纹；示例 `Lyra` 模型只认 Lyra）。

唤醒全程本机完成，**不再调用云端 ASR 复核**（KWS 关键词唤醒已停用）。`wakePauseOnFullscreen: true` 全屏（游戏/视频）时暂停唤醒；唤醒后 1.2 秒冷却、OWW 触发后 3 秒内不重复触发。按热键 / 长按式说话会把唤醒监听里最近 **2.8 秒**（按键前说的话）一起接进新录音，开麦那半秒的空档也由这段补上。

### 2.5 语句结束判断（TurnSense + 静音窗口 + 规则）

- **默认不跑 Probe**：本地 ASR 不加载。停顿后由 **TurnSense** 判断语义上“说完了没”，再按静音窗口收尾：判完整约 2.6 秒、判没说完最多等 5 秒、没结论约 3.8 秒；ASR 回来后规则再判一次——`incomplete` 就继续听（前缀拼接），`dismiss` 本地拦掉。因为没有 Probe，默认不提前显示已说的字，也不提前识别“退下/行了”等口令（要等主 ASR 回来）。
- **TurnSense / Smart-Turn v3.2 int8**：本地 CPU 小模型（随包带模型 + 便携 Python，约 130MB 内存、0 显存），听音频直接判断语义完整度。
- **规则**（`src/turn-intent.mjs`）：ASR 回来后判断三类——
  - `dismiss`：退下、没事、别说了、行了、误触等收工话；
  - `incomplete`：句尾是“然后/因为/就是/还有…”、太短、冒号结尾、名字+“你/我/这…”等；
  - `normal`：正常一句。
- **可选 Probe**：把 `probeAsr` 设为 `local` 或 `cloud` 可恢复“停顿 0.7 秒先转写一回”的提前判断/提前显示；默认 `off`。
- `followUpListen`（答完续听）和 `bargeInEnabled`（说话打断）默认关闭，可在配置打开。

建议：保持 `turnSenseEnabled: true`；**Probe 可以直接不用**——开 `cloud` 会多花云端 ASR 的钱，开 `local` 要装本地 ASR 并占约 3.9G 显存；只在你很需要提前显示/提前退下时再开（两种模式都要额外成本）。

### 2.6 声纹门与唤醒方式

- **声纹门**：CAM++ 中英模型（约 27MB，本地 CPU、0 显存），当前说话段与机主参考向量比，最大余弦 ≥0.32 才通过；挡视频、他人、TTS。训练唤醒词时自动录入；没录入时模板强匹配仍可唤醒，OWW 不参与。
- **唤醒只在本机**：个人模板强匹配（≤0.30）+ 声纹 → 直接唤醒；openWakeWord 命中（≥0.5）+ 声纹 → 直接唤醒。**唤醒流程不再调用云端 ASR**（KWS 关键词唤醒与模板边缘候选复核已移除），不占显存、不花云端 ASR 费用。
- **下载包默认**：包内**不带本地 ASR 模型/运行环境**；默认配置下：主识别=云端；唤醒=个人模板 + 声纹门（OWW 默认关）；Probe=关（`probeAsr: off`）；TTS=云端 DeepSeek；TurnSense=本地 CPU；脑=DSH 主会话；**本地 ASR 不加载，0 显存**。
- **建议**：普通用户直接用默认即可；想认英文名 / 更稳的英文“Lyra”，可开 OWW（`owwEnabled: true`）。想本地主识别 / Probe，再按「本地 ASR」装 0.6B 并设 `asrBackend: local` / `probeAsr: local`（会占约 3.9G 显存）。

## 三、致谢

感谢这些开源项目与模型：

- **TurnSense / Smart-Turn**（Baiji-Team/TurnSense）：语义断句小模型；代码 Apache-2.0，模型权重 BSD-2-Clause。
- **k2-fsa / sherpa-onnx**：声纹推理运行库；Apache-2.0。
- **CAM++ / 3D-Speaker**（Alibaba 3D-Speaker；`3dspeaker_speech_campplus_sv_zh_en_16k-common_advanced.onnx`）：声纹门模型；Apache-2.0。
- **openWakeWord**（dscripka/openWakeWord）：可选唤醒引擎与特征模型；Apache-2.0。
- **openwakeword-windows-training**（Nexus-nimdA）：openWakeWord 在 Windows 上的训练说明与脚本（仅训练用，不随包）；MIT。
- **Qwen3-ASR**（Alibaba Qwen）：本地 ASR 可选模型；许可见上游仓库。
- **F5-TTS**：本地 TTS 可选；代码/权重许可见上游（权重 CC-BY-NC-4.0，非商用）。
- **DeepSeek Harness**（DeepSeek）：语音前端对接的运行时。
- **Electron**（MIT）、**ffmpeg**（LGPL/GPL，按构建）、**Python**（PSF）、**NumPy**（BSD）、**ONNX Runtime**（MIT）、**kaldi-native-fbank**（Apache-2.0）。
- 云服务：阿里云百炼、DeepSeek API（按各自条款）。

## 四、许可

- DHV 本体代码：**MIT**（见 `LICENSE`）。
- 随包第三方组件与模型：按各自许可；详见包内对应 LICENSE 与上节。
- 声纹模型（CAM++，Apache-2.0）与 openWakeWord 运行时/特征模型（Apache-2.0，含示例 `lyra.onnx`）随包；本地 ASR/TTS 大模型与权重不随主包；F5 权重为非商用许可；Qwen3-ASR 模型遵循上游许可。
- 云 ASR/TTS/模型服务：按服务商条款使用。

## 五、安装与使用

### 5.1 下载与首次启动
- Release：https://github.com/PolarisZMA/dhv/releases
- 解压 `DHV-v0.9.7-win-x64.zip`，双击 `启动 DHV.vbs`；需要本机 DSH Desktop 正在运行。
- 首次引导：ASR → TTS → DSH 会话 → 给助手起名字 → 训练唤醒词（同时录入声纹）→ 完成。

### 5.3 配置与包内容
- `config.example.json` 参考默认值；首次启动生成 `config.json`。
- 包内：`app/`、`src/`、`tools/`、`vendor/`、`bin/electron/`、`启动 DHV.vbs`、`local-lab/turn/`（TurnSense + 便携 Python）、`local-lab/asr/sherpa/`（声纹运行库）、`local-lab/voiceprint/models/`（CAM++ 声纹模型，约 27MB）、`local-lab/wake/oww/`（openWakeWord 运行时 + 特征模型 + `Lyra` 示例模型，可选）、`tools/oww-train/`（自定义英文唤醒词训练说明与配置模板）、`dsh-plugin/dhv-read-aloud/`、`data/audio/`。
- **不带**：`config.json`、API Key、日志、聊天/记忆数据、热词、唤醒模板、声纹参考（`voiceprint.json`）、声音样本、本地 ASR/TTS 大模型与权重。

### 5.5 隐私
- 设置、热词、唤醒模板、声纹参考向量、日志都在本地包目录；不随包分发。
- 云端 ASR/TTS 只发给你配置的服务商；唤醒监听、OWW、声纹、模板都在本机处理，唤醒过程不上传音频。
- DSH 朗读插件只把你点击的那条回答文字发给本机 DHV。

### 5.6 常见问题 / 已知限制
- 需要本机 DSH Desktop 正在运行；语音绑定到所选 DSH 会话。
- 默认主识别为云端，需要填对应 ASR Key；没有 Key 时引导里会提示。
- 本地 ASR 模型与运行环境不随包；默认不加载（0 显存）；需要本地识别时再安装并设 `asrBackend: local`（Probe/唤醒复核也可选 local）。
- 唤醒要先训练：3 遍名字 + 2 句日常话，同时录入声纹；不训练则模板和声纹为空，只能按热键说话。
- 断句默认 TurnSense + 静音窗口（完整约 2.6 秒、没说完最多约 5 秒），Probe 默认关、不提前显示文字；**Probe 可以不用**：开 `cloud` 多花云端 ASR 费用，开 `local` 占约 3.9G 显存，建议保持 `off`。
- 说话打断（`bargeInEnabled`）和答完续听（`followUpListen`）默认关，需要可在配置打开。
- 唤醒只走本地：个人模板强匹配（≤0.30）+ 声纹直醒；OWW 命中（≥0.5）+ 声纹直醒。唤醒不再调用云端 ASR；模板没到 0.30 不会醒（快喊可能要多喊一遍或开 OWW）。
- **普通用户下载后不用跑 OWW 训练**：首次引导读 3 遍名字 + 2 句日常话（约 1 分钟）就同时得到个人模板和声纹，之后直接喊名字即可；声纹不用单独训练。只有想用 OWW 认自己的英文名，才需要自己在本机训练词头（约 18.3GB 数据、约 1 小时，见 `tools/oww-train/README.md`）；不训也能用。
- openWakeWord 默认关：只支持英文唤醒词（中文名靠个人模板）；随包带 `Lyra` 示例模型与运行时。开启后 OWW 命中+声纹通过直接唤醒；没录声纹时 OWW 不参与。要认自己的名字，按 `tools/oww-train/README.md` 训练（需约 18.3GB 数据、约 1 小时，在本机完成；用户不用训练别人的名字）。
- 断句流式由应用层按句切段实现（不依赖厂商原生流式）；百炼 Cosy 按句懒分段，其余接口按句并行；音色与克隆能力见 2.3。
- 本地 TTS（F5）权重为非商用许可，需自备环境。
- 静音说话（`Alt+C`）只识别并显示文字，不合成语音；需要朗读时用 `Alt+X` / `Alt+Z` 再问一次即可。
- 仅 Windows x64；首次使用需按引导配置并训练唤醒词；训练后声纹与唤醒模板保存在本机，重训会更新。

### 5.7 更新记录
- v0.9.7：百炼 Cosy 云 TTS 改为按句懒分段——首段整句累计到 ≥30 汉字（英文 ≥60 计费字符）、之后每句一段，首段播到约 80%、后续每段播到约 55% 才提交下一段；打断/暂停立即取消定时器与在途请求，最多浪费已提交的一句；支持英文句号/小数/缩写与中英混排；修复打断后仍继续合成（取消 IPC 未送达）的问题。新增 `Alt+C` 静音说话：正常断句发送、只回文字不合成 TTS、不自动续听、带唤醒提示音；再按立即发送。唤起小窗改为不抢焦点，游戏 / 手柄输入不再瞬间中断。修复开启云端回退时启动报 `brainDsh` 初始化错误。设置页优化：DSH 状态后台预热 + 并发去重、仅本地后端探健康端口、切页/改选项只重绘中间面板、保存后不阻塞状态刷新；README 同步。
- v0.9.6：新增可选 openWakeWord 英文唤醒引擎（随包运行时 + `Lyra` 示例模型 + 训练说明；CPU、0 显存；默认关）；唤醒改为纯本地两条路：个人模板强匹配（≤0.30）+ 声纹直醒、OWW 命中（≥0.5）+ 声纹直醒；移除 KWS 关键词唤醒与云端 ASR 唤醒复核（唤醒全程不上传音频）；按热键 / 长按式说话接入最近 2.8 秒 pre-roll（按键前说的话不丢，开麦空档也补上）；同一句唤醒后 3 秒内 OWW 不重复触发；默认值新增 `owwEnabled: false` 等。
- v0.9.5：修复与 DSH 插件共用端口时连接 404；默认关 Probe、本地 ASR 不再常驻（释放 3.9G 显存）；新增声纹门（CAM++，训练时自动录入）；KWS 命中统一走声纹 + ASR 复核；断句改 TurnSense + 静音窗口。

### 5.8 反馈与参与
- Issues：https://github.com/PolarisZMA/dhv/issues
- 欢迎提 PR / Fork；加协作者在仓库 Settings → Collaborators。
