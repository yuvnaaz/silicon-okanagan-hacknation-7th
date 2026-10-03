from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Literal

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator

BASE_DIR = Path(__file__).resolve().parent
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
    description="Offline-safe backend contract for Noor's tourism Guest Book prototype.",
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
        examples=["Hi Noor, can we book a coffee farm tour tomorrow for 3 people?"],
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
    summaryForNoor: str
    status: Literal["ok", "needs_person"]
    draft: Draft | None


@app.get("/health")
async def health_check():
    return {"status": "ok", "service": "guest-book-api"}


@app.get("/")
async def root():
    return {
        "message": "Guest Book backend is running",
        "endpoints": ["/health", "/api/analyze", "/api/demo-messages"],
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
        summaryForNoor=build_summary_for_noor(intent, slots, missing, uncertain_fields),
        status=status,
        draft=draft,
    )


@app.get("/api/demo-messages")
async def demo_messages():
    with TESTSET_PATH.open("r", encoding="utf-8") as testset_file:
        return {"messages": json.load(testset_file)}


def load_templates() -> list[dict]:
    with TEMPLATES_PATH.open("r", encoding="utf-8") as template_file:
        return json.load(template_file)


def normalize(text: str) -> str:
    return text.casefold()


def detect_language(text: str) -> tuple[str, float]:
    body = normalize(text)
    language_markers = {
        "de": [
            "hallo",
            "morgen",
            "danke",
            "preis",
            "personen",
            "buchen",
            "besuchen",
            "wegbeschreibung",
            "bauernhof",
            "kaffee",
        ],
        "es": [
            "hola",
            "mañana",
            "manana",
            "gracias",
            "precio",
            "personas",
            "reservar",
            "visitar",
            "dirección",
            "direccion",
            "granja",
            "café",
        ],
        "fr": [
            "bonjour",
            "demain",
            "merci",
            "prix",
            "personnes",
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
            "price",
            "people",
            "book",
            "visit",
            "directions",
            "farm",
            "coffee",
        ],
    }
    scores = {
        lang: sum(1 for marker in markers if marker in body)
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
            "pay",
            "fee",
            "preis",
            "kosten",
            "kostet",
            "cuánto",
            "cuanto",
            "precio",
            "cuesta",
            "prix",
            "combien",
            "coute",
            "coûte",
        ],
        "availability": [
            "available",
            "open",
            "space",
            "free",
            "availability",
            "verfügbar",
            "verfugbar",
            "frei",
            "disponible",
            "ouvert",
            "place",
        ],
        "booking": [
            "book",
            "booking",
            "reserve",
            "reservation",
            "visit",
            "tour",
            "come",
            "buchen",
            "reservieren",
            "besuchen",
            "visitar",
            "reservar",
            "réserver",
            "reserver",
            "visiter",
        ],
        "directions": [
            "direction",
            "directions",
            "where",
            "address",
            "find",
            "route",
            "wegbeschreibung",
            "adresse",
            "finden",
            "dirección",
            "direccion",
            "llegar",
            "llegamos",
            "itinéraire",
            "itineraire",
            "adresse",
        ],
        "what_to_bring": [
            "bring",
            "wear",
            "shoes",
            "clothes",
            "mitbringen",
            "tragen",
            "zapatos",
            "ropa",
            "apporter",
            "porter",
            "chaussures",
        ],
    }
    scores = {
        intent: sum(1 for marker in markers if marker in body)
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
    date_patterns = [
        r"\b\d{4}-\d{2}-\d{2}\b",
        r"\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b",
        r"\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}\b",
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
    digit_match = re.search(
        r"\b(?:for|für|fur|para|pour)?\s*(\d{1,2})\s*(?:people|persons|guests|visitors|personas|personnes|personen)\b",
        body,
    )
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
        if re.search(rf"\b{re.escape(word)}\b", body):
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


def build_summary_for_noor(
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
            if item["intent"] == template_intent and item["id"].startswith(f"{intent}-")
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
