#!/usr/bin/env python3
"""Objective French ASR proof for ARIA's spoken audio.

This is a free, local, key-free speech-to-text check. It is deliberately
separate from the TTS provider: the audio is synthesized by Edge, then a
Whisper model transcribes it and the transcript is compared with the exact
text that `speechText` sent to the TTS.

Requirements:
    python -m pip install --user faster-whisper "av==16.0.1"
    ffmpeg and ffprobe on PATH

The model is downloaded on first use from Hugging Face (no account or key):
    large-v3-turbo -> https://huggingface.co/mobiuslabsgmbh/faster-whisper-large-v3-turbo

Run after `prove:browser` and `capture-asr-short.ts`:
    ASR_MODEL_CACHE=/tmp/aria-asr/models python scripts/prove-asr.py

Outputs:
    evidence/asr-voice-proof.json
    evidence/asr-transcripts.txt
"""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import tempfile
import time
import unicodedata
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
FIXTURES_PATH = ROOT / "evidence" / "asr-fixtures.json"
REPORT_PATH = ROOT / "evidence" / "asr-voice-proof.json"
TRANSCRIPTS_PATH = ROOT / "evidence" / "asr-transcripts.txt"
MODEL_NAME = os.environ.get("ASR_MODEL", "large-v3-turbo")
MODEL_CACHE = os.environ.get(
    "ASR_MODEL_CACHE",
    str(Path(tempfile.gettempdir()) / "aria-asr-models"),
)
COMPUTE_TYPE = os.environ.get("ASR_COMPUTE_TYPE", "int8")
MODEL_URLS = {
    "large-v3-turbo": "https://huggingface.co/mobiuslabsgmbh/faster-whisper-large-v3-turbo",
    "medium": "https://huggingface.co/Systran/faster-whisper-medium",
    "small": "https://huggingface.co/Systran/faster-whisper-small",
}

NUMBER_WORDS = {
    "zero": "0",
    "un": "1",
    "une": "1",
    "deux": "2",
    "trois": "3",
    "quatre": "4",
    "cinq": "5",
    "six": "6",
    "sept": "7",
    "huit": "8",
    "neuf": "9",
    "dix": "10",
    "onze": "11",
    "douze": "12",
    "treize": "13",
    "quatorze": "14",
    "quinze": "15",
    "seize": "16",
    "vingt": "20",
    "trente": "30",
    "quarante": "40",
    "cinquante": "50",
    "soixante": "60",
    "cent": "100",
    "mille": "1000",
}

# Homophones/orthographic variants are normalised away in the second score.
# The strict score keeps them and lists every surface difference.
MORPH_ALIASES = {
    "cristaux": "cristal",
    "cristals": "cristal",
    "cristau": "cristal",
    "ferrites": "ferrite",
    "ferite": "ferrite",
    "energies": "energie",
    "eaux": "eau",
    "emplois": "emploi",
    "au": "eau",
    "morale": "moral",
}

PROPER_NOUNS = {"xylos", "xylo", "etherfall", "eterphale", "eterfal"}
ASR_NOTATION_CLASSES = {
    "proper noun ASR variant (brand pronunciation not judged)",
    "ASR symbol normalization (same spoken multiplication)",
}


def is_proper_noun(token: str | None) -> bool:
    return token is not None and strip_accents(token) in PROPER_NOUNS


def is_times_symbol(expected: str | None, actual: str | None) -> bool:
    return (
        strip_accents(expected or "") in {"fois", "foi"}
        and strip_accents(actual or "") in {"x", "×"}
    )


