# Models and setup

[Back to the README](../README.md) · [How it works](how-it-works.md) · [API](api.md)

Ghost Audience runs one text model at a time through [llama.blood](https://github.com/Heman10x-NGU/llama.blood/tree/b725c792a00561ce2406c39f865bef27572a77e1). The model writes, reviews, and classifies all 16 replies. There is no separate judge service or embedding model.

## Choose a model

| Model | Exact GGUF file | Download | Use |
| --- | --- | ---: | --- |
| [Meta Llama 3.2 3B Instruct](https://huggingface.co/meta-llama/Llama-3.2-3B-Instruct) | [Llama-3.2-3B-Instruct-Q4_K_M.gguf](https://huggingface.co/bartowski/Llama-3.2-3B-Instruct-GGUF/blob/5ab33fa94d1d04e903623ae72c95d1696f09f9e8/Llama-3.2-3B-Instruct-Q4_K_M.gguf) | 2.02 GB | Default. Used for every bundled example. |
| [Qwen3 4B](https://huggingface.co/Qwen/Qwen3-4B) | [Qwen3-4B-Q4_K_M.gguf](https://huggingface.co/Qwen/Qwen3-4B-GGUF/blob/bc640142c66e1fdd12af0bd68f40445458f3869b/Qwen3-4B-Q4_K_M.gguf) | 2.50 GB | Optional. Runs with thinking disabled. |

Both are quantized GGUFs. The file size describes the download. The GPU also needs memory for the attention cache, working buffers, and driver. Both files ran on an RTX 3070 Laptop GPU with 8 GB of VRAM. We have not measured the minimum VRAM requirement.

Weights are excluded from Git. Check the [model terms](../THIRD_PARTY.md) before downloading. You can use [the offline demo](../README.md#try-the-demo) without either model.

## Requirements

| Platform | What you need |
| --- | --- |
| Linux x86-64 | Haswell or Zen CPU or newer, glibc 2.27+, NVIDIA GPU with compute capability 8.0 or higher, working driver, CUDA toolkit with `nvcc`, `nvidia-smi` for detection, Clang with `-std=gnu23`, and LLD |
| macOS on Apple Silicon | macOS 15+, recent Xcode Command Line Tools with C23 and `#embed` support, Metal. This path has not been verified on a Mac. |
| Both | Bash, Git, curl, tar, Python 3.9+, and internet access for the first setup |

The live launcher targets these two platforms. For CPU-only machines, Windows, and other GPUs, use the saved examples in `web/index.html`.

## Install and run

From the repository root, run

```sh
./ghost setup
./ghost run
```

Open [http://127.0.0.1:4766](http://127.0.0.1:4766). Use **Ctrl+C** to stop the server. Subsequent runs need only `./ghost run`.

[setup.py](../scripts/setup.py) uses Blood **0.0.22** and [llama.blood at b725c79](https://github.com/Heman10x-NGU/llama.blood/tree/b725c792a00561ce2406c39f865bef27572a77e1). It verifies SHA-256 digests for downloaded archives and the default weights. Blood fetches the dependencies in [package.lock](../package.lock). On Linux, setup compiles CUDA kernels for the detected GPU. The launcher builds the server at `.local/ghost-audience`.

If the default GGUF is already on disk, avoid a second download.

```sh
./ghost setup --no-model
GHOST_MODEL=/absolute/path/to/Llama-3.2-3B-Instruct-Q4_K_M.gguf ./ghost run
```

## Use Qwen3 4B

Download the [tested Qwen GGUF](https://huggingface.co/Qwen/Qwen3-4B-GGUF/blob/bc640142c66e1fdd12af0bd68f40445458f3869b/Qwen3-4B-Q4_K_M.gguf) or use these commands. On an existing install you can skip the setup step.

```sh
./ghost setup --no-model
mkdir -p .local/models
model="$PWD/.local/models/Qwen3-4B-Q4_K_M.gguf"
curl --fail --location --retry 3 --output "$model.part" \
  'https://huggingface.co/Qwen/Qwen3-4B-GGUF/resolve/bc640142c66e1fdd12af0bd68f40445458f3869b/Qwen3-4B-Q4_K_M.gguf'
python3 - "$model.part" <<'PY'
import hashlib, pathlib, sys
path = pathlib.Path(sys.argv[1])
digest = hashlib.sha256()
with path.open("rb") as stream:
    for chunk in iter(lambda: stream.read(1024 * 1024), b""):
        digest.update(chunk)
if digest.hexdigest() != "7485fe6f11af29433bc51cab58009521f205840f5b4ae3a32fa7f92e8534fdf5":
    raise SystemExit("Unexpected Qwen file. Verify the download before using it.")
path.replace(path.with_suffix(""))
PY
GHOST_MODEL="$model" ./ghost run
```

The model selection applies to that command. To use Llama again, stop the server and run `./ghost run` with the default weights installed.

**Why disable thinking?** The app asks for short English replies and single-token choices. [The prompt builder](../app/inference.blood) calls `chat_no_think` for chat templates using ChatML, matching Qwen3’s [non-thinking mode](https://huggingface.co/Qwen/Qwen3-4B#enable_thinkingfalse). Long reasoning traces would use the limited per-reader token budget. There is no switch for extended reasoning in this app.

Other files need a compatible model architecture, chat template, and tokenizer. The labels ` A` through ` E`, ` positive`, ` negative`, and ` neutral` each need to encode as one token, including the leading space. [Room.open](../app/inference.blood) checks this at startup.

## Observed timings

The following three requests were run with each model loaded on the same RTX 3070 Laptop GPU. Each used seed `42` with no additional context. All six rounds returned 16 distinct replies. These are single observations of the server’s `elapsed_ms`, so they are useful for estimating wait time only.

| Input | Llama 3.2 3B | Qwen3 4B |
| --- | ---: | ---: |
| I put a paywall on the undo button. | 5.54 s | 5.43 s |
| I built a free, open-source code editor. | 4.11 s | 5.44 s |
| A new express bus saves 20 minutes but skips the hospital stop. | 5.96 s | 5.58 s |

The number of writing and review passes varies by round. The [eight saved Llama rounds](../web/replay.js) are a separate set of measurements. Try the [API example](api.md) with a fixed seed to compare two local runs.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| The app says **Recorded preview** | Open the address printed by `./ghost run`. Opening an HTML file directly loads the saved examples. |
| Port 4766 is busy | Run `GHOST_PORT=4800 ./ghost run` and open the new address. |
| Missing Clang or LLD | Check `clang --version` and `ld.lld --version` on Linux. If Clang is installed under another name, set `BLOOD_CC` to its executable when building. |
| CUDA detection fails | Check `nvidia-smi` and `nvcc --version`. Set the correct compute capability explicitly if needed, for example `CUDA_ARCH=86 ./ghost setup` for an RTX 3070. |
| GPU memory is exhausted | Close other GPU workloads and stop other copies of the server before running the live tests. |
| Checksum mismatch | Inspect the path reported by setup. Move the incomplete or unexpected file aside and retry. The expected hashes are in [setup.py](../scripts/setup.py). |
| No compatible tokenizer or model | Start with one of the two exact files above. The `.gguf` extension alone cannot establish compatibility. |
