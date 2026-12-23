"""Asking Google Gemini for a JSON answer.

Uses the Interactions API: https://aistudio.google.com/docs/interactions-overview
"""

import logging

import httpx
from pydantic import BaseModel, ValidationError

from app.config import get_settings

logger = logging.getLogger(__name__)

TIMEOUT_SECONDS = 50


class GeminiError(Exception):
    """No usable answer: no key, over the free limit, down, or not the JSON we asked for."""


def ask[T: BaseModel](instructions: str, question: str, answer_type: type[T]) -> T:
    """Send one question and get an `answer_type` back. Raises GeminiError on any problem."""
    settings = get_settings()
    if not settings.gemini_api_key:
        raise GeminiError("no API key is set")
    try:
        response = httpx.post(
            settings.gemini_url,
            # In a header, never in the address: addresses end up in logs.
            headers={"x-goog-api-key": settings.gemini_api_key},
            json={
                "model": settings.gemini_model,
                "system_instruction": instructions,
                "input": question,
                "store": False,  # Google shouldn't keep a copy for later retrieval
                "response_format": {
                    "type": "text",
                    "mime_type": "application/json",
                    "schema": answer_type.model_json_schema(),
                },
            },
            timeout=TIMEOUT_SECONDS,
        )
    except httpx.HTTPError as exc:
        raise GeminiError(f"could not reach it ({exc.__class__.__name__})") from exc
    if response.status_code == 429:
        raise GeminiError("over the usage limit")
    if response.is_error:
        raise GeminiError(f"it answered with status {response.status_code}")
    try:
        return answer_type.model_validate_json(_output_text(response.json()))
    except (ValidationError, ValueError, KeyError, TypeError, AttributeError) as exc:
        raise GeminiError("the answer wasn't in the expected format") from exc


def _output_text(interaction: dict) -> str:
    """The model's answer, without its thinking steps."""
    return "".join(
        part["text"]
        for step in interaction["steps"]
        if step["type"] == "model_output"
        for part in step.get("content", [])
        if part["type"] == "text"
    )
