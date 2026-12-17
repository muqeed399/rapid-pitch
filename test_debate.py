"""Cover calculations and a complete, persisted debate over the HTTP API."""
import http.client
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
from unittest import TestCase
from unittest.mock import patch
from http.server import ThreadingHTTPServer

import app
import debate


class DebateTests(TestCase):
    def test_calculations_preserve_precision_and_require_inputs(self):
        inputs = {"currency": "INR", "price": "499", "variable_cost": "200",
                  "monthly_fixed_cost": "10000", "target_buyers": "12500", "units_per_buyer": "2"}
        _, checks = debate.assumptions_and_checks(inputs)
        self.assertEqual(checks, {"contribution": "299", "margin_percent": "59.92",
                                  "break_even": "34", "annual_market": "12475000"})
        _, empty = debate.assumptions_and_checks({"currency": "INR", "price": ""})
        self.assertEqual(empty, {})
        _, loss = debate.assumptions_and_checks({**inputs, "variable_cost": "500"})
        self.assertIsNone(loss["break_even"])
        with self.assertRaises(ValueError):
            debate.assumptions_and_checks({**inputs, "target_buyers": "1.5"})

    def test_article_urls_stay_on_wikipedia(self):
        rows = debate.article_results({"pages": [{
            "key": "Example:Title", "title": "Example", "excerpt": '<span class="searchmatch">A</span> &amp; B',
        }]})
        self.assertEqual(rows, [{"url": "https://en.wikipedia.org/wiki/Example%3ATitle",
                                 "title": "Example", "excerpt": "A & B"}])

    def setUp(self):
        self.folder = TemporaryDirectory()
        self.addCleanup(self.folder.cleanup)
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), app.Handler)
        Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        self.origin = f"http://127.0.0.1:{self.server.server_port}"
        self.db = Path(self.folder.name) / "debates.sqlite3"
        self.enterContext(patch.object(app, "STORE", app.SessionStore(self.db)))
        self.enterContext(patch.object(app, "ACTIVE_DEBATES", {}))

    def request(self, path, body=None):
        headers = {"Origin": self.origin, "Content-Type": "application/json"}
        connection = http.client.HTTPConnection("127.0.0.1", self.server.server_port, timeout=5)
        try:
            connection.request("POST" if body is not None else "GET", path,
                               json.dumps(body) if body is not None else None, headers)
            response = connection.getresponse()
            return response.status, json.loads(response.read())
        finally:
            connection.close()

    def start(self, **extra):
        return self.request("/api/debate/start", {
            "idea": "A leaf camera to help farmers spot disease symptoms.",
            "mode": "ollama", "language": "te-IN", "model": "qwen2.5-coder:7b",
            "assumptions": {"currency": "INR", "price": "50", "variable_cost": "20"},
            **extra,
        })

    def test_full_exchange_and_saved_verdict(self):
        sources = [{"title": "Plant pathology", "excerpt": "Study of plant disease.",
                    "url": "https://en.wikipedia.org/wiki/Plant_pathology"}]
        with patch.object(app, "source_results", return_value=sources) as lookup:
            status, initial = self.start(source_query="plant pathology")
            self.assertEqual(status, 200)
            lookup.assert_called_once_with("plant pathology")
        session_id = initial["id"]
        self.assertEqual(initial["checks"]["contribution"], "30")
        answers = [
            {"text": "Which farmers will switch to a camera?", "score": 1},
            {"text": "A one-farm pilot is affordable.", "score": 5},
            {"text": "Check repeatability outdoors.", "score": 3},
            {"text": "A cheap pilot does not establish that farmers will use it."},
            {"text": "Require repeat use during the pilot before investing further."},
            {"text": "Adoption is the deciding issue.", "decision": "validate",
             "next_test": "Observe whether five farmers use the camera twice over two weeks."},
        ]
        with patch.object(app, "provider_content", side_effect=[json.dumps(x) for x in answers]) as model:
            for i in range(6):
                status, result = self.request("/api/debate/step", {"id": session_id, "step": i})
                self.assertEqual(status, 200)
                self.assertEqual(len(result["turns"]), i + 1)
                context = json.loads(model.call_args.args[1][1]["content"])
                self.assertEqual(context["sources"], sources)
                self.assertIn("Telugu", model.call_args.args[1][0]["content"])
                if i < 3:
                    self.assertNotIn("panel_transcript", context)
                else:
                    self.assertEqual(len(context["panel_transcript"]), i)
                repeated = self.request("/api/debate/step", {"id": session_id, "step": i})
                self.assertEqual(repeated[0], 200)
                self.assertEqual(model.call_count, i + 1)
        self.assertTrue(result["complete"])
        turns = result["turns"]
        self.assertEqual([(x["role"], x["target"]) for x in turns[3:5]],
                         [("customer", "builder"), ("builder", "customer")])
        with patch.object(app, "STORE", app.SessionStore(self.db)):
            status, stored = self.request("/api/sessions/" + session_id)
        self.assertEqual(status, 200)
        self.assertEqual(stored["turns"][-1]["decision"], "validate")
        self.assertEqual(stored["score"], 9)

    def test_attempt_budget_and_optional_lookup_failure(self):
        with patch.object(app, "source_results", side_effect=TimeoutError):
            status, initial = self.start(source_query="plant pathology")
        self.assertEqual(status, 200)
        self.assertIn("unavailable", initial["search_status"])
        call = {"id": initial["id"], "step": 0}
        with patch.object(app, "provider_content", return_value='{"score": 9}') as model:
            for _ in range(debate.MAX_ATTEMPTS):
                self.assertEqual(self.request("/api/debate/step", call)[0], 502)
            self.assertEqual(self.request("/api/debate/step", call)[0], 409)
            self.assertEqual(model.call_count, debate.MAX_ATTEMPTS)
        self.assertEqual(self.start(source_query="name@example.com")[0], 400)
