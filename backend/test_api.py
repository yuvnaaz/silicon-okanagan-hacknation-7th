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
            json={"text": "Hi, can we book a coffee farm tour tomorrow for 3 people?"},
        )

        body = response.json()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(body["intent"], "booking")
        self.assertEqual(body["slots"]["groupSize"]["value"], 3)
        self.assertIn("date", body["uncertainFields"])
        self.assertIn("summaryForOperator", body)
        self.assertIn("summaryForNoor", body)
        self.assertIsNotNone(body["draft"])
        self.assertEqual(body["draft"]["localText"], body["draft"]["noorText"])

    def test_exact_date_booking_returns_draft(self):
        response = self.client.post(
            "/api/analyze",
            json={"text": "Can we book a farm tour on October 4 for a group of 5?"},
        )

        body = response.json()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(body["intent"], "booking")
        self.assertEqual(body["slots"]["date"]["value"], "october 4")
        self.assertEqual(body["slots"]["groupSize"]["value"], 5)
        self.assertEqual(body["missing"], [])
        self.assertIsNotNone(body["draft"])

    def test_group_of_pattern_extracts_group_size(self):
        response = self.client.post(
            "/api/analyze",
            json={"text": "We are a group of 5 and want to visit the farm."},
        )

        body = response.json()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(body["slots"]["groupSize"]["value"], 5)

    def test_we_are_pattern_extracts_group_size(self):
        response = self.client.post(
            "/api/analyze",
            json={"text": "We are 4 visitors. How much does the coffee tour cost?"},
        )

        body = response.json()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(body["intent"], "price")
        self.assertEqual(body["slots"]["groupSize"]["value"], 4)

    def test_directions_request_returns_directions_intent(self):
        response = self.client.post(
            "/api/analyze",
            json={"text": "Hola, como llegamos a la granja?"},
        )

        body = response.json()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(body["intent"], "directions")
        self.assertEqual(body["status"], "ok")

    def test_what_to_bring_question_does_not_need_booking_details(self):
        response = self.client.post(
            "/api/analyze",
            json={"text": "Can we wear sandals or should we bring walking shoes?"},
        )

        body = response.json()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(body["intent"], "what_to_bring")
        self.assertEqual(body["status"], "ok")
        self.assertEqual(body["missing"], [])
        self.assertEqual(body["uncertainFields"], [])
        self.assertIsNotNone(body["draft"])
        self.assertIn("walking shoes", body["draft"]["touristText"].lower())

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
                    "The host was kind and the tour felt authentic.",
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
