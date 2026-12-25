# DHV — DeepSeek Harness Voice

## 一、DHV 简略

DHV 是 DeepSeek Harness 的桌面语音前端，它是包含ASR、TTS、语音唤醒、语句结束判断为一体的调控端；TTS 全部使用断句流式合成与播放。

## 二、工作详情

### 2.1 运行流程

呼唤助手名称或按下热键 → 录音 → 判断“语句结束否”（Probe + 规则 + TurnSense）→ ASR 转文字 → （可选整理（LLM删除重复错误词句等））→ 交给 DSH 会话 → 回答 → TTS 断句流式合成播放。支持说话时打断、答完续听。

### 2.2 ASR（听）

默认分工：**词句主识别走云端 ASR**；**唤醒复核**和 **Probe（断句试探）**设计上本地 Qwen3-ASR 0.6B 优先、失败自动回退云端ASR。TTS默认云端TTS，安装相应模型后也可以运行本地TTS。
具体：
主识别（`asrBackend: cloud`） ：百炼 Qwen-Audio-3.1-ASR-Flash（默认）/ DeepSeek ASR / OpenAI 兼容（可填 baseURL、Key、模型）本地：Qwen3-ASR 0.6B / 1.7B（需自备环境）
唤醒复核（`wakeVerify`）：同上，可单独指定、本地 0.6B 优先 |
Probe（`probeAsr`） | 同上 | 本地 0.6B 优先 |

建议：
- 普通用户：主识别用云端即可。ASR很便宜；但唤醒复核和 Probe 保持默认（这个相对消耗多、建议走本地）（本地没装会自动回云）。
- 想离线 / 省云调用 / 让短句复核更快：装本地 0.6B（README 后文有步骤），再设 `wakeVerify: local`、`probeAsr: local`。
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

默认（`wakeEnabled: true`、`wakeKwsEnabled: false`）：**不启用固定唤醒词**，用**个人模板**——给助手起名字，读 3 遍名字 + 2 句日常话，生成 MFCC+DTW 模板；之后喊名字（整句或句首）触发。模板强匹配直接唤醒，边缘候选交给“唤醒复核”。`wakeRequireLead: true` 可要求名字在句首（防视频误触）；`wakePauseOnFullscreen: true` 可全屏时暂停唤醒。

可选：`wakeKwsEnabled: true` 启用随包的 KWS 关键词模型（sherpa-onnx），词表在 `local-lab/wake/kws-zh-en/keywords-zh.txt`，可自行增删；KWS 命中后同样要过唤醒复核。

### 2.5 语句结束判断（Probe + 规则 + TurnSense）

- **Probe（断句试探）**：停顿后先拿尾部音频快速做一次 ASR（`probeAsr` 本地 0.6B 优先 → 云端），看这句话是不是说完整了；录音超过 8 秒时 Probe 只看尾部，必要时整段重识别。
- **TurnSense / Smart-Turn v3.2 int8**：本地 CPU 小模型（随包带模型 + 便携 Python），判断语义上“说完了没”；与规则融合。
- **规则**（`src/turn-intent.mjs`）：判断三类——
  - `dismiss`：退下、没事、别说了、行了、误触等收工话；
  - `incomplete`：句尾是“然后/因为/就是/还有…”、太短、冒号结尾、名字+“你/我/这…”等；
  - `normal`：正常一句。
  - 结合停顿窗口（约 1.5–2.8 秒，视情况）决定发送；`followUpListen` 答完续听，`bargeInEnabled` 说话时打断。

建议：保持 `turnSenseEnabled: true`；Probe 用默认（本地优先、失败回云端）。

