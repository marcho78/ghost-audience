# How Ghost Audience works

[Back to the README](../README.md) · [Models](models.md) · [HTTP API](api.md)

The theater has 16 seats and one local model. Each seat gets a different sampling stream. All seats see the same instructions for each pass. The model never receives a ghost’s name, seat number, costume, biography, or assigned opinion.

For example, give the room “A new bus route starts Monday.” Then add “The express saves twenty minutes for downtown commuters but skips the three stops by the hospital.” The second version gives the readers two concrete things to weigh. Try both with the same seed in the [API](api.md) to see how the context changes the replies.

## One round

```mermaid
flowchart TD
    A["Post and optional context"] --> B["16 readers suggest points of interest"]
    B --> C["Draft one reply per seat"]
    C --> D["Review relevance and stance"]
    D --> E["Choose distinct replies from each seat's drafts"]
    E -->|Another pass needed| C
    E -->|Complete round| F["Choose an expression for each reply"]
    E -->|Still incomplete after four passes| G["Return an error"]
    F --> H["Send votes and replies to the browser"]
```

1. **Read the source.** [audience.blood](../app/audience.blood) validates the post and context, quotes them as data, and avoids repeating a caption that already appears in full. In an AI discussion, the writing passes can expand “14B models” to “14B-parameter models” to avoid confusing parameter count with the number of models. The text displayed on stage stays unchanged.
2. **Find points of interest.** Each reader proposes considerations specific to the post. [discussion.blood](../app/discussion.blood) picks from that reader’s own list, favoring ideas supported by the source or other readings. Repeated topics lose priority. A reader with no useful suggestion can reread the whole post.
3. **Draft and review.** Each reader gets two initial attempts. One starts from a point of interest. The other can focus on a sentence from the source. The [prompts](../app/prompts.blood) ask for short English comments and allow criticism, sarcasm, support, doubt, and anger. The same model assesses specificity and relevance, then classifies each draft as positive, negative, or neutral.
4. **Select a set.** Each seat can use only its own drafts. The selection code penalizes repeated phrases, invented measurements, and generic or off-topic language. It looks for a credible alternative when similar replies crowd it out. A third pass can consider another reader’s argument. A fourth can ask what information would change a reader’s view.
5. **Choose the expression.** The model reads each selected reply with its stated feeling and assessed stance, then picks `love`, `laugh`, `unsure`, `boo`, or `leave`. A joke can criticize something. A reader can also like an idea and still have a question.

The server requires 16 nonempty, distinct replies and at least two assessed stances among the stronger drafts. Support and uncertainty can satisfy that requirement. There is no required number of boos, hearts, or walkouts. If four attempts fall short, the client gets an error and can retry. The app never fills a missing seat with a stock comment.

## Why a small model can play the whole room

[Room.open](../app/inference.blood) loads the weights once into a reusable [llama.blood](https://github.com/Heman10x-NGU/llama.blood) graph. A round has several passes. For each pass the app compares the tokenized prompts, runs the longest common prefix once, then decodes 16 rows together. Each row keeps its own sampler and private continuation in the model’s attention cache.

The graph reserves up to 2,816 shared tokens and 160 private tokens per row. The post and context have a separate 2,048-token input limit. The decoder discourages repeated openings and numbers absent from the input. These are heuristics. The model can still misread a post or invent details.

The [HTTP server](../app/server.blood) accepts one round at a time and yields between GPU steps. Closing the connection releases the active round. The browser receives the selected votes and replies once generation is complete. The animation timing is independent of inference speed.

## Where the text goes

| Action | What leaves the browser |
| --- | --- |
| Open the downloaded `web/index.html` | Nothing is requested from a provider. The browser reads [eight saved rounds](../web/replay.js) and local assets. |
| Type a draft in live mode | After a short pause the browser posts the text to the loopback server. Inference runs on the local GPU. |
| Paste a public X link, then choose **Load X post** | The browser sends a canonical URL containing the numeric status ID to [X oEmbed](https://publish.x.com/). It drops tracking parameters and extracts plain text from the response. |
| Select **NASA** or **Show HN** | The browser requests up to eight recent [NASA articles](https://www.nasa.gov/) or [Show HN submissions](https://github.com/HackerNews/API). Some submissions only have a title. |
| Confirm a source | The local server receives the displayed title or caption and optional context. Editing the sourced post on stage clears the attribution and context. |
| Save a PNG | The browser draws the post, any source credit, vote totals, and one reply into an image. It does not rerun the model or upload the image. |

The [source picker](../web/sources.js) omits credentials and referrers. Providers can see the request and your IP address. Long captions continue in the context field, subject to its length limit. X attachment pointers and trailing tag lists are separated from the caption. The app does not read an X timeline, follow arbitrary links, inspect attachments, or fetch a thread. If a public source is unavailable, use **Paste text**.

The server runs on loopback for a single local user. It has no authentication or persistent post history. Keep it on your machine. The generated comments are fictional, can be harsh or inaccurate, and share one model’s biases. The deliberate search for differing views makes the results unsuitable for measuring public opinion.

## From code to pixels

[art/main.blood](../art/main.blood) draws the [sprite sheet](../web/ghosts.png). [art.js](../web/art.js) builds the theater, [stage.js](../web/stage.js) animates the cast, and [app.js](../web/app.js) maps each seat ID to its reply and reaction. The PNG exporter shares the same poses. The offline demo uses the same interface with saved text and votes.
