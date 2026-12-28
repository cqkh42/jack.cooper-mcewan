#!/usr/bin/env python3
"""Copy the home page's projects from GitHub into site/data/, for the next build to use.

A public repo of mine with the topic "homepage" is a project. Its card comes from the repo:
  - name and blurb: the description, as "Name: blurb" (with no "Name: ", the name is the repo's own),
  - link: the website field, or else the repo,
  - picture: homepage.svg or homepage.png in the repo's root. With neither, the last picture stays.

Nothing is written unless everything was read, so a GitHub outage leaves the page as it was.
"""

from __future__ import annotations

import json
import os
import pathlib
import sys
import urllib.request
import xml.etree.ElementTree as ET
from typing import Any

from _common import ROOT, NotFound, Stats, clean_text, fetch

OWNER = "cqkh42"
TOPIC = "homepage"
REPOS_URL = f"https://api.github.com/users/{OWNER}/repos?per_page=100"
PICTURE_URL = f"https://raw.githubusercontent.com/{OWNER}/{{repo}}/HEAD/homepage{{ext}}"
PICTURES = (".svg", ".png")  # the first one a repo has is used
USER_AGENT = "homepage-sync/1.0"
DATA = ROOT / "site" / "data"


def card(repo: dict[str, Any]) -> dict[str, str]:
    """A repo's entry in projects.json."""
    description = clean_text(repo["description"] or "").strip()
    name, colon, about = description.partition(": ")
    if not colon:
        name, about = repo["name"].replace("-", " ").replace("_", " ").capitalize(), description
    website = (repo["homepage"] or "").strip()
    href = website if website.startswith(("https://", "http://")) else repo["html_url"]
    return {"repo": repo["name"], "name": name.strip(), "about": about.strip(), "href": href}


def check_svg(body: bytes) -> bytes:
    """The build puts an SVG straight into the page, so refuse a broken one."""
    try:
        root = ET.fromstring(body)
    except ET.ParseError as e:
        raise ValueError(f"not an SVG: {e}") from None
    if root.tag != "{http://www.w3.org/2000/svg}svg":
        raise ValueError("not an SVG")
    return body


def check_png(body: bytes) -> bytes:
    if not body.startswith(b"\x89PNG\r\n\x1a\n"):
        raise ValueError("not a PNG")
    return body


def get(url: str, parse: Any, token: str | None = None, **options: Any) -> Any:
    headers = {"User-Agent": USER_AGENT}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    body = fetch(
        lambda: urllib.request.Request(url, headers=headers),
        stats=Stats(),
        label="GitHub",
        parse=parse,
        attempts=3,
        backoff=lambda attempt: 10.0 * (attempt + 1),
        max_wait=120,
        **options,
    )
    if body is None:
        raise RuntimeError(f"Couldn't read {url}")
    return body


def picture(repo: str, **options: Any) -> tuple[str, bytes] | None:
    """The repo's picture as (extension, contents), or None if it has none."""
    for ext in PICTURES:
        try:
            return ext, get(
                PICTURE_URL.format(repo=repo, ext=ext), check_svg if ext == ".svg" else check_png, **options
            )
        except NotFound:
            continue
    return None


def sync(data: pathlib.Path = DATA, token: str | None = None, **options: Any) -> None:
    repos = [r for r in get(REPOS_URL, json.loads, token, **options) if TOPIC in r["topics"]]
    if not repos:
        print(f'No public repo has the topic "{TOPIC}"; keeping the projects as they are.')
        return
    repos.sort(key=lambda r: r["created_at"])  # oldest first, so a new project goes last
    pictures = {r["name"]: picture(r["name"], **options) for r in repos}

    folder = data / "projects"
    folder.mkdir(exist_ok=True)
    for old in folder.iterdir():
        if old.stem not in pictures or pictures[old.stem]:
            old.unlink()
    for name, found in pictures.items():
        if found:
            (folder / f"{name}{found[0]}").write_bytes(found[1])
    text = json.dumps([card(r) for r in repos], indent=2, ensure_ascii=False)
    (data / "projects.json").write_text(text + "\n", encoding="utf-8")
    print("Projects: " + ", ".join(pictures))


if __name__ == "__main__":
    try:
        sync(token=os.environ.get("GITHUB_TOKEN"))
    except (NotFound, RuntimeError) as e:
        sys.exit(f"::error::{e}")
