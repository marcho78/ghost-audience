"""End-to-end test with the real GPU graph and a fresh, ephemeral loopback port."""
import http.client
import json
import os
import pathlib
import re
import subprocess
import time
import unittest

from replay import ROOT, check_round, read_tape


class LiveTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        model = pathlib.Path(os.environ.get("GHOST_MODEL", ROOT / ".local/models/Llama-3.2-3B-Instruct-Q4_K_M.gguf"))
        program = ROOT / ".local/ghost-audience"
        if not (model.is_file() and program.is_file()):
            raise RuntimeError("Run ./ghost setup before ./ghost smoke")
        cls.process = subprocess.Popen([str(program), str(model), "0"], cwd=ROOT,
                                       stderr=subprocess.PIPE, text=True)
        cls.addClassCleanup(cls.close_server)
        line = cls.process.stderr.readline()
        match = re.search(r"127\.0\.0\.1:(\d+)", line)
        if not match:
            raise RuntimeError(f"Server did not start: {line}")
        cls.port = int(match[1])
        cls.origin = f"http://127.0.0.1:{cls.port}"

    @classmethod
    def close_server(cls):
        cls.process.terminate()
        try:
            cls.process.wait(timeout=10)
        except subprocess.TimeoutExpired:
            cls.process.kill()
            cls.process.wait()
        finally:
            cls.process.stderr.close()

    def request(self, method="GET", path="/api/room", payload=None, extra=None, status=200):
        headers = {"Origin": self.origin, "Content-Type": "application/json"}
        if extra:
            headers.update(extra)
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=90)
        try:
            conn.request(method, path, body=payload, headers=headers)
            response = conn.getresponse()
            data = response.read()
            self.assertEqual(response.status, status, (path, data[:256]))
            return data
        finally:
            conn.close()

    def react(self, post, seed=42, **options):
        body = json.dumps(dict(post=post, seed=seed, **options)).encode()
        data = self.request("POST", "/api/react", body)
        events = [json.loads(line) for line in data.splitlines()]
        self.assertEqual(len(events), 2, events)
        votes, result = events
        check_round(self, result)
        self.assertEqual(result["seed"], seed)
        self.assertEqual(votes["votes"], [r["mood"] for r in result["reactions"]])
        return result

    def test_metadata_and_assets(self):
        info = json.loads(self.request())
        self.assertEqual(info["cast"], read_tape()["cast"])
        self.assertEqual(info["limit"], 280)
        self.assertEqual(info["context_limit"], 1200)
        for path in ["/", "/index.html", "/style.css", "/app.js", "/ghosts.png", "/stage.js",
                     "/art.js", "/replay.js", "/sources.js", "/share.js", "/favicon.svg",
                     "/fonts/space-grotesk.woff2", "/fonts/jersey-10.woff2"]:
            content = self.request(path=path)
            self.assertEqual(content, (ROOT / "web" / (path[1:] or "index.html")).read_bytes())
        self.request(path="/missing", status=404)
        self.request("GET", "/api/react", status=405)

    def test_local_requests_and_post_validation(self):
        self.request(extra={"Host": "other.example"}, status=403)
        self.request(extra={"Origin": "http://example.org"}, status=403)
        self.request("POST", "/api/react", b"{}", {"Content-Type": "text/plain"}, 415)
        for bad in [b"no json", b"[]", b'{}', b'{"post":false}', b'{"post":"  "}',
                    b'{"post":"abc","seed":-4}', b'{"post":"abc","seed":4294967296}',
                    b'{"post":"abc","context":false}', json.dumps({"post": "🌱" * 281}).encode(),
                    json.dumps({"post": "a", "context": "a" * 1201}).encode()]:
            with self.subTest(prefix=bad[:40]):
                self.request("POST", "/api/react", bad, status=400)
        # A familiar emoji may be just one token. This supplementary private-use
        # character needs byte fallbacks on both supported tokenizers.
        heavy = json.dumps({"post": "a", "context": "\U0010fffd" * 1200}).encode()
        error = json.loads(self.request("POST", "/api/react", heavy, status=400))
        self.assertIn("model tokens", error["error"])
        self.request("POST", "/api/react", b" " * 20481, status=413)

    def test_source_and_seed_change_the_round(self):
        post = "The new bike is finally here."
        topic = "Its wheels fold in half to fit under the seat of a train. " * 20
        plain = self.react(post)
        news = self.react(post, context=topic)
        reroll = self.react(post, seed=278, context=topic)
        self.assertGreater(news["shared_tokens"], plain["shared_tokens"])
        self.assertNotEqual(plain["reactions"], news["reactions"])
        self.assertNotEqual(news["reactions"], reroll["reactions"])
        self.assertTrue(any(re.search(r"fold|train|seat|wheel", r["text"], re.I) for r in news["reactions"]))

    def test_distinct_drafts_and_repeatable_seed(self):
        first = self.react("I just got my first programming job!", 117)
        other = self.react("We sell your private drafts to advertisers.", 117)
        again = self.react("I just got my first programming job!", 117)
        self.assertNotEqual(first["reactions"], other["reactions"])
        self.assertEqual(first["reactions"], again["reactions"])
        self.assertIn("love", [r["mood"] for r in first["reactions"]])
        self.assertTrue({"boo", "leave"} & {r["mood"] for r in other["reactions"]})
        self.assertTrue(any(a["mood"] != b["mood"] for a, b in zip(first["reactions"], other["reactions"])))

    def test_readers_notice_the_tradeoff_in_the_excerpt(self):
        room = self.react("A new bus route starts Monday.", context=(
            "The express bus saves twenty minutes for downtown commuters "
            "but skips the three stops by the hospital."))
        comments = [r["text"].lower() for r in room["reactions"]]
        self.assertTrue(any(re.search(r"hospital|patient|stop", line) for line in comments))
        self.assertTrue(any(re.search(r"minute|faster|express|time|commut", line) for line in comments))
        self.assertGreater(len({r["mood"] for r in room["reactions"]}), 1)

    def test_model_size_and_media_counts(self):
        room = self.react("A local AI demo ran 32B models on ordinary PCs. "
                          "We posted a 7-slide summary and the specs for 3 machines.")
        comments = " ".join(r["text"] for r in room["reactions"]).lower()
        self.assertRegex(comments, r"hardware|model|comput|machine|32b|pc[s]?\b")
        self.assertNotRegex(comments, r"32 billion (?:different )?models|7[- ]hours?")

    def test_busy_then_cancel_and_recover(self):
        # Start a round and leave without consuming the reply. The single
        # graph cannot admit a second round before the first disconnects.
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=90)
        try:
            body = json.dumps({"post": "I made it to the front page!"}).encode()
            conn.request("POST", "/api/react", body, {"Content-Type": "application/json"})
            with conn.getresponse() as pending:
                self.assertEqual(pending.status, 200)
                self.request("POST", "/api/react", body, status=409)
        finally:
            conn.close()
        for _ in range(20):
            try:
                self.react("The same sixteen seats are back.")
                return
            except AssertionError as e:
                if "409 !=" not in str(e):
                    raise
                time.sleep(.1)
        self.fail("Aborted round was not released")

    def test_unicode_posts_and_maximum_length(self):
        self.react("今日からソフトを無料にしました 🌱 — C'est génial!", 0)
        self.react("👻" * 280, 4294967295)


if __name__ == "__main__":
    unittest.main(verbosity=2)
