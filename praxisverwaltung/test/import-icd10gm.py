"""Rebuild the local ICD selection from a verified BfArM FHIR package."""

import hashlib
import json
import re
import sys
import tarfile
from pathlib import Path


PACKAGE_SHA256 = "f4f25cd3b68e75413c100270bba8104032f5edbcfeeb36a78c8f86e452b28c0e"
PACKAGE_URL = "https://terminologien.bfarm.de/packages/bfarm.terminologien.icd10gm/2026.0.0"
SYSTEM_URL = "http://fhir.de/CodeSystem/bfarm/icd-10-gm"


def main(package: Path):
    if hashlib.sha256(package.read_bytes()).hexdigest() != PACKAGE_SHA256:
        raise ValueError("Unexpected BfArM FHIR package checksum")
    with tarfile.open(package) as archive:
        with archive.extractfile("package/CodeSystem-icd10gm-2026.json") as entry:
            system = json.load(entry)
    if system["url"] != SYSTEM_URL or system["version"] != "2026":
        raise ValueError("Unexpected BfArM code system or version")

    codes = {}
    for concept in system["concept"]:
        properties = {prop["code"]: prop for prop in concept["property"]}
        if properties["classKind"]["valueString"] != "category" or "child" in properties:
            continue
        code = concept["code"]
        display = concept["display"]
        if not re.fullmatch(r"[A-Z]\d{2}(?:\.\d{1,2})?", code) or display.startswith("Nicht belegte Schlüsselnummer"):
            continue
        if code in codes:
            raise ValueError(f"Duplicate code {code}")
        codes[code] = [display, properties.get("usage", {}).get("valueString", "")]

    result = {
        "version": system["version"],
        "system": SYSTEM_URL,
        "source": PACKAGE_URL,
        "sha256": PACKAGE_SHA256,
        "copyright": system["copyright"],
        "codes": dict(sorted(codes.items())),
    }
    target = Path(__file__).resolve().parents[1] / "icd10gm-2026.json"
    target.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
