"""Merges new UI labels into src/i18n/{fr,en}.json.

Usage: python3 -I scripts/i18n-merge.py labels.json
labels.json: {"fr": {"section": {"key": "..."}}, "en": {...}} with the same keys.
Existing keys are overwritten; key order in the files is kept.
"""
import json
import sys


def merge(target, source):
    for key, value in source.items():
        if isinstance(value, dict) and isinstance(target.get(key), dict):
            merge(target[key], value)
        else:
            target[key] = value


labels = json.load(open(sys.argv[1], encoding="utf-8"))
for locale in ("fr", "en"):
    path = f"src/i18n/{locale}.json"
    data = json.load(open(path, encoding="utf-8"))
    merge(data, labels[locale])
    with open(path, "w", encoding="utf-8") as handle:
        json.dump(data, handle, ensure_ascii=False, indent=2)
        handle.write("\n")
