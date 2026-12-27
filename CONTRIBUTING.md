# Contributing to Ghost Audience

[README](README.md) · [How it works](docs/how-it-works.md) · [Model setup](docs/models.md) · [Local API](docs/api.md)

You can work on the theater, the offline demo, and the browser tests without a GPU. A change to inference needs the [live setup](docs/models.md).

## Start with a small reproducible case

For a bug, include your platform, browser or GPU, the command you ran, and what you expected. For a model issue, include the exact GGUF filename and seed from the information panel, plus a short public or invented example that shows the problem. Remove personal information, access tokens, and private drafts from reports.

For a pull request, describe the user-visible change and the tests you ran. A still screenshot helps with layout changes. Use assets you can share, include any required notices, and keep generated builds, credentials, and model weights out of the repository. Contributions to the original code and pixel art use the [MIT License](LICENSE).

## Find the right file

| Area | Entry points |
| --- | --- |
| CLI and dependencies | [ghost](ghost), [setup.py](scripts/setup.py), [workspace.blood](workspace.blood), [package.lock](package.lock) |
| HTTP server and input limits | [server.blood](app/server.blood), [audience.blood](app/audience.blood) |
| GPU inference and prompts | [inference.blood](app/inference.blood), [prompts.blood](app/prompts.blood) |
| Reply selection and disagreement | [discussion.blood](app/discussion.blood), [audience_tests.blood](app/audience_tests.blood) |
| Pixel art | [art/](art/), [web/art.js](web/art.js), [web/stage.js](web/stage.js) |
| Browser UI and source previews | [index.html](web/index.html), [app.js](web/app.js), [sources.js](web/sources.js), [style.css](web/style.css) |
| PNG export and offline bundle | [share.js](web/share.js), [pack.py](scripts/pack.py) |

## Test the browser without a GPU

Run these commands from the repository root. The first two need only Python 3.9+ and Bash.

```sh
python3 tests/replay.py
./ghost pack
```

Open `dist/ghost-audience.html` to test the single-file build. It embeds the assets, fonts, and saved replies. The automated browser suite uses Node.js 20 or later, npm, and Playwright.

```sh
npm ci
npx playwright install chromium
npm test
```

Set `CHROMIUM_PATH` to use an existing compatible browser instead of downloading Chromium. The test command builds the portable page and checks the saved rounds, filtering, keyboard controls, responsive layouts, and PNG export. Tests that require live inference are skipped in this mode.

## Test the server and inference

After [setup](docs/models.md), run

```sh
./ghost build
./ghost test
./ghost smoke
```

The smoke suite starts a temporary server on an ephemeral loopback port and loads the model. If GPU memory is tight, stop any other running copy first. For the live browser suite, start `./ghost run` in one terminal and run the following in another.

```sh
GHOST_TEST_LIVE=1 npm test
```

For a custom port, set the same `GHOST_PORT` in both terminals. The X import tests intercept provider requests with local fixtures. Live model tests use real GPU inference.

## Check changes to reactions

- Keep names and costumes separate from model instructions. Compare the same seed on two versions of a draft, then try several fresh seeds.
- Read the individual replies. Look for repetition, invented numbers, reactions to details the model could not see, and comments that ignore new context.
- Preserve room for praise, criticism, sarcasm, questions, and walkouts. A useful test can check distinct lines or a relevant detail without imposing a fixed count for each expression.
- For changes to the source picker, use fixtures and check that drafts stay local and clearing a source also clears its context.

## Regenerate assets only when needed

Run `./ghost art` to redraw `web/ghosts.png` from the Blood artwork. Check both the theater and the exported PNG after a sprite change.

With the default model running, `python3 scripts/capture.py` rebuilds [web/replay.js](web/replay.js) from eight seeded requests. Pass `--port 4800` for a different server port. This replaces the saved text and votes. Review the full diff, refresh any affected README examples and timings, then rerun the offline tests.
