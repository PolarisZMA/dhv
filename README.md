# DHV — DeepSeek Harness Voice

DeepSeek Harness 的 Windows 桌面语音前端（v0.9.3）。

> 使用说明、截图与完整文档待作者补充。

## 下载与启动

- Release：https://github.com/PolarisZMA/dhv/releases
- 解压后双击 `启动 DHV.vbs`；需要本机 DSH Desktop 正在运行。

## 包内文件

- `app/`、`src/`、`tools/`、`vendor/`、`bin/electron/`、`启动 DHV.vbs`
- `local-lab/turn/`：TurnSense / Smart-Turn v3.2 int8 + 便携 Python 运行时
- `local-lab/wake/kws-zh-en/`：KWS 唤醒模型与关键词文件（可选）
- `local-lab/asr/sherpa/`：KWS 运行库
- `dsh-plugin/dhv-read-aloud/`：DSH 朗读插件
- `config.example.json`、`LICENSE`、`README.md`

## 许可

MIT；第三方许可见包内文件。
