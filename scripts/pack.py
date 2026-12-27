#!/usr/bin/env python3
"""Build the single-file, offline replay using just Python's standard library."""
import base64
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"
OUT = ROOT / "dist" / "ghost-audience.html"


def read(path):
    return (WEB / path).read_text(encoding="utf-8")


def uri(path, mime):
    return "data:" + mime + ";base64," + base64.b64encode((WEB / path).read_bytes()).decode("ascii")


def main():
    html = read("index.html").replace('<html lang="en">', '<html lang="en" data-replay-only>')
    license_text = (ROOT / "LICENSE").read_text(encoding="utf-8")
    html = html.replace("<head>", f"<head>\n<!--\n{license_text}-->")
    html = html.replace("favicon.svg", uri("favicon.svg", "image/svg+xml"))
    css = read("style.css")
    for font in ("jersey-10", "space-grotesk"):
        name = f"fonts/{font}.woff2"
        css = css.replace(name, uri(name, "font/woff2"))
        css += "\n/*\n" + read(f"fonts/{font}-OFL.txt") + "\n*/\n"
    html = html.replace('<link rel="stylesheet" href="style.css">', "<style>\n" + css + "</style>")
    # Inline scripts run in the original order after the page has been parsed.
    tags = re.compile(r'  <script defer src="([\w.-]+)"></script>\n')
    scripts = []
    for name in tags.findall(html):
        code = read(name)
        if name == "stage.js":
            code = code.replace("'ghosts.png'", "'" + uri("ghosts.png", "image/png") + "'")
        if name == "replay.js":
            code = code.replace("<", r"\u003c")
        if "</script" in code.lower():
            raise ValueError(f"Unexpected closing script tag in {name}")
        scripts.append("<script>\n" + code + "\n</script>\n")
    if not scripts or "data:image/png" not in "".join(scripts):
        raise ValueError("Unable to bundle the theater scripts")
    html = tags.sub("", html).replace("</body>", "".join(scripts) + "</body>")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(html, encoding="utf-8")
    print(OUT)


if __name__ == "__main__":
    main()
