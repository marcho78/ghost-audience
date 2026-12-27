"""Check the recorded, build-free distribution with only the Python standard library."""
import json
from pathlib import Path
import struct
import unittest

ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / "web"
MOODS = {"love", "laugh", "unsure", "boo", "leave"}


def read_tape():
    source = (WEB / "replay.js").read_text(encoding="utf-8")
    return json.loads(source.split("window.GHOST_REPLAY = ", 1)[1].rstrip(";\n"))


def check_round(test, result):
    rows = result["reactions"]
    test.assertEqual([r["id"] for r in rows], list(range(16)))
    test.assertTrue(all(r["mood"] in MOODS for r in rows))
    test.assertTrue(all(isinstance(r["text"], str) and r["text"].strip() and len(r["text"].encode()) <= 220 for r in rows))
    test.assertTrue(all("\n" not in r["text"] for r in rows))
    test.assertEqual(len({r["text"].strip().casefold() for r in rows}), 16)
    test.assertTrue(all("Feeling:" not in r["text"] for r in rows))
    test.assertTrue(all(set(r) == {"id", "mood", "text"} for r in rows))
    test.assertGreater(result["elapsed_ms"], 0)
    test.assertGreater(result["shared_tokens"], 0)
    test.assertGreaterEqual(result["generated_tokens"], 16)
    # Planning, up to four drafts and their reviews, then one expression.
    test.assertLessEqual(result["generated_tokens"], 16 * (42 + 4 * (5 + 38 + 2) + 1))


class ReplayTests(unittest.TestCase):
    def test_every_round_has_complete_reactions(self):
        tape = read_tape()
        self.assertEqual(len({p["name"] for p in tape["cast"]}), 16)
        self.assertTrue(all(set(person) == {"name"} for person in tape["cast"]))
        self.assertEqual(len(tape["featured"]), 3)
        self.assertTrue(all(isinstance(i, int) and 0 <= i < 16 for i in tape["featured"]))
        self.assertGreaterEqual(len(tape["scenes"]), 3)
        for scene in tape["scenes"]:
            self.assertLessEqual(len(scene["post"]), tape["limit"])
            check_round(self, scene)

    def test_sprite_sheet_dimensions(self):
        raw = (WEB / "ghosts.png").read_bytes()
        self.assertEqual(raw[:8], b"\x89PNG\r\n\x1a\n")
        self.assertEqual(struct.unpack(">II", raw[16:24]), (640, 640))

    def test_resources_ship_locally(self):
        for name in ["index.html", "app.js", "stage.js", "art.js", "replay.js", "style.css", "share.js", "sources.js",
                     "ghosts.png", "favicon.svg", "fonts/jersey-10.woff2", "fonts/space-grotesk.woff2"]:
            self.assertTrue((WEB / name).stat().st_size)


if __name__ == "__main__":
    unittest.main(verbosity=2)
