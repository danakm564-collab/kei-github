#!/usr/bin/env python3
"""Check portable skill structure and common high-risk credential patterns.

Only the Python standard library is required. This is deliberately not a full
YAML parser or exhaustive secret scanner: the source uses simple frontmatter.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]
SKILL_REL = Path("skills/kei-github")
NAME = "kei-github"

# Construct patterns without storing real credentials.
SECRET_PATTERNS = (
    re.compile(r"\bgh[pousr]_[A-Za-z0-9]{20,}\b"),
    re.compile(r"\bgithub_pat_[A-Za-z0-9_]{20,}\b"),
    re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----"),
)
REPO_URL = re.compile(r"https?://(?:api\.)?github\.com/(?:repos/)?[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", re.I)


def validate(root: Path) -> list[str]:
    errors: list[str] = []
    bundle = root / SKILL_REL
    source = bundle / "SKILL.md"
    required = (
        source,
        bundle / "agents/openai.yaml",
        bundle / "references/coordination.md",
        bundle / "assets/icon.svg",
    )
    for path in required:
        if not path.is_file():
            errors.append(f"Missing {path.relative_to(root)}")
    if errors:
        return errors
    content = source.read_text(encoding="utf-8")
    parts = content.split("\n---\n", 1)
    if len(parts) != 2 or not parts[0].startswith("---\n"):
        errors.append("SKILL.md requires YAML frontmatter delimiters.")
    else:
        frontmatter = {}
        for line in parts[0].splitlines()[1:]:
            key, separator, value = line.partition(":")
            if not separator or key not in ("name", "description") or key in frontmatter:
                errors.append("Unexpected or duplicate frontmatter field.")
                continue
            frontmatter[key] = value.strip()
        if frontmatter.get("name") != NAME or bundle.name != NAME:
            errors.append("Skill name must match its directory name.")
        description = frontmatter.get("description", "")
        if description.startswith('"'):
            try:
                description = json.loads(description)
            except (ValueError, TypeError):
                errors.append("Invalid quoted description.")
                description = ""
        if not isinstance(description, str) or not 1 <= len(description) <= 1024:
            errors.append("Description must contain 1–1024 characters.")
        if not parts[1].strip():
            errors.append("Empty skill instructions.")

    for target in re.findall(r"\]\((references/[^\s)]+)\)", content):
        path = (bundle / target).resolve()
        if not path.is_relative_to(bundle.resolve()) or not path.is_file():
            errors.append(f"Invalid local skill reference: {target}")
    try:
        if ElementTree.parse(required[3]).getroot().tag.split("}")[-1] != "svg":
            errors.append("Invalid SVG icon root.")
    except (ElementTree.ParseError, OSError):
        errors.append("Invalid SVG icon.")

    for path in bundle.rglob("*"):
        if path.is_file():
            if path.is_symlink():
                errors.append(f"Symlink not allowed: {path.relative_to(root)}")
                continue
            raw = path.read_text(encoding="utf-8")
            if REPO_URL.search(raw):
                errors.append(f"Hard-coded GitHub repository URL in skill bundle: {path.relative_to(root)}")
            for pattern in SECRET_PATTERNS:
                if pattern.search(raw):
                    errors.append(f"Possible credential material: {path.relative_to(root)}")
                    break
    # Scan user-facing repo text for common credentials without echoing values.
    for path in root.rglob("*"):
        if not path.is_file() or path.is_symlink() or any(part in {".git", "__pycache__"} for part in path.relative_to(root).parts):
            continue
        if path.suffix.lower() not in {".md", ".yaml", ".yml", ".json", ".txt", ".sh", ".ps1"}:
            continue
        raw = path.read_text(encoding="utf-8")
        if any(pattern.search(raw) for pattern in SECRET_PATTERNS):
            msg = f"Possible credential material: {path.relative_to(root)}"
            if msg not in errors:
                errors.append(msg)
    return errors


def main() -> int:
    try:
        errors = validate(ROOT)
    except (UnicodeError, OSError) as error:
        print(f"Validation could not read a source file: {type(error).__name__}", file=sys.stderr)
        return 1
    if errors:
        print("\n".join(errors), file=sys.stderr)
        return 1
    print("Kei GitHub source validation passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
