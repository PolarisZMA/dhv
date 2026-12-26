# DHV — DeepSeek Harness Voice

## 一、DHV 简略

DHV 是 DeepSeek Harness 的桌面语音前端，它是包含ASR、TTS、语音唤醒、语句结束判断为一体的调控端；TTS 全部使用断句流式合成与播放。

## 二、工作详情

### 2.1 运行流程

呼唤助手名称或按下热键 → 录音 → 判断“语句结束否”（TurnSense + 静音窗口；ASR 回来后规则再判）→ ASR 转文字 → （可选整理（LLM删除重复错误词句等））→ 交给 DSH 会话 → 回答 → TTS 断句流式合成播放。默认不开启说话打断与答完续听，可在配置里开（`bargeInEnabled` / `followUpListen`）。

### 2.2 ASR（听）

默认分工：**词句主识别走云端 ASR**；**唤醒复核默认走云端 ASR**（先过声纹门）；**Probe（断句试探）默认关闭**，不再常驻本地 ASR（0 显存）。TTS 默认云端 TTS，安装相应模型后也可以运行本地 TTS。
具体：
主识别（`asrBackend: cloud`） ：百炼 Qwen-Audio-3.1-ASR-Flash（默认）/ DeepSeek ASR / OpenAI 兼容（可填 baseURL、Key、模型）本地：Qwen3-ASR 0.6B / 1.7B（需自备环境）
唤醒复核（`wakeVerify`）：默认 `cloud`（云端复核）；可选 `local`（本地 0.6B，需自备本地 ASR） |
Probe（`probeAsr`）：默认 `off`（关闭）；可选 `local` / `cloud`（`local` 需自备本地 ASR） |

建议：
- 普通用户：保持默认即可——主识别云、唤醒复核云、Probe 关、本地 ASR 不加载（不占显存，打游戏不会抢显存）。ASR 全部走云端时，中度使用大概一天一块上下。
- 想离线 / 省云调用：装本地 0.6B（README 后文有步骤），设 `asrBackend: local`；也可把 `wakeVerify` / `probeAsr` 设为 `local`（会加载本地 ASR，约 3.9G 显存）。
- 云端可换 DeepSeek ASR 或任意 OpenAI 兼容接口；本地可选 0.6B 或 1.7B。

### 2.3 TTS
| 接口 | 说明 | 克隆 |
|---|---|---|
| DeepSeek TTS（默认，`ttsProvider: deepseek`） | stella / tide，固定音色 | 不支持克隆 |
| 百炼 Qwen-Audio-3.1-TTS-Plus / Cosy（`bailian`） | 预置音色 + 克隆音色 | **支持**（参考音频/克隆 ID） |
| OpenAI 兼容（`openai`） | tts-1 / alloy 等，取决于服务商 | 看服务商 |
| Edge 免费（`ttsBackend: edge`） | 微软晓晓等，0 元，联网 | 不支持克隆 |
| 本地 F5 / IndexTTS（`ttsBackend: local`） | 需自备权重与环境；F5 权重 CC-BY-NC-4.0 非商用 | F5 支持参考音频克隆 |

流式：所有 TTS 接口都使用断句流式（应用层按句切段、逐段合成、边合成边播，不依赖厂商原生流式）。切段按汉字数：整条 ≤40 汉字整段一次；超过 40 汉字时，首段凑到 ≥40 汉字（首句本身超过 40 就按逗号切），之后每段把整句往后加，直到 ≥20 汉字就停（所以后续段可能是 20、25 字……；最后不足 20 的并入上一段）。先播首段同时预取下一段；打断/暂停取消未提交段。

### 2.4 语音唤醒判断

默认（`wakeEnabled: true`、`wakeKwsEnabled: false`）：**不启用固定唤醒词**，用**个人模板 + 声纹门**——给助手起名字，读 3 遍名字 + 2 句日常话：一边生成 MFCC+DTW 唤醒模板，一边录入机主声纹（CAM++，192 维，本地 CPU、0 显存）。之后喊名字：模板候选 / KWS 命中先过**声纹门**（不是机主的声音直接拒），过了再交给**唤醒复核**（ASR 看句首是不是真叫了名字）；模板强匹配（≤0.30）且声纹通过时直接唤醒。默认 `wakeRequireLead: true`（名字需在句首）；`wakePauseOnFullscreen: true`（全屏时暂停唤醒）。

可选：`wakeKwsEnabled: true` 启用随包的 KWS 关键词模型（sherpa-onnx），词表在 `local-lab/wake/kws-zh-en/keywords-zh.txt`，可自行增删；KWS 命中后同样要过声纹门 + 唤醒复核。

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

### 2.6 唤醒复核（建议 + 下载包默认）
KWS 命中或个人模板命中只是“候选”；先过**声纹门**（CAM++：是不是机主本人的声音），再用 ASR 看转写里是不是真叫了名字（名字在句首；`wakeRequireLead`）。声纹挡别人/视频里的声音，ASR 复核挡“像但没叫名字”；两层都过才唤醒。
**下载包默认**：包内**不带本地 ASR 模型/运行环境**；默认配置下：主识别=云端；唤醒=个人模板 + 声纹门（KWS 默认关）；唤醒复核=云端 ASR（`wakeVerify: cloud`）；Probe=关（`probeAsr: off`）；TTS=云端 DeepSeek；TurnSense=本地 CPU；脑=DSH 主会话；**本地 ASR 不加载，0 显存**。
**建议**：普通用户直接用默认即可。想本地复核/Probe，再按「本地 ASR」装 0.6B 并设 `wakeVerify: local` / `probeAsr: local`（会占约 3.9G 显存，打游戏前建议退出 DHV 或把本地服务停掉）。

