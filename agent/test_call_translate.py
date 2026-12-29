"""Unit checks for language routing used by the live call translator."""

from call_translate import (
    normalize_lang,
    target_languages_for,
    translated_track_name,
)


def test_normalize_lang() -> None:
    assert normalize_lang("EN-US") == "en"
    assert normalize_lang("es-MX") == "es"
    assert normalize_lang("spanish") is None
    assert normalize_lang("") is None


def test_target_languages_for_two_person_call() -> None:
    assert target_languages_for("es", {"en"}) == {"en"}
    assert target_languages_for("en", {"es"}) == {"es"}
    assert target_languages_for("en", {"en"}) == set()


def test_translated_track_name() -> None:
    assert translated_track_name("TR_abc", "en") == "TR_abc-en"
    assert translated_track_name("TR_abc", "es") == "TR_abc-es"
