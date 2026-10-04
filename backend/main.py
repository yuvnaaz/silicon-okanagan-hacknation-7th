from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Literal

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator

BASE_DIR = Path(__file__).resolve().parent
FRONTEND_DIST = BASE_DIR.parent / "frontend" / "dist"
TEMPLATES_PATH = BASE_DIR / "templates.json"
TESTSET_PATH = BASE_DIR / "testset.json"

Intent = Literal[
    "price",
    "availability",
    "booking",
    "directions",
    "what_to_bring",
    "other",
]

LOCAL_LANG = "sw"
SUPPORTED_TOURIST_LANGS = ("en", "de", "es", "fr")
LOW_CONFIDENCE_THRESHOLD = 0.58


app = FastAPI(
    title="Guest Book API",
    description="Offline-safe backend contract for a small tourism operator Guest Book prototype.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class AnalyzeRequest(BaseModel):
    text: str = Field(
        ...,
        min_length=1,
        examples=["Hi, can we book a coffee farm tour tomorrow for 3 people?"],
    )

    @field_validator("text")
    @classmethod
    def text_must_not_be_blank(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Message text cannot be blank.")
        return cleaned


class DateSlot(BaseModel):
    value: str | None
    raw: str
    ambiguous: bool


class GroupSizeSlot(BaseModel):
    value: int | None
    raw: str


class SpecialNeedsSlot(BaseModel):
    value: str | None
    raw: str


class Slots(BaseModel):
    date: DateSlot
    groupSize: GroupSizeSlot
    specialNeeds: SpecialNeedsSlot


class Draft(BaseModel):
    templateId: str
    touristText: str
    localText: str
    noorText: str
    noorAudioUrl: str | None


class AnalysisResult(BaseModel):
    originalText: str
    detectedLang: str
    langConfidence: float
    intent: Intent
    intentConfidence: float
    slots: Slots
    missing: list[str]
    uncertainFields: list[str]
    summaryForOperator: str
    summaryForNoor: str
    status: Literal["ok", "needs_person"]
    draft: Draft | None


class ReviewAnalysisRequest(BaseModel):
    reviews: list[str] = Field(
        ...,
        min_length=1,
        examples=[
            [
                "The coffee tasting was amazing but it was hard to find the farm.",
                "Noor was kind and the tour felt authentic.",
            ]
        ],
    )

    @field_validator("reviews")
    @classmethod
    def reviews_must_have_text(cls, value: list[str]) -> list[str]:
        cleaned = [review.strip() for review in value if review.strip()]
        if not cleaned:
            raise ValueError("At least one non-blank review is required.")
        return cleaned


class ReviewEvidence(BaseModel):
    theme: str
    matches: list[str]


class ReviewAnalysisResult(BaseModel):
    topThemes: list[str]
    visitorPainPoints: list[str]
    recommendedAction: str
    confidence: float
    evidence: list[ReviewEvidence]
    status: Literal["ok", "needs_person"]


@app.get("/health")
async def health_check():
    return {"status": "ok", "service": "guest-book-api"}


@app.get("/api")
async def root():
    return {
        "message": "Guest Book backend is running",
        "endpoints": [
            "/health",
            "/api/config",
            "/api/analyze",
            "/api/demo-messages",
            "/api/reviews/analyze",
        ],
    }


@app.get("/api/config")
async def config():
    return {
        "localLang": LOCAL_LANG,
        "supportedTouristLangs": list(SUPPORTED_TOURIST_LANGS),
        "intents": ["price", "availability", "booking", "directions", "what_to_bring", "other"],
        "lowConfidenceThreshold": LOW_CONFIDENCE_THRESHOLD,
        "offlineCapable": True,
        "replyMode": "fixed_templates_only",
    }


@app.post("/api/analyze", response_model=AnalysisResult)
async def analyze(request: AnalyzeRequest) -> AnalysisResult:
    text = request.text
    detected_lang, lang_confidence = detect_language(text)
    intent, intent_confidence = detect_intent(text)
    slots = extract_slots(text)
    missing = find_missing_fields(intent, slots)
    uncertain_fields = find_uncertain_fields(
        lang_confidence=lang_confidence,
        intent=intent,
        intent_confidence=intent_confidence,
        slots=slots,
        missing=missing,
    )
    status = get_status(lang_confidence, intent, intent_confidence)
    draft = None

    if status == "ok":
        draft = build_draft(intent, detected_lang, slots, missing)

    return AnalysisResult(
        originalText=text,
        detectedLang=detected_lang,
        langConfidence=lang_confidence,
        intent=intent,
        intentConfidence=intent_confidence,
        slots=slots,
        missing=missing,
        uncertainFields=uncertain_fields,
        summaryForOperator=build_summary_for_operator(intent, slots, missing, uncertain_fields),
        summaryForNoor=build_summary_for_operator(intent, slots, missing, uncertain_fields),
        status=status,
        draft=draft,
    )


@app.get("/api/demo-messages")
async def demo_messages():
    with TESTSET_PATH.open("r", encoding="utf-8") as testset_file:
        return {"messages": json.load(testset_file)}


@app.post("/api/reviews/analyze", response_model=ReviewAnalysisResult)
async def analyze_reviews(request: ReviewAnalysisRequest) -> ReviewAnalysisResult:
    return build_review_analysis(request.reviews)


def load_templates() -> list[dict]:
    with TEMPLATES_PATH.open("r", encoding="utf-8") as template_file:
        return json.load(template_file)


def normalize(text: str) -> str:
    return text.casefold()


def marker_in_text(marker: str, body: str) -> bool:
    return re.search(rf"(?<!\w){re.escape(marker)}(?!\w)", body) is not None


def detect_language(text: str) -> tuple[str, float]:
    body = normalize(text)
    language_markers = {
        "de": [
            "hallo",
            "guten tag",
            "morgen",
            "danke",
            "preis",
            "personen",
            "person",
            "buchen",
            "besuchen",
            "wegbeschreibung",
            "bauernhof",
            "hof",
            "kaffee",
        ],
        "es": [
            "hola",
            "buenos dias",
            "mañana",
            "manana",
            "gracias",
            "precio",
            "personas",
            "persona",
            "reservar",
            "visitar",
            "dirección",
            "direccion",
            "granja",
            "café",
        ],
        "fr": [
            "bonjour",
            "salut",
            "demain",
            "merci",
            "prix",
            "personnes",
            "personne",
            "réserver",
            "reserver",
            "visiter",
            "itinéraire",
            "itineraire",
            "ferme",
            "café",
        ],
        "en": [
            "hello",
            "hi",
            "tomorrow",
            "thanks",
            "thank you",
            "price",
            "people",
            "person",
            "book",
            "booking",
            "visit",
            "directions",
            "farm",
            "coffee",
            "bring",
            "wear",
            "shoes",
            "sandals",
            "walking",
            "water",
        ],
    }
    scores = {
        lang: sum(1 for marker in markers if marker_in_text(marker, body))
        for lang, markers in language_markers.items()
    }
    best_lang = max(scores, key=scores.get)
    best_score = scores[best_lang]

    if best_score == 0:
        return "en", 0.45

    confidence = min(0.55 + (best_score * 0.12), 0.96)
    return best_lang, round(confidence, 2)


def detect_intent(text: str) -> tuple[Intent, float]:
    body = normalize(text)
    intent_markers: dict[Intent, list[str]] = {
        "price": [
            "price",
            "cost",
            "how much",
            "pay",
            "fee",
            "rate",
            "rates",
            "tariff",
            "preis",
            "kosten",
            "kostet",
            "wieviel",
            "wie viel",
            "cuánto",
            "cuanto",
            "precio",
            "cuesta",
            "tarifa",
            "prix",
            "combien",
            "coute",
            "coûte",
            "tarif",
        ],
        "availability": [
            "available",
            "open",
            "space",
            "free",
            "availability",
            "slot",
            "slots",
            "time",
            "times",
            "verfügbar",
            "verfugbar",
            "frei",
            "platz",
            "plätze",
            "platze",
            "disponible",
            "horario",
            "ouvert",
            "place",
            "disponibilite",
            "disponibilité",
        ],
        "booking": [
            "book",
            "booking",
            "reserve",
            "reservation",
            "visit",
            "tour",
            "come",
            "hold",
            "confirm",
            "buchen",
            "reservieren",
            "besuchen",
            "tour buchen",
            "visitar",
            "reservar",
            "reserva",
            "réserver",
            "reserver",
            "visiter",
            "reservation",
        ],
        "directions": [
            "direction",
            "directions",
            "where",
            "address",
            "find",
            "route",
            "map",
            "location",
            "landmark",
            "wegbeschreibung",
            "adresse",
            "finden",
            "anfahrt",
            "dirección",
            "direccion",
            "llegar",
            "llegamos",
            "ubicacion",
            "ubicación",
            "itinéraire",
            "itineraire",
            "adresse",
            "trouver",
        ],
        "what_to_bring": [
            "bring",
            "wear",
            "shoes",
            "sandals",
            "walking shoes",
            "comfortable shoes",
            "clothes",
            "water",
            "hat",
            "sunscreen",
            "prepare",
            "mitbringen",
            "tragen",
            "schuhe",
            "wasser",
            "zapatos",
            "ropa",
            "agua",
            "llevar",
            "apporter",
            "porter",
            "chaussures",
            "eau",
        ],
    }
    scores = {
        intent: sum(1 for marker in markers if marker_in_text(marker, body))
        for intent, markers in intent_markers.items()
    }
    best_intent = max(scores, key=scores.get)
    best_score = scores[best_intent]

    if best_score == 0:
        return "other", 0.38

    confidence = min(0.58 + (best_score * 0.11), 0.95)
    return best_intent, round(confidence, 2)


def extract_slots(text: str) -> Slots:
    return Slots(
        date=extract_date(text),
        groupSize=extract_group_size(text),
        specialNeeds=extract_special_needs(text),
    )


def extract_date(text: str) -> DateSlot:
    body = normalize(text)
    months = (
        "jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|"
        "aug|august|sep|sept|september|oct|october|nov|november|dec|december|"
        "enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|"
        "noviembre|diciembre|janvier|fevrier|février|mars|avril|mai|juin|"
        "juillet|aout|août|septembre|octobre|novembre|decembre|décembre|"
        "januar|februar|maerz|märz|april|mai|juni|juli|august|september|"
        "oktober|november|dezember"
    )
    date_patterns = [
        r"\b\d{4}-\d{2}-\d{2}\b",
        r"\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b",
        rf"\b(?:{months})\.?\s+\d{{1,2}}(?:,\s*\d{{4}})?\b",
        rf"\b\d{{1,2}}\s+(?:{months})\.?(?:\s+\d{{4}})?\b",
    ]

    for pattern in date_patterns:
        match = re.search(pattern, body)
        if match:
            raw = match.group(0)
            return DateSlot(value=raw, raw=raw, ambiguous=False)

    relative_dates = [
        "today",
        "tomorrow",
        "this weekend",
        "next week",
        "morgen",
        "heute",
        "wochenende",
        "mañana",
        "manana",
        "hoy",
        "demain",
        "aujourd'hui",
    ]
    weekdays = [
        "monday",
        "tuesday",
        "wednesday",
        "thursday",
        "friday",
        "saturday",
        "sunday",
        "montag",
        "dienstag",
        "mittwoch",
        "donnerstag",
        "freitag",
        "samstag",
        "sonntag",
        "lunes",
        "martes",
        "miércoles",
        "miercoles",
        "jueves",
        "viernes",
        "sábado",
        "sabado",
        "domingo",
        "lundi",
        "mardi",
        "mercredi",
        "jeudi",
        "vendredi",
        "samedi",
        "dimanche",
    ]

    for marker in relative_dates + weekdays:
        if marker in body:
            return DateSlot(value=None, raw=marker, ambiguous=True)

    return DateSlot(value=None, raw="", ambiguous=False)


def extract_group_size(text: str) -> GroupSizeSlot:
    body = normalize(text)
    digit_patterns = [
        r"\b(?:for|für|fur|para|pour)?\s*(\d{1,2})\s*(?:people|persons|guests|visitors|personas|personnes|personen)\b",
        r"\b(?:group|party|family|booking)\s+of\s+(\d{1,2})\b",
        r"\b(?:we are|we're|somos|wir sind|nous sommes)\s+(\d{1,2})\b",
        r"\b(\d{1,2})\s*(?:of us|in our group|in my group)\b",
    ]
    for pattern in digit_patterns:
        digit_match = re.search(pattern, body)
        if digit_match:
            raw = digit_match.group(0).strip()
            return GroupSizeSlot(value=int(digit_match.group(1)), raw=raw)

    number_words = {
        "one": 1,
        "two": 2,
        "three": 3,
        "four": 4,
        "five": 5,
        "six": 6,
        "seven": 7,
        "eight": 8,
        "nine": 9,
        "ten": 10,
        "eins": 1,
        "zwei": 2,
        "drei": 3,
        "vier": 4,
        "fünf": 5,
        "funf": 5,
        "sechs": 6,
        "sieben": 7,
        "acht": 8,
        "neun": 9,
        "zehn": 10,
        "uno": 1,
        "dos": 2,
        "tres": 3,
        "cuatro": 4,
        "cinco": 5,
        "seis": 6,
        "siete": 7,
        "ocho": 8,
        "nueve": 9,
        "diez": 10,
        "un": 1,
        "deux": 2,
        "trois": 3,
        "quatre": 4,
        "cinq": 5,
        "six": 6,
        "sept": 7,
        "huit": 8,
        "neuf": 9,
        "dix": 10,
    }

    for word, value in number_words.items():
        if marker_in_text(word, body):
            return GroupSizeSlot(value=value, raw=word)

    return GroupSizeSlot(value=None, raw="")


def extract_special_needs(text: str) -> SpecialNeedsSlot:
    body = normalize(text)
    markers = [
        "wheelchair",
        "accessibility",
        "allergy",
        "allergies",
        "children",
        "kids",
        "rollstuhl",
        "allergie",
        "niños",
        "ninos",
        "alergia",
        "fauteuil roulant",
        "allergie",
        "enfants",
    ]

    for marker in markers:
        if marker in body:
            return SpecialNeedsSlot(value=marker, raw=marker)

    return SpecialNeedsSlot(value=None, raw="")


def find_missing_fields(intent: Intent, slots: Slots) -> list[str]:
    required_by_intent = {
        "booking": ["date", "groupSize"],
        "availability": ["date"],
        "price": ["groupSize"],
        "directions": [],
        "what_to_bring": [],
        "other": [],
    }
    missing = []

    for field_name in required_by_intent[intent]:
        if field_name == "date" and not slots.date.value:
            missing.append("date")
        if field_name == "groupSize" and slots.groupSize.value is None:
            missing.append("groupSize")

    if slots.date.ambiguous and "date" not in missing:
        missing.append("date")

    return missing


def find_uncertain_fields(
    lang_confidence: float,
    intent: Intent,
    intent_confidence: float,
    slots: Slots,
    missing: list[str],
) -> list[str]:
    uncertain = list(missing)

    if lang_confidence < LOW_CONFIDENCE_THRESHOLD:
        uncertain.append("language")
    if intent == "other" or intent_confidence < LOW_CONFIDENCE_THRESHOLD:
        uncertain.append("intent")
    if slots.date.ambiguous and "date" not in uncertain:
        uncertain.append("date")

    return sorted(set(uncertain))


def build_summary_for_operator(
    intent: Intent,
    slots: Slots,
    missing: list[str],
    uncertain_fields: list[str],
) -> str:
    if intent == "other":
        return "I am not sure what this visitor needs. Ask a person to review the message."

    intent_labels = {
        "price": "The visitor is asking about the tour price.",
        "availability": "The visitor is asking if a tour time is available.",
        "booking": "The visitor wants to book a farm tour.",
        "directions": "The visitor needs directions to the farm.",
        "what_to_bring": "The visitor is asking what to bring or wear.",
    }
    details = []

    if slots.date.value:
        details.append(f"date: {slots.date.value}")
    elif slots.date.raw:
        details.append(f"unclear date: {slots.date.raw}")

    if slots.groupSize.value is not None:
        details.append(f"group size: {slots.groupSize.value}")

    if slots.specialNeeds.value:
        details.append(f"special note: {slots.specialNeeds.value}")

    summary = intent_labels.get(intent, "The visitor sent a message.")
    if details:
        summary = f"{summary} Details found: {', '.join(details)}."
    if missing:
        summary = f"{summary} Missing: {', '.join(missing)}."
    if uncertain_fields:
        summary = f"{summary} Check: {', '.join(uncertain_fields)}."

    return summary


def get_status(lang_confidence: float, intent: Intent, intent_confidence: float) -> Literal["ok", "needs_person"]:
    if lang_confidence < LOW_CONFIDENCE_THRESHOLD:
        return "needs_person"
    if intent == "other" or intent_confidence < LOW_CONFIDENCE_THRESHOLD:
        return "needs_person"
    return "ok"


def build_draft(
    intent: Intent,
    detected_lang: str,
    slots: Slots,
    missing: list[str],
) -> Draft:
    templates = load_templates()
    template_intent = f"{intent}_missing" if missing else intent
    template = next(
        (
            item
            for item in templates
            if item["intent"] == template_intent
        ),
        None,
    )
    if template is None:
        template = next(item for item in templates if item["intent"] == "fallback")

    language = detected_lang if detected_lang in SUPPORTED_TOURIST_LANGS else "en"
    tourist_text = fill_template(template["text"].get(language, template["text"]["en"]), slots)
    noor_text = fill_template(template["text"].get(LOCAL_LANG, template["text"]["en"]), slots)
    audio = template.get("audio", {}).get(LOCAL_LANG)

    return Draft(
        templateId=template["id"],
        touristText=tourist_text,
        localText=noor_text,
        noorText=noor_text,
        noorAudioUrl=audio,
    )


def fill_template(template_text: str, slots: Slots) -> str:
    replacements = {
        "date": slots.date.value or slots.date.raw or "the date",
        "groupSize": str(slots.groupSize.value) if slots.groupSize.value is not None else "your group",
        "specialNeeds": slots.specialNeeds.value or "any special needs",
    }
    filled = template_text
    for key, value in replacements.items():
        filled = filled.replace("{" + key + "}", value)
    return filled


def build_review_analysis(reviews: list[str]) -> ReviewAnalysisResult:
    combined = normalize(" ".join(reviews))
    theme_markers = {
        "coffee tasting": ["coffee", "tasting", "beans", "roast", "cafe", "kaffee"],
        "hospitality": ["kind", "friendly", "welcome", "host", "operator", "authentic"],
        "directions": ["hard to find", "lost", "directions", "address", "sign", "road"],
        "pricing": ["price", "cost", "expensive", "cheap", "value"],
        "booking": ["book", "booking", "reserve", "confirm", "message"],
        "comfort": ["shade", "water", "hot", "shoes", "walk", "tired"],
    }
    pain_markers = {
        "hard to find the farm": ["hard to find", "lost", "directions", "address", "sign"],
        "unclear pricing": ["price", "cost", "expensive"],
        "visitors need preparation info": ["hot", "water", "shoes", "walk", "tired"],
        "booking confirmation could be clearer": ["booking", "confirm", "message"],
    }

    scored_themes = []
    evidence = []
    for theme, markers in theme_markers.items():
        matches = [marker for marker in markers if marker in combined]
        if matches:
            scored_themes.append((theme, len(matches)))
            evidence.append(ReviewEvidence(theme=theme, matches=matches[:4]))

    scored_themes.sort(key=lambda item: item[1], reverse=True)
    top_themes = [theme for theme, _score in scored_themes[:3]]

    pain_points = []
    for pain_point, markers in pain_markers.items():
        if any(marker in combined for marker in markers):
            pain_points.append(pain_point)

    recommended_action = choose_review_action(top_themes, pain_points)
    confidence = 0.42 if not top_themes else min(0.62 + (len(top_themes) * 0.1), 0.9)
    status = "ok" if top_themes else "needs_person"

    return ReviewAnalysisResult(
        topThemes=top_themes,
        visitorPainPoints=pain_points,
        recommendedAction=recommended_action,
        confidence=round(confidence, 2),
        evidence=evidence,
        status=status,
    )


def choose_review_action(top_themes: list[str], pain_points: list[str]) -> str:
    if "hard to find the farm" in pain_points:
        return "Send clearer directions before each visit and add a landmark-based meeting point."
    if "unclear pricing" in pain_points:
        return "Send the price and what is included before the visitor confirms."
    if "visitors need preparation info" in pain_points:
        return "Add a short what-to-bring message with shoes, water, sun protection, and timing."
    if "coffee tasting" in top_themes:
        return "Promote the coffee tasting as the main highlight in future replies."
    if "hospitality" in top_themes:
        return "Use the personal host experience as a selling point in follow-up messages."
    return "Ask a person to review these comments before changing the tour offer."


if FRONTEND_DIST.exists():
    app.mount("/", StaticFiles(directory=FRONTEND_DIST, html=True), name="frontend")