## 三、致谢

感谢这些开源项目与模型：

- **TurnSense / Smart-Turn**（Baiji-Team/TurnSense）：语义断句小模型；代码 Apache-2.0，模型权重 BSD-2-Clause。
- **k2-fsa / sherpa-onnx**：KWS 唤醒模型、声纹推理运行库；Apache-2.0。
- **CAM++ / 3D-Speaker**（Alibaba 3D-Speaker；`3dspeaker_speech_campplus_sv_zh_en_16k-common_advanced.onnx`）：声纹门模型；Apache-2.0。
- **Qwen3-ASR**（Alibaba Qwen）：本地 ASR 可选模型；许可见上游仓库。
- **F5-TTS**：本地 TTS 可选；代码/权重许可见上游（权重 CC-BY-NC-4.0，非商用）。
- **DeepSeek Harness**（DeepSeek）：语音前端对接的运行时。
- **Electron**（MIT）、**ffmpeg**（LGPL/GPL，按构建）、**Python**（PSF）、**NumPy**（BSD）、**ONNX Runtime**（MIT）、**kaldi-native-fbank**（Apache-2.0）。
- 云服务：阿里云百炼、DeepSeek API（按各自条款）。

## 四、许可

- DHV 本体代码：**MIT**（见 `LICENSE`）。
- 随包第三方组件与模型：按各自许可；详见包内对应 LICENSE 与上节。
- 声纹模型（CAM++，Apache-2.0）随包；本地 ASR/TTS 大模型与权重不随主包；F5 权重为非商用许可；Qwen3-ASR 模型遵循上游许可。
- 云 ASR/TTS/模型服务：按服务商条款使用。

## 五、安装与使用

### 5.1 下载与首次启动
- Release：https://github.com/PolarisZMA/dhv/releases
- 解压 `DHV-v0.9.5-win-x64.zip`，双击 `启动 DHV.vbs`；需要本机 DSH Desktop 正在运行。
- 首次引导：ASR → TTS → DSH 会话 → 给助手起名字 → 训练唤醒词（同时录入声纹）→ 完成。

### 5.3 配置与包内容
- `config.example.json` 参考默认值；首次启动生成 `config.json`。
- 包内：`app/`、`src/`、`tools/`、`vendor/`、`bin/electron/`、`启动 DHV.vbs`、`local-lab/turn/`（TurnSense + 便携 Python）、`local-lab/wake/kws-zh-en/`（KWS 模型+词表）、`local-lab/asr/sherpa/`（KWS/声纹运行库）、`local-lab/voiceprint/models/`（CAM++ 声纹模型，约 27MB）、`dsh-plugin/dhv-read-aloud/`、`data/audio/`。
- **不带**：`config.json`、API Key、日志、聊天/记忆数据、热词、唤醒模板、声纹参考（`voiceprint.json`）、声音样本、本地 ASR/TTS 大模型与权重。

### 5.5 隐私
- 设置、热词、唤醒模板、声纹参考向量、日志都在本地包目录；不随包分发。
- 云端 ASR/TTS 只发给你配置的服务商；唤醒监听只在本机处理。
- DSH 朗读插件只把你点击的那条回答文字发给本机 DHV。

### 5.6 常见问题 / 已知限制
- 需要本机 DSH Desktop 正在运行；语音绑定到所选 DSH 会话。
- 默认主识别为云端，需要填对应 ASR Key；没有 Key 时引导里会提示。
- 本地 ASR 模型与运行环境不随包；默认不加载（0 显存）；需要本地识别时再安装并设 `asrBackend: local`（Probe/唤醒复核也可选 local）。
- 唤醒要先训练：3 遍名字 + 2 句日常话，同时录入声纹；不训练则模板和声纹为空，只能按热键说话。
- 断句默认 TurnSense + 静音窗口（完整约 2.6 秒、没说完最多约 5 秒），Probe 默认关、不提前显示文字；**Probe 可以不用**：开 `cloud` 多花云端 ASR 费用，开 `local` 占约 3.9G 显存，建议保持 `off`。
- 说话打断（`bargeInEnabled`）和答完续听（`followUpListen`）默认关，需要可在配置打开。
- 断句流式由应用层按句切段实现（不依赖厂商原生流式）；各 TTS 接口都走这一方式，音色与克隆能力见 2.3。
- 本地 TTS（F5）权重为非商用许可，需自备环境。
- 仅 Windows x64；首次使用需按引导配置并训练唤醒词；训练后声纹与唤醒模板保存在本机，重训会更新。

### 5.7 更新记录
- v0.9.5：修复与 DSH 插件共用端口时连接 404；默认关 Probe、本地 ASR 不再常驻（释放 3.9G 显存）；新增声纹门（CAM++，训练时自动录入）；KWS 命中统一走声纹 + ASR 复核；断句改 TurnSense + 静音窗口。

### 5.8 反馈与参与
- Issues：https://github.com/PolarisZMA/dhv/issues
- 欢迎提 PR / Fork；加协作者在仓库 Settings → Collaborators。
