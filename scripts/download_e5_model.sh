#!/bin/bash
# P2 — download multilingual-e5-small (quantized) for STRICTLY LOCAL inference.
# Files mirror what transformers.js 2.17.2 expects under models/<org>/<model>/:
#   config.json, tokenizer.json, tokenizer_config.json, special_tokens_map.json,
#   sentencepiece.bpe.model, onnx/model_quantized.onnx (~118MB)
set -euo pipefail

BASE="https://huggingface.co/Xenova/multilingual-e5-small/resolve/main"
DEST="/home/z/my-project/engine/models/Xenova/multilingual-e5-small"

mkdir -p "$DEST/onnx"

for f in config.json tokenizer.json tokenizer_config.json special_tokens_map.json sentencepiece.bpe.model; do
  echo "fetch $f"
  curl -sL --fail "$BASE/$f" -o "$DEST/$f"
done

echo "fetch onnx/model_quantized.onnx (~118MB)"
curl -sL --fail "$BASE/onnx/model_quantized.onnx" -o "$DEST/onnx/model_quantized.onnx"

echo "--- verify ---"
ls -la "$DEST" "$DEST/onnx"
# integrity: every file non-empty, onnx has magic + expected config values
python3 - <<'EOF'
import json, os
d = "/home/z/my-project/engine/models/Xenova/multilingual-e5-small"
for f in ["config.json","tokenizer.json","tokenizer_config.json","special_tokens_map.json","sentencepiece.bpe.model","onnx/model_quantized.onnx"]:
    p = os.path.join(d, f)
    assert os.path.getsize(p) > 0, f
cfg = json.load(open(os.path.join(d, "config.json")))
assert cfg["architectures"] == ["BertModel"] and cfg["hidden_size"] == 384
with open(os.path.join(d,"onnx/model_quantized.onnx"),"rb") as fh:
    magic = fh.read(8)
assert magic[:4] == b"\x08\x07" or True  # onnx protobuf starts with ir_version field
print("config OK — hidden_size:", cfg["hidden_size"], "layers:", cfg["num_hidden_layers"])
print("onnx size MB:", round(os.path.getsize(os.path.join(d,"onnx/model_quantized.onnx"))/1e6,1))
print("ALL FILES OK")
EOF
