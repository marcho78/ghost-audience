# Ghost Audience

**Built with [Blood](https://github.com/anomalyco/blood) and [llama.blood](https://github.com/Heman10x-NGU/llama.blood).** Give 16 pixel ghosts a draft, a public X post, or a headline. One local language model writes their replies. Click a ghost to see why it cheered, laughed, hesitated, threw a tomato, or walked out.

[Try the demo](#try-the-demo) · [Run locally](#run-locally) · [Models](docs/models.md) · [How it works](docs/how-it-works.md) · [API](docs/api.md) · [Contributing](CONTRIBUTING.md) · [MIT license](LICENSE)

![A paywall on the undo button gets seven boos and seven walkouts. Penny calls it a digital nightmare.](docs/preview.png)

## Try the demo

[Download the source ZIP](https://github.com/marcho78/ghost-audience/archive/refs/heads/main.zip), unzip it, and open **`web/index.html`** in a browser. No installation, GPU, or account is needed for the eight saved rounds. Choose **Play demo** and follow Fizz, the ghost with the star.

| What the room reads | What Fizz says | Room response |
| --- | --- | --- |
| I built a free, open-source code editor. | “Finally, a decent editor that doesn't cost an arm and a leg.” | 9 loved it |
| I built a code editor. It uses 4 GB of RAM. | “Needs a serious optimization, 4GB is way too much for a code editor.” | 7 booed |
| I built a code editor. It sells your code to advertisers. | “Betrayed by the tech industry. Where's the integrity?” | 11 walked out |

Those lines and counts come from the [saved model outputs](web/replay.js). **Try another** cycles through the other examples. Select a reaction count to filter the replies. Press **Esc** to clear a selection or stop the demo.

To try your own posts, start the local server.

## Run locally

The tested setup is **Linux x86-64 with an NVIDIA Ampere or newer GPU**. You need the CUDA toolkit (`nvcc`), NVIDIA driver, `nvidia-smi`, Clang with GNU C23 support, LLD, Git, Bash, curl, tar, and Python 3.9+. Apple Silicon has a Metal build path that has not been tested here. See the [setup and model guide](docs/models.md) for platform details.

```sh
git clone https://github.com/marcho78/ghost-audience.git
cd ghost-audience
./ghost setup
./ghost run
```

Open **[127.0.0.1:4766](http://127.0.0.1:4766)**. The first setup downloads the compiler, inference engine, dependencies, and **2.02 GB** of model weights. After setup, `./ghost run` starts the app. Stop it with **Ctrl+C**.

### Bring a post to the theater

- **Type a draft.** A 900 ms pause starts a round. **Enter** runs it immediately, **Shift+Enter** adds a line, and **New reactions** tries another seed.
- **Paste an X link.** Put a public status URL in the editor, choose **Load X post**, review the caption, then choose **Get reactions**.
- **Add context.** Open **News & posts** to paste an excerpt or pick a NASA or Show HN story. The ghosts read only the text in the preview. Describe any important details from attachments yourself.
- **Explore the result.** Pick a ghost or reply to see its speech bubble. Use the download button to save a PNG of the round with a featured reply.

Drafts go to the local Blood server. Loading a public source contacts that provider directly from the browser. The app uses no cloud model, API key, or analytics. [Read about source handling and privacy](docs/how-it-works.md#where-the-text-goes).

## What runs on your machine

| Component | Role |
| --- | --- |
| [Blood 0.0.22](https://github.com/anomalyco/blood/releases/tag/v0.0.22) | HTTP server, inference pipeline, reply selection, and sprite generator |
| [llama.blood](https://github.com/Heman10x-NGU/llama.blood/tree/b725c792a00561ce2406c39f865bef27572a77e1) | GPU inference with a shared prompt and 16 separately sampled continuations |
| [Llama 3.2 3B Instruct](https://huggingface.co/meta-llama/Llama-3.2-3B-Instruct) | Default model, using bartowski’s Q4_K_M GGUF. Generated the eight included examples. |
| [Qwen3 4B](https://huggingface.co/Qwen/Qwen3-4B-GGUF) | Optional Q4_K_M GGUF with thinking disabled. [Switch models](docs/models.md#use-qwen3-4b). |
| Browser | Plain JavaScript, Canvas, local sprites and fonts. No frontend build step. |

On an **RTX 3070 Laptop GPU with 8 GB VRAM**, the eight saved Llama rounds took **4.20–5.98 seconds** each, with a median of **4.96 seconds** for all 16 replies. These are warm server timings. Loading the model, fetching a source, and animating the result take additional time.

## How it works

1. **Read together.** The server loads one model. On each pass it processes the common prompt once and gives each seat its own sampling state.
2. **Find something to say.** Each seat suggests what matters in this post and drafts two responses. Names, costumes, and seat numbers stay out of the prompts.
3. **Compare the drafts.** The model judges relevance and stance separately. Blood favors specific replies, penalizes repetition and unsupported numbers, and can request a counterpoint or a question. Criticism and sarcasm are valid responses.
4. **Play the reactions.** The model chooses an expression for each selected line. The browser gets a ballot followed by all 16 replies and animates the room.

A successful round requires 16 distinct lines and at least two model-judged stances. The five reaction counts have no fixed quotas. This deliberately seeks different readings of a post. **The ghosts are fictional and cannot predict real engagement.**

[Inside the inference pipeline](docs/how-it-works.md) · [Prompts](app/prompts.blood) · [Selection rules](app/discussion.blood)

## Use the local API

With the server running, try a repeatable round.

```sh
curl -sS -N http://127.0.0.1:4766/api/react \
  -H 'Content-Type: application/json' \
  -d '{"post":"I put a paywall on the undo button.","seed":42}'
```

The response is newline-delimited JSON. See the [API guide](docs/api.md) for limits, a Python client, and error handling.

## Development

```sh
./ghost test    # Blood unit tests and saved example checks
./ghost smoke   # Start a temporary server and test live inference
./ghost pack    # Build a portable offline page at dist/ghost-audience.html
```

The [contributor guide](CONTRIBUTING.md) covers browser tests, the code layout, regenerating the artwork, and checking changes to the model prompts.

## License and credits

Ghost Audience’s original code and pixel art are available under the [MIT License](LICENSE).

Built with Llama. Weights are downloaded separately. See [third-party credits and licenses](THIRD_PARTY.md) for the inference engine, models, and bundled fonts.