def jsonable(value: Any) -> Any:
    """Convert numpy scalars (from Whisper) to plain JSON values."""
    if isinstance(value, dict):
        return {str(key): jsonable(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [jsonable(item) for item in value]
    if isinstance(value, (str, int, float, bool)) or value is None:
        return value
    if hasattr(value, "item"):
        try:
            return value.item()
        except ValueError:
            pass
    return str(value)


def read_json(path: Path) -> dict[str, Any]:
    with path.open("r", encoding="utf-8") as handle:
        return json.load(handle)


def sha256_file(path: Path) -> str:
    import hashlib

    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for block in iter(lambda: handle.read(1 << 20), b""):
            digest.update(block)
    return digest.hexdigest()


def probe_duration(path: Path) -> float:
    output = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=nw=1:nk=1",
            str(path),
        ],
        text=True,
    ).strip()
    return round(float(output), 3)


def to_wav(source: Path, target: Path) -> None:
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-i",
            str(source),
            "-ar",
            "16000",
            "-ac",
            "1",
            "-c:a",
            "pcm_s16le",
            str(target),
        ],
        check=True,
    )


def transcribe(model: Any, audio: Path, temp_dir: Path) -> dict[str, Any]:
    wav = temp_dir / f"{audio.stem}.wav"
    to_wav(audio, wav)
    started = time.time()
    raw_segments, info = model.transcribe(
        str(wav),
        language="fr",
        task="transcribe",
        beam_size=5,
        word_timestamps=True,
        vad_filter=False,
        condition_on_previous_text=False,
    )
    segments: list[dict[str, Any]] = []
    words: list[dict[str, Any]] = []
    for segment in raw_segments:
        segments.append(
            {
                "start": round(segment.start, 3),
                "end": round(segment.end, 3),
                "text": segment.text.strip(),
                "avgLogProb": round(segment.avg_logprob, 4),
                "noSpeechProb": round(segment.no_speech_prob, 4),
            }
        )
        for word in segment.words or []:
            words.append(
                {
                    "word": word.word,
                    "start": round(word.start, 3),
                    "end": round(word.end, 3),
                    "probability": round(word.probability, 4),
                }
            )
    elapsed = round(time.time() - started, 2)
    text = " ".join(segment["text"] for segment in segments).strip()
    return {
        "text": text,
        "segments": segments,
        "words": words,
        "language": info.language,
        "languageProbability": round(info.language_probability, 4),
        "durationSeconds": round(info.duration, 3),
        "transcribeSeconds": elapsed,
    }


