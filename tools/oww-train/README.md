# 训练自己的 openWakeWord 唤醒词

DHV 的 openWakeWord（OWW）引擎是可选的：随包带运行库和 `Lyra` 示例模型（`local-lab/wake/oww/models/lyra.onnx`），默认关闭。想让它认你自己的名字（英文/任意拉丁字母词，例如 `Nova`），按下面训练一个模型，把 `*.onnx` 放进 `local-lab/wake/oww/models/`，再在 `config.json` 里打开即可。

> 中文名字（如“莱拉”）不在 openWakeWord 的英文前端里；中文请用个人唤醒模板 / KWS（`wakeKwsEnabled` + 关键词表）。

## 训练（Windows，CPU 可跑）

用开源项目 [openwakeword-windows-training](https://github.com/Nexus-nimdA/openwakeword-windows-training)（MIT）在 Windows 上原生训练，无需 WSL/Docker/Colab：

1. 准备 Python 3.12、约 20GB 磁盘；克隆该仓库并按其 README 建 `.venv-train`、安装 `requirements.txt`。
2. 按 README 下载 Piper 语音 `en_US-libritts_r-medium.onnx`（+ `.json`）到 `voices/`，以及约 18.3GB 训练数据（`python fetch_data.py`）。
3. 复制本目录的 `wake-word.example.yml` 为 `wake-word.yml`，改：
   - `model_name`：英文小写，如 `nova`
   - `target_phrase`：你的唤醒词，如 `["nova"]`
   - `custom_negative_phrases`：近音/易混负样本（如 `nora`、`no va`、`novah`…）
4. 训练：
   ```
   .venv-train\Scripts\python train_wake_word.py --config wake-word.yml --generate_clips --augment_clips --train_model
   ```
   产物在 `runs\<model_name>.onnx`（约 200KB）。
5. 把产物复制到 DHV 的 `local-lab/wake/oww/models/`，在 `config.json` 设置：
   ```json
   "owwEnabled": true,
   "owwModel": "local-lab/wake/oww/models/nova.onnx",
   "owwKeyword": "nova",
   "owwThreshold": 0.5
   ```
   重启 DHV。日志会出现 `OWW 就绪 …`；命中时会走声纹门 + ASR 复核（与 KWS 相同）。
6. 用你真喊、近音词、视频/他人声音各测一轮再定阈值（默认 0.5；误唤醒多就调高，喊不醒就调低）。

## 运行时说明

- `local-lab/wake/oww/oww_sidecar.py`：只用 `numpy` + `onnxruntime`（复用 `local-lab/turn/runtime` 便携 Python，不占显存）。
- 模型：`melspectrogram.onnx`、`embedding_model.onnx`（openWakeWord v0.5.1，Apache-2.0）+ 你训练的词头 `*.onnx`。
- 直接运行调试：
  ```
  local-lab\turn\runtime\python.exe local-lab\wake\oww\oww_sidecar.py --models local-lab\wake\oww\models --model lyra.onnx --port 7794
  ```
  协议：客户端发 1280 采样（16k 单声道 int16，2560 字节）帧；服务端每帧回一行分数（0~1）。
- 依据 openWakeWord（Apache-2.0）的流式特征/推理流程；训练数据与 Piper 语音只在本机使用，不随包分发。
