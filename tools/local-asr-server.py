"""
DHV 本地 ASR 常驻服务（qwen-asr，transformers 后端）。
只给 DHV 用，绑 127.0.0.1；模型加载一次常驻。

启动：
  local-lab\\asr\\.venv\\Scripts\\python.exe tools\\local-asr-server.py ^
      --port 7789 --model "local-lab\\asr\\models\\qwen3-asr-0.6b-hf" --device cuda:0
接口：
  GET  /health                 -> {ok, ready, device, loadSec, vramMB, model}
  POST /transcribe             body {wav: "绝对路径.wav", context?: "...", maxNewTokens?: 256}
                               -> {ok, text, ms, language}
  POST /transcribe-base64      body {audio: "base64 wav", context?} -> 同上
"""
import argparse
import base64
import json
import os
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import torch
from qwen_asr import Qwen3ASRModel

ap = argparse.ArgumentParser()
ap.add_argument("--port", type=int, default=7789)
ap.add_argument("--model", default=os.environ.get("DHV_ASR_MODEL", ""))
ap.add_argument("--device", default=os.environ.get("DHV_ASR_DEVICE", "cuda:0"))
ap.add_argument("--dtype", default="bfloat16")
ap.add_argument("--max-new", type=int, default=256)
ap.add_argument("--no-warmup", action="store_true")
args = ap.parse_args()

DTYPES = {"bfloat16": torch.bfloat16, "float16": torch.float16, "float32": torch.float32}
state = {"ready": False, "loadSec": 0.0, "error": "", "vramMB": 0}
LOCK = threading.Lock()
model = None
t0 = time.time()

def vram_mb():
    try:
        return round(torch.cuda.memory_allocated() / 1048576) if args.device.startswith("cuda") else 0
    except Exception:
        return 0

def load():
    global model
    if not args.model or not os.path.isdir(args.model):
        state["error"] = "model dir not found: " + str(args.model)
        return
    try:
        model = Qwen3ASRModel.from_pretrained(
            args.model,
            dtype=DTYPES.get(args.dtype, torch.bfloat16),
            device_map=args.device,
            max_inference_batch_size=1,
            max_new_tokens=args.max_new,
        )
        state["loadSec"] = round(time.time() - t0, 2)
        state["vramMB"] = vram_mb()
        if not args.no_warmup:
            try:
                wav = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "test", "fixtures", "sample-hello.wav")
                if os.path.isfile(wav):
                    model.transcribe(audio=wav, context="DHV", language=None)
                    state["vramMB"] = vram_mb()
            except Exception as e:
                print("warmup err:", e, flush=True)
        state["ready"] = True
        print(f"ASR ready load={state['loadSec']}s vram={state['vramMB']}MB device={args.device}", flush=True)
    except Exception as e:
        state["error"] = f"{type(e).__name__}: {e}"
        print("ASR load failed:", state["error"], flush=True)

def transcribe(wav_path, context="", max_new=None):
    if not state["ready"] or model is None:
        raise RuntimeError("ASR not ready: " + (state["error"] or "loading"))
    t = time.time()
    with LOCK:
        res = model.transcribe(audio=wav_path, context=context or "", language=None)
    r = res[0]
    return {
        "ok": True,
        "text": getattr(r, "text", "") or "",
        "language": getattr(r, "language", "") or "",
        "ms": int(round((time.time() - t) * 1000)),
    }

class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *a):
        pass

    def _send(self, code, obj):
        data = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path.split("?")[0] == "/health":
            self._send(200, {"ok": True, **state, "device": args.device, "model": args.model})
        else:
            self._send(404, {"ok": False, "error": "not found"})

    def do_POST(self):
        path = self.path.split("?")[0]
        try:
            n = int(self.headers.get("Content-Length") or 0)
            body = json.loads(self.rfile.read(n).decode("utf-8") or "{}")
        except Exception as e:
            self._send(400, {"ok": False, "error": "bad json: " + str(e)})
            return
        try:
            if path == "/transcribe":
                wav = body.get("wav", "")
                if not wav or not os.path.isfile(wav):
                    self._send(400, {"ok": False, "error": "wav not found: " + str(wav)})
                    return
                self._send(200, transcribe(wav, body.get("context", ""), body.get("maxNewTokens")))
            elif path == "/transcribe-base64":
                raw = base64.b64decode(body.get("audio", ""))
                fd, tmp = tempfile.mkstemp(suffix=".wav", prefix="dspa-asr-")
                try:
                    with os.fdopen(fd, "wb") as f:
                        f.write(raw)
                    self._send(200, transcribe(tmp, body.get("context", ""), body.get("maxNewTokens")))
                finally:
                    try:
                        os.remove(tmp)
                    except OSError:
                        pass
            else:
                self._send(404, {"ok": False, "error": "not found"})
        except Exception as e:
            self._send(500, {"ok": False, "error": f"{type(e).__name__}: {e}"})

if __name__ == "__main__":
    load()
    srv = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    print(f"ASR server listening 127.0.0.1:{args.port}", flush=True)
    srv.serve_forever()