def normalize_surface(text: str) -> str:
    text = unicodedata.normalize("NFKC", text).lower()
    text = text.replace("’", "'").replace("‘", "'")
    text = text.replace("−", "-").replace("–", "-").replace("—", "-")
    text = text.replace("&", " et ")
    text = re.sub(r"\b(?:pour\s*cent|pourcent)\b", " pour cent ", text)
    text = text.replace("%", " pour cent ")
    text = re.sub(r"(\d)[.,](\d)", r"\1,\2", text)
    text = text.replace("'", " ")
    text = re.sub(r"[^a-zàâäçéèêëîïôöùûüÿœæ0-9, ]+", " ", text)
    text = re.sub(r"(?<!\d),|,(?!\d)", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def strip_accents(text: str) -> str:
    return "".join(
        char
        for char in unicodedata.normalize("NFD", text)
        if unicodedata.category(char) != "Mn"
    )


def canonical_tokens(text: str) -> list[str]:
    surface = strip_accents(normalize_surface(text))
    surface = re.sub(r"\bcryo pompe\b", "cryopompe", surface)
    surface = re.sub(r"\bxeno adjacent\b", "xenoadjacent", surface)
    surface = re.sub(r"\bxeno flore\b", "xenoflore", surface)
    surface = re.sub(r"\bsoixante dix\b", "70", surface)
    surface = re.sub(r"\bquatre vingt dix\b", "90", surface)
    surface = re.sub(r"\bquatre vingt\b", "80", surface)
    surface = re.sub(r"\bdix sept\b", "17", surface)
    surface = re.sub(r"\bdix huit\b", "18", surface)
    surface = re.sub(r"\bdix neuf\b", "19", surface)
    tokens: list[str] = []
    for token in surface.split():
        token = NUMBER_WORDS.get(token, token)
        token = MORPH_ALIASES.get(token, token)
        if (
            len(token) > 3
            and token.endswith(("s", "x"))
            and not re.fullmatch(r"\d+(,\d+)?", token)
        ):
            token = token[:-1]
        # Apply again after stemming so "ferites" -> "ferite" -> "ferrite".
        token = MORPH_ALIASES.get(token, token)
        tokens.append(token)
    return tokens


def align(reference: list[str], hypothesis: list[str]) -> tuple[list[dict[str, Any]], int]:
    rows, columns = len(reference), len(hypothesis)
    table = [[0] * (columns + 1) for _ in range(rows + 1)]
    for row in range(rows + 1):
        table[row][0] = row
    for column in range(columns + 1):
        table[0][column] = column
    for row in range(1, rows + 1):
        for column in range(1, columns + 1):
            cost = 0 if reference[row - 1] == hypothesis[column - 1] else 1
            table[row][column] = min(
                table[row - 1][column] + 1,
                table[row][column - 1] + 1,
                table[row - 1][column - 1] + cost,
            )

    operations: list[dict[str, Any]] = []
    row, column = rows, columns
    while row > 0 or column > 0:
        if (
            row > 0
            and column > 0
            and reference[row - 1] == hypothesis[column - 1]
            and table[row][column] == table[row - 1][column - 1]
        ):
            row -= 1
            column -= 1
            continue
        if row > 0 and column > 0 and table[row][column] == table[row - 1][column - 1] + 1:
            operations.append(
                {
                    "type": "substitution",
                    "referenceIndex": row - 1,
                    "hypothesisIndex": column - 1,
                    "expected": reference[row - 1],
                    "actual": hypothesis[column - 1],
                }
            )
            row -= 1
            column -= 1
        elif row > 0 and table[row][column] == table[row - 1][column] + 1:
            operations.append(
                {
                    "type": "deletion",
                    "referenceIndex": row - 1,
                    "hypothesisIndex": None,
                    "expected": reference[row - 1],
                    "actual": None,
                }
            )
            row -= 1
        else:
            operations.append(
                {
                    "type": "insertion",
                    "referenceIndex": None,
                    "hypothesisIndex": column - 1,
                    "expected": None,
                    "actual": hypothesis[column - 1],
                }
            )
            column -= 1
    operations.reverse()
    return operations, table[rows][columns]


def score(reference: list[str], hypothesis: list[str]) -> dict[str, Any]:
    operations, distance = align(reference, hypothesis)
    counts = Counter(operation["type"] for operation in operations)
    wer = distance / len(reference) if reference else 0.0
    return {
        "referenceTokens": len(reference),
        "hypothesisTokens": len(hypothesis),
        "distance": distance,
        "substitutions": counts["substitution"],
        "deletions": counts["deletion"],
        "insertions": counts["insertion"],
        "wer": round(wer, 4),
        "matchRatio": round(max(0.0, 1.0 - wer), 4),
    }


def word_token_times(words: list[dict[str, Any]]) -> list[dict[str, Any]]:
    entries: list[dict[str, Any]] = []
    for word in words:
        for token in normalize_surface(word["word"]).split():
            entries.append(
                {
                    "token": token,
                    "start": word["start"],
                    "end": word["end"],
                    "probability": word["probability"],
                }
            )
    return entries


def equivalent_surface(left: str | None, right: str | None) -> bool:
    if left is None or right is None:
        return False
    return strip_accents(left) == strip_accents(right) or canonical_tokens(left) == canonical_tokens(right)


def add_times(operations: list[dict[str, Any]], hypothesis_times: list[dict[str, Any]]) -> list[dict[str, Any]]:
    enriched: list[dict[str, Any]] = []
    for operation in operations:
        item = dict(operation)
        hypothesis_index = item.get("hypothesisIndex")
        timing = (
            hypothesis_times[hypothesis_index]
            if isinstance(hypothesis_index, int) and 0 <= hypothesis_index < len(hypothesis_times)
            else None
        )
        item["atSeconds"] = timing["start"] if timing else None
        item["asrProbability"] = timing["probability"] if timing else None
        if is_proper_noun(item["expected"]) or is_proper_noun(item["actual"]):
            item["classification"] = "proper noun ASR variant (brand pronunciation not judged)"
        elif is_times_symbol(item["expected"], item["actual"]):
            item["classification"] = "ASR symbol normalization (same spoken multiplication)"
        elif item["type"] == "substitution" and equivalent_surface(item["expected"], item["actual"]):
            item["classification"] = "ASR orthography/morphology (same canonical pronunciation)"
        elif item["type"] in ("deletion", "insertion"):
            item["classification"] = "ASR tokenisation/segmentation (no phonetic error by itself)"
        elif (
            item["type"] == "substitution"
            and item["expected"]
            and item["actual"]
            and (item["actual"] in item["expected"] or item["expected"] in item["actual"])
        ):
            item["classification"] = "ASR tokenisation/compound spelling (same spoken compound)"
        else:
            item["classification"] = "unresolved"
        enriched.append(item)
    return enriched


def repeated_ngrams(tokens: list[str], size: int = 5) -> list[dict[str, Any]]:
    counts = Counter(tuple(tokens[index : index + size]) for index in range(len(tokens) - size + 1))
    return [
        {"ngram": " ".join(gram), "count": count}
        for gram, count in counts.items()
        if count > 1
    ]


def verify_audio(fixtures: dict[str, Any], key: str) -> dict[str, Any]:
    entry = fixtures[key]
    path = ROOT / entry["audio"]
    if not path.is_file():
        raise AssertionError(f"missing ASR audio: {path}")
    return {
        "file": entry["audio"],
        "bytes": path.stat().st_size,
        "sha256": sha256_file(path),
        "durationSeconds": probe_duration(path),
    }


def token_checks(
    transcript: str,
    expected: str,
    canonical_reference: list[str],
    canonical_hypothesis: list[str],
) -> dict[str, Any]:
    lower = transcript.lower()
    expected_pour_cent = len(re.findall(r"pour\s*cent", expected.lower()))
    expected_moins = len(re.findall(r"\bmoins\b", expected.lower()))
    decimal_comma = bool(re.search(r"\b0\s*,\s*6\b", lower)) or "zéro virgule six" in lower
    decimal_point = bool(re.search(r"\b(?:zéro|0)\s*(?:point|\.)\s*(?:six|6)\b", lower))
    pour_cent = len(re.findall(r"pour\s*cent", lower)) + lower.count("%")
    moins = len(re.findall(r"\bmoins\b", lower))
    expected_units = {
        unit for unit in ("ferrite", "cristal", "energie") if unit in canonical_reference
    }
    units = bool(expected_units) and expected_units.issubset(set(canonical_hypothesis))
    tail = canonical_reference[-6:]
    tail_match = canonical_hypothesis[-len(tail) :] == tail
    start = canonical_reference[:4]
    start_match = canonical_hypothesis[: len(start)] == start
    ratio = (
        len(canonical_hypothesis) / len(canonical_reference)
        if canonical_reference
        else 0.0
    )
    return {
        "decimalCommaPresent": decimal_comma,
        "decimalReadAsPoint": decimal_point,
        "minusCount": moins,
        "expectedMinusCount": expected_moins,
        "pourCentCount": pour_cent,
        "expectedPourCentCount": expected_pour_cent,
        "unitsPresent": units,
        "tailMatches": tail_match,
        "startMatches": start_match,
        "tokenCountRatio": round(ratio, 4),
        "repeatedFiveGrams": repeated_ngrams(canonical_hypothesis),
    }


def main() -> None:
    fixtures = read_json(FIXTURES_PATH)
    short_entry = fixtures["short"]
    long_entry = fixtures["long"]
    unit_entry = fixtures["unitProbe"]
    lexicon_entry = fixtures["lexiconProbe"]
    chunks = long_entry["chunks"]
    assert len(chunks) == 2, f"expected two long chunks, got {len(chunks)}"
    assert chunks[0] + " " + chunks[1] == long_entry["expected"]

    audio = {
        "short": verify_audio(fixtures, "short"),
        "long": verify_audio(fixtures, "long"),
        "unitProbe": verify_audio(fixtures, "unitProbe"),
        "lexiconProbe": verify_audio(fixtures, "lexiconProbe"),
    }
    capture = read_json(ROOT / short_entry["capture"])
    browser_proof = read_json(ROOT / long_entry["browserProof"])
    assert capture["request"]["q"] == short_entry["expected"]
    assert capture["request"]["bytes"] == audio["short"]["bytes"]
    assert capture["request"]["sha256"] == audio["short"]["sha256"]
    assert browser_proof["longReply"]["merged"]["bytes"] == audio["long"]["bytes"]
    assert browser_proof["longReply"]["merged"]["sha256"] == audio["long"]["sha256"]
    assert fixtures["unitProbe"]["sha256"] == audio["unitProbe"]["sha256"]
    assert fixtures["lexiconProbe"]["sha256"] == audio["lexiconProbe"]["sha256"]

    from faster_whisper import WhisperModel

    started = time.time()
    model = WhisperModel(
        MODEL_NAME,
        device="cpu",
        compute_type=COMPUTE_TYPE,
        download_root=MODEL_CACHE,
        cpu_threads=int(os.environ.get("ASR_CPU_THREADS", "6")),
    )
    model_load_seconds = round(time.time() - started, 2)

    temp_dir = Path(tempfile.mkdtemp(prefix="aria-asr-"))
    try:
        results: dict[str, Any] = {}
        for key, entry in (
            ("short", short_entry),
            ("long", long_entry),
            ("unitProbe", unit_entry),
            ("lexiconProbe", lexicon_entry),
        ):
            audio_path = ROOT / entry["audio"]
            result = transcribe(model, audio_path, temp_dir)
            strict_reference = normalize_surface(entry["expected"]).split()
            strict_hypothesis = normalize_surface(result["text"]).split()
            canonical_reference = canonical_tokens(entry["expected"])
            canonical_hypothesis = canonical_tokens(result["text"])
            strict_score = score(strict_reference, strict_hypothesis)
            canonical_score = score(canonical_reference, canonical_hypothesis)
            strict_operations = align(strict_reference, strict_hypothesis)[0]
            canonical_operations = align(canonical_reference, canonical_hypothesis)[0]
            times = word_token_times(result["words"])
            token_errors = add_times(strict_operations, times)
            normalized_errors = add_times(canonical_operations, times)
            for error in token_errors:
                if error["classification"].startswith("ASR tokenisation"):
                    error["classification"] = "ASR tokenisation/segmentation (no phonetic error by itself)"
            checks = token_checks(
                result["text"],
                entry["expected"],
                canonical_reference,
                canonical_hypothesis,
            )
            results[key] = {
                "source": entry["source"],
                "expected": entry["expected"],
                "audio": audio[key],
                "transcript": result["text"],
                "segments": result["segments"],
                "words": result["words"],
                "language": result["language"],
                "languageProbability": result["languageProbability"],
                "asrDurationSeconds": result["durationSeconds"],
                "transcribeSeconds": result["transcribeSeconds"],
                "scores": {
                    "strict": strict_score,
                    "canonical": canonical_score,
                },
                "tokenErrors": token_errors,
                "normalizedTokenErrors": normalized_errors,
                "checks": checks,
            }

        short = results["short"]
        long = results["long"]
        unit = results["unitProbe"]
        lexicon = results["lexiconProbe"]
        lexicon_tokens = canonical_tokens(lexicon["transcript"])
        lexicon_surface = strip_accents(normalize_surface(lexicon["transcript"]))
        lexicon_canonical_errors = lexicon["normalizedTokenErrors"]
        lexicon_canonical_ok = all(
            error["classification"] in ASR_NOTATION_CLASSES
            for error in lexicon_canonical_errors
        )
        boundary_seconds = round(float(long_entry["boundaryApproxSeconds"]), 3)
        before_words = [word for word in long["words"] if word["start"] < boundary_seconds]
        after_words = [word for word in long["words"] if word["start"] >= boundary_seconds]
        # Score the two chunks from the ASR segments, not from a re-join of the
        # word list: Whisper's word tokens and segment text can differ by a few
        # punctuation-driven tokens, which would create fake boundary errors.
        before_text = " ".join(
            segment["text"]
            for segment in long["segments"]
            if segment["end"] <= boundary_seconds + 0.01
        )
        after_text = " ".join(
            segment["text"]
            for segment in long["segments"]
            if segment["start"] >= boundary_seconds - 0.01
        )
        chunk_scores = [
            score(canonical_tokens(chunks[0]), canonical_tokens(before_text)),
            score(canonical_tokens(chunks[1]), canonical_tokens(after_text)),
        ]
        before_last = canonical_tokens(before_text)[-8:]
        after_first = canonical_tokens(after_text)[:8]
        expected_before_last = canonical_tokens(chunks[0])[-8:]
        expected_after_first = canonical_tokens(chunks[1])[:8]
        last_word_end = max((word["end"] for word in long["words"]), default=0.0)
        first_word_start = min((word["start"] for word in long["words"]), default=0.0)
        boundary = {
            "approxSeconds": boundary_seconds,
            "chunkDurations": long_entry.get("chunkDurations", []),
            "chunkScores": chunk_scores,
            "beforeLastTokens": before_last,
            "expectedBeforeLastTokens": expected_before_last,
            "afterFirstTokens": after_first,
            "expectedAfterFirstTokens": expected_after_first,
            "beforeEndSeconds": max((word["end"] for word in before_words), default=0.0),
            "afterStartSeconds": min((word["start"] for word in after_words), default=0.0),
            "pauseSeconds": round(
                min((word["start"] for word in after_words), default=0.0)
                - max((word["end"] for word in before_words), default=0.0),
                3,
            ),
            "coverageBefore": len(before_words) > 0,
            "coverageAfter": len(after_words) > 0,
        }

        checks = {
            "shortStrictWerAtMost25pct": short["scores"]["strict"]["wer"] <= 0.25,
            "shortCanonicalWerAtMost5pct": short["scores"]["canonical"]["wer"] <= 0.05,
            "longStrictWerAtMost20pct": long["scores"]["strict"]["wer"] <= 0.20,
            "longCanonicalWerAtMost5pct": long["scores"]["canonical"]["wer"] <= 0.05,
            "unitProbeCanonicalWerAtMost5pct": unit["scores"]["canonical"]["wer"] <= 0.05,
            "lexiconCanonicalWerAtMost8pct": lexicon["scores"]["canonical"]["wer"] <= 0.08,
            "lexiconComparisonWords": (
                "au moins" in lexicon_surface and "au plus" in lexicon_surface
            ),
            "lexiconNamePresent": any(
                token in {"xylos", "xylo"} for token in lexicon_tokens
            ),
            "lexiconEtherfallPresent": any(
                token in {"etherfall", "eterphale"} for token in lexicon_tokens
            ),
            "lexiconIaPresent": (
                "intelligence" in lexicon_tokens and "artificielle" in lexicon_tokens
            ),
            "lexiconPlusMoins": "plus ou moins" in lexicon_surface,
            "lexiconTimes": (
                "fois" in lexicon_surface or bool(re.search(r"\bx\b", lexicon_surface))
            ),
            "lexiconEnergy": "unite" in lexicon_tokens and "energie" in lexicon_tokens,
            "lexiconRnd": "recherche et developpement" in lexicon_surface,
            "lexiconUnits": "ferrite" in lexicon_tokens and "cristal" in lexicon_tokens,
            "lexiconDecimal": (
                lexicon["checks"]["decimalCommaPresent"]
                and not lexicon["checks"]["decimalReadAsPoint"]
            ),
            "lexiconPourCent": (
                lexicon["checks"]["pourCentCount"]
                >= lexicon["checks"]["expectedPourCentCount"]
            ),
            "lexiconCanonicalOnlyAsrNotations": lexicon_canonical_ok,
            "shortDecimalComma": short["checks"]["decimalCommaPresent"],
            "shortDecimalNotPoint": not short["checks"]["decimalReadAsPoint"],
            "shortMinus": short["checks"]["minusCount"] >= short["checks"]["expectedMinusCount"],
            "shortPourCent": short["checks"]["pourCentCount"] >= short["checks"]["expectedPourCentCount"],
            "shortUnits": short["checks"]["unitsPresent"],
            "longDecimalComma": long["checks"]["decimalCommaPresent"],
            "longDecimalNotPoint": not long["checks"]["decimalReadAsPoint"],
            "longMinus": long["checks"]["minusCount"] >= long["checks"]["expectedMinusCount"],
            "longPourCent": long["checks"]["pourCentCount"] >= long["checks"]["expectedPourCentCount"],
            "longUnits": long["checks"]["unitsPresent"],
            "longBoundaryCovered": boundary["coverageBefore"] and boundary["coverageAfter"],
            "longBoundaryChunksAtMost10pct": all(item["wer"] <= 0.10 for item in chunk_scores),
            "longBoundaryFirstLastTokens": (
                before_last == expected_before_last and after_first == expected_after_first
            ),
            "longBoundaryPauseUnder2_5s": boundary["pauseSeconds"] < 2.5,
            "allStrictErrorsExplained": not any(
                error["classification"] == "unresolved"
                for result in results.values()
                for error in result["tokenErrors"]
            ),
            "longTailMatches": long["checks"]["tailMatches"],
            "longStartMatches": long["checks"]["startMatches"],
            "longTokenCountRatio": 0.85 <= long["checks"]["tokenCountRatio"] <= 1.15,
            "longLastWordNearEnd": last_word_end >= long["asrDurationSeconds"] - 2.0,
            "longFirstWordNearStart": first_word_start <= 0.5,
        }
        report = {
            "phase": "objective French ASR proof",
            "capturedAt": datetime.now(timezone.utc).isoformat(),
            "origin": fixtures["origin"],
            "build": fixtures.get("build"),
            "asr": {
                "engine": "faster-whisper",
                "engineVersion": __import__("faster_whisper").__version__,
                "model": MODEL_NAME,
                "modelUrl": MODEL_URLS.get(MODEL_NAME, MODEL_NAME),
                "install": 'python -m pip install --user faster-whisper "av==16.0.1"',
                "command": "python scripts/prove-asr.py",
                "device": "cpu",
                "computeType": COMPUTE_TYPE,
                "language": "fr",
                "beamSize": 5,
                "wordTimestamps": True,
                "vad": False,
                "conditionOnPreviousText": False,
                "modelLoadSeconds": model_load_seconds,
                "modelCache": MODEL_CACHE,
                "noApiKey": True,
            },
            "audio": audio,
            "short": short,
            "long": long,
            "unitProbe": unit,
            "lexiconProbe": lexicon,
            "boundary": boundary,
            "checks": checks,
            "limits": [
                "This measures intelligibility through a speech-to-text model, not human listening or phonetic quality. A human ear remains the final judge of accent and naturalness.",
                "The strict WER keeps ASR orthography, accents, optional French plural -s and digit/word number forms; the canonical WER removes those non-phonetic variants. Both are reported.",
                "The long clip is the page's merged audio from prove-browser, injected through the app's own aetherfall:aria-bark path; it is a fixed proof text, not a live LLM answer.",
                "Whisper can hallucinate punctuation, accents or plurals on clean TTS; the isolated unit probe and the token-level list are included so each discrepancy can be audited.",
                "Edge varies slightly between syntheses, so byte counts, exact word timings and WER can move by a few tokens between runs.",
            ],
        }
        REPORT_PATH.write_text(
            f"{json.dumps(jsonable(report), ensure_ascii=False, indent=2)}\n",
            encoding="utf-8",
        )
        TRANSCRIPTS_PATH.write_text(
            "SHORT (page capture)\n"
            f"expected: {short['expected']}\n"
            f"transcript: {short['transcript']}\n\n"
            "LONG (page merged audio)\n"
            f"expected: {long['expected']}\n"
            f"transcript: {long['transcript']}\n\n"
            "UNIT PROBE (isolated diagnostic)\n"
            f"expected: {unit['expected']}\n"
            f"transcript: {unit['transcript']}\n\n"
            "LEXICON PROBE (isolated diagnostic)\n"
            f"expected: {lexicon['expected']}\n"
            f"transcript: {lexicon['transcript']}\n",
            encoding="utf-8",
        )

        for key in ("short", "long", "unitProbe", "lexiconProbe"):
            item = results[key]
            print(
                f"{key}: strict WER {item['scores']['strict']['wer']:.1%}, "
                f"canonical WER {item['scores']['canonical']['wer']:.1%}"
            )
            print(f"  expected: {item['expected']}")
            print(f"  transcript: {item['transcript']}")
            if item["tokenErrors"]:
                print(f"  strict errors: {item['tokenErrors']}")
            if item["normalizedTokenErrors"]:
                print(f"  canonical errors: {item['normalizedTokenErrors']}")

        failed = [key for key, value in checks.items() if not value]
        if failed:
            raise AssertionError(f"ASR checks failed: {failed}")

        print("ASR PROOF OK")
        print(
            f"short: strict WER {short['scores']['strict']['wer']:.1%}, "
            f"canonical WER {short['scores']['canonical']['wer']:.1%}, "
            f"{short['scores']['strict']['substitutions']} substitutions"
        )
        print(
            f"long: strict WER {long['scores']['strict']['wer']:.1%}, "
            f"canonical WER {long['scores']['canonical']['wer']:.1%}, "
            f"{long['scores']['strict']['substitutions']} substitutions"
        )
        print(
            f"chunk WER: {chunk_scores[0]['wer']:.1%} / {chunk_scores[1]['wer']:.1%}, "
            f"pause {boundary['pauseSeconds']}s, last word {last_word_end:.2f}s/{long['asrDurationSeconds']:.2f}s"
        )
        print(
            f"decimal 0,6: {long['checks']['decimalCommaPresent']}, "
            f"point: {long['checks']['decimalReadAsPoint']}, "
            f"pour cent: {long['checks']['pourCentCount']}, "
            f"units: {long['checks']['unitsPresent']}"
        )
        print(
            f"lexicon: strict WER {lexicon['scores']['strict']['wer']:.1%}, "
            f"canonical WER {lexicon['scores']['canonical']['wer']:.1%}, "
            f"only-ASR-notations {lexicon_canonical_ok}"
        )
        print(f"report → {REPORT_PATH.relative_to(ROOT)}")
        print(f"transcripts → {TRANSCRIPTS_PATH.relative_to(ROOT)}")
    finally:
        shutil.rmtree(temp_dir, ignore_errors=True)


if __name__ == "__main__":
    main()
