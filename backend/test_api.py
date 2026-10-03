import unittest

from fastapi.testclient import TestClient

from backend.main import app


class GuestBookApiTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def test_health(self):
        response = self.client.get("/health")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "ok")

    def test_config(self):
        response = self.client.get("/api/config")

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["offlineCapable"])
        self.assertEqual(response.json()["replyMode"], "fixed_templates_only")

    def test_booking_message_returns_draft_and_uncertain_date(self):
        response = self.client.post(
            "/api/analyze",
            json={"text": "Hi Noor, can we book a coffee farm tour tomorrow for 3 people?"},
        )

        body = response.json()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(body["intent"], "booking")
        self.assertEqual(body["slots"]["groupSize"]["value"], 3)
        self.assertIn("date", body["uncertainFields"])
        self.assertIsNotNone(body["draft"])

    def test_unknown_message_needs_person_without_draft(self):
        response = self.client.post("/api/analyze", json={"text": "purple bicycle window ocean"})

        body = response.json()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(body["status"], "needs_person")
        self.assertIsNone(body["draft"])

    def test_blank_message_is_rejected(self):
        response = self.client.post("/api/analyze", json={"text": "   "})

        self.assertEqual(response.status_code, 422)

    def test_demo_messages(self):
        response = self.client.get("/api/demo-messages")

        self.assertEqual(response.status_code, 200)
        self.assertGreaterEqual(len(response.json()["messages"]), 5)

    def test_review_analysis(self):
        response = self.client.post(
            "/api/reviews/analyze",
            json={
                "reviews": [
                    "The coffee tasting was amazing but it was hard to find the farm.",
                    "Noor was kind and the tour felt authentic.",
                ]
            },
        )

        body = response.json()
        self.assertEqual(response.status_code, 200)
        self.assertIn("coffee tasting", body["topThemes"])
        self.assertIn("hard to find the farm", body["visitorPainPoints"])
        self.assertEqual(body["status"], "ok")


if __name__ == "__main__":
    unittest.main()