### 2.6 唤醒复核（建议 + 下载包默认）
KWS 命中或个人模板命中只是“候选”；复核再用 ASR 看转写里是不是真叫了名字（名字在句首/整句；`wakeRequireLead` 可加强）。避免视频、电视、日常说话里相似的音误唤醒。
**下载包默认**：包内**不带本地 ASR 模型/运行环境**；默认配置下：主识别=云端；唤醒复核=本地优先但实际会回云端；Probe=本地优先但实际会回云端；TTS=云端 DeepSeek；TurnSense=本地；唤醒=个人模板；脑=DSH 主会话。
**建议**：普通用户按「本地 ASR」装 0.6B 后再用 `wakeVerify: local`。在条件足够的情况下可以试试这个，ASR全部云端大概中度使用的情况下大概一天一块上下。

## 三、致谢

感谢这些开源项目与模型：

- **TurnSense / Smart-Turn**（Baiji-Team/TurnSense）：语义断句小模型；代码 Apache-2.0，模型权重 BSD-2-Clause。
- **k2-fsa / sherpa-onnx**：KWS 唤醒模型与运行库；Apache-2.0。
- **Qwen3-ASR**（Alibaba Qwen）：本地 ASR 可选模型；许可见上游仓库。
- **F5-TTS**：本地 TTS 可选；代码/权重许可见上游（权重 CC-BY-NC-4.0，非商用）。
- **DeepSeek Harness**（DeepSeek）：语音前端对接的运行时。
- **Electron**（MIT）、**ffmpeg**（LGPL/GPL，按构建）、**Python**（PSF）、**NumPy**（BSD）、**ONNX Runtime**（MIT）、**kaldi-native-fbank**（Apache-2.0）。
- 云服务：阿里云百炼、DeepSeek API（按各自条款）。

## 四、许可

- DHV 本体代码：**MIT**（见 `LICENSE`）。
- 随包第三方组件与模型：按各自许可；详见包内对应 LICENSE 与上节。
- 本地 ASR/TTS 大模型与权重不随主包；F5 权重为非商用许可；Qwen3-ASR 模型遵循上游许可。
- 云 ASR/TTS/模型服务：按服务商条款使用。

## 五、安装与使用

### 5.1 下载与首次启动
- Release：https://github.com/PolarisZMA/dhv/releases
- 解压 `DHV-v0.9.3-win-x64.zip`，双击 `启动 DHV.vbs`；需要本机 DSH Desktop 正在运行。
- 首次引导：ASR → TTS → DSH 会话 → 给助手起名字 → 训练唤醒词 → 完成。

### 5.3 配置与包内容
- `config.example.json` 参考默认值；首次启动生成 `config.json`。
- 包内：`app/`、`src/`、`tools/`、`vendor/`、`bin/electron/`、`启动 DHV.vbs`、`local-lab/turn/`（TurnSense + 便携 Python）、`local-lab/wake/kws-zh-en/`（KWS 模型+词表）、`local-lab/asr/sherpa/`（KWS 运行库）、`dsh-plugin/dhv-read-aloud/`、`data/audio/`。
- **不带**：`config.json`、API Key、日志、聊天/记忆数据、热词、唤醒模板、声音样本、本地 ASR/TTS 大模型与权重。

### 5.5 隐私
- 设置、热词、唤醒模板、日志都在本地包目录；不随包分发。
- 云端 ASR/TTS 只发给你配置的服务商；唤醒监听只在本机处理。
- DSH 朗读插件只把你点击的那条回答文字发给本机 DHV。

### 5.6 常见问题 / 已知限制
- 需要本机 DSH Desktop 正在运行；语音绑定到所选 DSH 会话。
- 默认主识别为云端，需要填对应 ASR Key；没有 Key 时引导里会提示。
- 本地 ASR 模型与运行环境不随包；未安装时唤醒复核 / Probe 自动回退云端。
- 断句流式由应用层按句切段实现（不依赖厂商原生流式）；各 TTS 接口都走这一方式，音色与克隆能力见 2.3。
- 本地 TTS（F5）权重为非商用许可，需自备环境。
- 仅 Windows x64；首次使用需按引导配置并训练唤醒词。

### 5.7 反馈与参与
- Issues：https://github.com/PolarisZMA/dhv/issues
- 欢迎提 PR / Fork；加协作者在仓库 Settings → Collaborators。
