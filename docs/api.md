# Local HTTP API

[Back to the README](../README.md) · [How it works](how-it-works.md) · [Models](models.md)

Start [the live server](../README.md#run-locally) before using these endpoints. It serves the app and its API at `http://127.0.0.1:4766` by default. Set `GHOST_PORT` to change the port. The server handles one generation at a time.

## GET `/api/room`

```sh
curl -sS http://127.0.0.1:4766/api/room
```

| Field | Meaning |
| --- | --- |
| `model` | Filename of the loaded GGUF |
| `cast` | Array of 16 objects with a `name` field, in seat order |
| `limit` | Maximum post length, 280 Unicode code points |
| `context_limit` | Maximum context length, 1,200 Unicode code points |

Use `cast[reaction.id].name` to look up a speaker. IDs start at zero.

## POST `/api/react`

```sh
curl -sS -N http://127.0.0.1:4766/api/react \
  -H 'Content-Type: application/json' \
  -d '{"post":"I put a paywall on the undo button.","seed":42}'
```

| JSON field | Type | Constraints |
| --- | --- | --- |
| `post` | string, required | 1–280 code points, with at least one non-whitespace character |
| `context` | string, optional | Up to 1,200 code points. Include the excerpt you want the model to read. |
| `seed` | integer, optional | 0 through 4,294,967,295. Omit for a fresh sample. |

Send UTF-8 JSON and keep the body within 20,480 bytes. Text cannot contain NUL characters. The quoted post and context together must fit 2,048 tokens with the loaded tokenizer. The server treats a URL in `post` as text. X and news lookups happen in the [browser](../web/sources.js) before it sends a request.

### Response

A successful round returns HTTP 200 with `Content-Type: application/x-ndjson`. Read one JSON object per line. A network chunk can contain part of a line or several lines.

1. **Ballot.** The `votes` array contains 16 expressions in seat order. The allowed values are `love`, `laugh`, `unsure`, `boo`, and `leave`.
2. **Result.** The `reactions` array contains 16 objects with `id`, `mood`, and `text`. Each `mood` matches the vote at that ID. The result also includes `seed`, `shared_tokens`, `generated_tokens`, and `elapsed_ms`.

For example, the fourth seat in the saved Llama run for the request above returned this object.

```json
{"id":3,"mood":"leave","text":"What's next, charging to breathe?"}
```

The counters include intermediate passes. Only the selected replies are sent to the client. The seed is useful for comparing drafts with the same model, build, and hardware. Reproducibility can vary across configurations.

### Python client

This example uses only the Python standard library. It reads both messages, checks for errors, and matches each reply to a name.

```python
import json
from urllib.request import Request, urlopen

base = "http://127.0.0.1:4766/api/"
with urlopen(base + "room", timeout=10) as response:
    room = json.load(response)

payload = {
    "post": "A new bus route starts Monday.",
    "context": "The express saves twenty minutes but skips three stops by the hospital.",
    "seed": 42,
}
request = Request(
    base + "react",
    data=json.dumps(payload).encode("utf-8"),
    headers={"Content-Type": "application/json"},
)
votes = result = None
with urlopen(request, timeout=120) as response:
    for line in response:
        event = json.loads(line)
        if "error" in event:
            raise RuntimeError(event["error"])
        if "votes" in event:
            votes = event["votes"]
        if "reactions" in event:
            result = event

if result is None or votes is None or len(votes) != len(room["cast"]):
    raise RuntimeError("Incomplete round")
if [r["mood"] for r in result["reactions"]] != votes:
    raise RuntimeError("Votes and replies disagree")
for reply in result["reactions"]:
    name = room["cast"][reply["id"]]["name"]
    print(name, reply["mood"], reply["text"])
```

### Errors

| Status | Meaning |
| --- | --- |
| 400 | Malformed JSON, invalid post, context or seed, or too many input tokens |
| 403 | The host or supplied origin does not match the local server |
| 404 / 405 | Unknown path or unsupported method |
| 409 | Another round is active. Wait for it to finish or close its connection. |
| 413 | Request body exceeds the byte limit |
| 415 | The POST request needs `Content-Type: application/json` |
| 500 | The inference engine could not start the round |

A failure after the response starts is sent as a JSON line with an `error` field. Check every line, including on HTTP 200. For example, if the model cannot produce 16 distinct replies with different viewpoints, try a fresh seed or add context. Closing a request releases the active round.

For the precise routing and validation rules, see [server.blood](../app/server.blood). The browser reader in [app.js](../web/app.js) also handles UTF-8 characters split across chunks.
