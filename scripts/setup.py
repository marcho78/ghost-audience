#!/usr/bin/env python3
"""Install the pinned compiler and inference dependency inside the checkout."""
import argparse
import hashlib
import os
from pathlib import Path
import platform
import re
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / ".local"
DOWNLOADS = CACHE / "downloads"
VERSION = "0.0.22"
BLOOD = {
    ("Linux", "x86_64"): ("linux-x86_64", "f2189452575967f00d754e8a9c67dc6a915f9d8e8110b65514dcf52547e20b7b"),
    ("Darwin", "arm64"): ("macos-arm64", "c25990eff1787df0a1be04a66173f5f46c32d0c9c90766ec3b28a70d6f17d5c4"),
}
ENGINE = "b725c792a00561ce2406c39f865bef27572a77e1"
ENGINE_SHA = "68f30e5b83cd4c817f2e7b63b779651445c0274c63dae6a5afc50802628790d7"
WEIGHTS = "Llama-3.2-3B-Instruct-Q4_K_M.gguf"
HF_REV = "5ab33fa94d1d04e903623ae72c95d1696f09f9e8"
WEIGHTS_SHA = "6c1a2b41161032677be168d354123594c0e6e67d2b9227c84f296ad037c728ff"


def verify(path, expected):
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for piece in iter(lambda: stream.read(2**20), b""):
            digest.update(piece)
    if digest.hexdigest() != expected:
        raise SystemExit(f"SHA-256 mismatch for {path}. Inspect or remove that file before retrying.")


def fetch(url, target, sha):
    target.parent.mkdir(parents=True, exist_ok=True)
    if target.exists():
        print(f"Verifying {target.name}", flush=True)
        verify(target, sha)
        return
    part = target.with_suffix(target.suffix + ".part")
    print(f"Downloading {target.name}", flush=True)
    subprocess.run(["curl", "-fL", "--retry", "3", "--progress-bar", "--proto", "=https",
                    "--connect-timeout", "30", "--output", str(part), url], check=True)
    verify(part, sha)
    part.replace(target)


def install_blood(host):
    # Keep compiler and matching precompiled standard library together.
    binary = shutil.which("blood")
    if binary and subprocess.check_output([binary, "--version"], text=True).startswith(f"blood {VERSION} "):
        return
    name, sha = BLOOD[host]
    folder = CACHE / "blood"
    if folder.exists():
        raise SystemExit(f"Unexpected local toolchain in {folder}. Expected Blood {VERSION}.")
    asset = f"blood-{VERSION}-{name}.tar.gz"
    url = f"https://github.com/anomalyco/blood/releases/download/v{VERSION}/{asset}"
    archive = DOWNLOADS / asset
    fetch(url, archive, sha)
    folder.mkdir()
    subprocess.run(["tar", "-xzf", str(archive), "-C", str(folder)], check=True)


def install_engine():
    folder = CACHE / "llama.blood"
    marker = folder / ".ghost-revision"
    if marker.is_file() and marker.read_text().strip() == ENGINE:
        return
    if folder.exists():
        raise SystemExit(f"Unexpected dependency in {folder}. Move it aside to install the pinned engine.")
    archive = DOWNLOADS / f"llama.blood-{ENGINE}.tar.gz"
    fetch(f"https://codeload.github.com/Heman10x-NGU/llama.blood/tar.gz/{ENGINE}", archive, ENGINE_SHA)
    with tempfile.TemporaryDirectory(dir=CACHE) as tmp:
        root = Path(tmp)
        base = "llama.blood-" + ENGINE
        subprocess.run(["tar", "-xzf", str(archive), "-C", tmp,
                        base + "/src", base + "/LICENSE", base + "/THIRD_PARTY.md"], check=True)
        # Blood 0.0.22's batch globs are relative to the consuming workspace.
        manifest = root / base / "src/package.blood"
        manifest.write_text(manifest.read_text().replace('"src/', '".local/llama.blood/src/'))
        (root / base / marker.name).write_text(ENGINE + "\n")
        (root / base).rename(folder)


def cuda_arch():
    arch = os.getenv("CUDA_ARCH")
    if not arch:
        require("nvidia-smi")
        result = subprocess.check_output(["nvidia-smi", "--query-gpu=compute_cap",
                                          "--format=csv,noheader"], text=True).strip()
        arch = result.splitlines()[0].strip().replace(".", "") if result else ""
    if not re.fullmatch("[0-9]{2,3}", arch) or int(arch) < 80:
        raise SystemExit("llama.blood requires an Ampere or newer GPU. Set CUDA_ARCH, for example 86.")
    return arch


def build_cuda():
    arch = cuda_arch()
    kernels = CACHE / "llama.blood/src/kernels/cuda"
    output = kernels / "kernels_fatbin.h"
    marker = f"// {ENGINE} sm_{arch}\n"
    if output.is_file():
        with output.open() as existing:
            if existing.readline() == marker:
                print("Reusing CUDA kernels for sm_" + arch)
                return
    print("Compiling CUDA kernels for sm_" + arch, flush=True)
    # Equivalent to upstream tools/build_cuda.sh, targeting the local GPU and
    # writing the byte initializer here so setup doesn't require xxd.
    with tempfile.TemporaryDirectory(dir=CACHE) as tmp:
        source = Path(tmp) / "kernels.cu"
        source.write_text("".join(f'#include "{f.name}"\n' for f in sorted(kernels.glob("*.cu"))))
        binary = Path(tmp) / "kernels.fatbin"
        subprocess.run(["nvcc", "-O3", "-std=c++17", "-I", str(kernels), "-gencode",
                        f"arch=compute_{arch},code=sm_{arch}", "-fatbin",
                        "-o", str(binary), str(source)], check=True)
        content = binary.read_bytes()
        header = Path(tmp) / output.name
        with header.open("w") as out:
            out.write(marker + "static const _Alignas(16) unsigned char bc_kernels_fatbin[] = {\n")
            for i in range(0, len(content), 32):
                out.write(",".join(map(str, content[i:i+32])) + ",\n")
            out.write("};\n")
        header.replace(output)


def require(tool):
    if not shutil.which(tool):
        raise SystemExit(f"Missing {tool}. See README.md for the build requirements.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--no-model", action="store_true", help="Skip the 2.02 GB Llama download.")
    options = parser.parse_args()
    host = platform.system(), platform.machine()
    if host not in BLOOD:
        raise SystemExit("Live inference supports Linux x86-64 with NVIDIA or macOS on Apple Silicon. "
                         "Open web/index.html for recorded examples on other systems.")
    for tool in ["curl", "tar", "git", os.getenv("BLOOD_CC", "clang")]:
        require(tool)
    if host[0] == "Linux":
        require("nvcc")
    CACHE.mkdir(exist_ok=True)
    install_blood(host)
    install_engine()
    if host[0] == "Linux":
        build_cuda()
    subprocess.run(["blood", "pkg", "fetch"], cwd=ROOT, check=True)
    if not options.no_model:
        print("Default weights: Llama 3.2 3B Instruct, Q4_K_M, 2.02 GB. See README.md for license links.")
        fetch(f"https://huggingface.co/bartowski/Llama-3.2-3B-Instruct-GGUF/resolve/{HF_REV}/{WEIGHTS}",
              CACHE / "models" / WEIGHTS, WEIGHTS_SHA)


if __name__ == "__main__":
    try:
        main()
    except subprocess.CalledProcessError as exc:
        raise SystemExit(f"{exc.cmd[0]} failed with exit status {exc.returncode}") from None
