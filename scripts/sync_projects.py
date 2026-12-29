#!/usr/bin/env python3
"""Copy the home page's projects from GitHub into site/data/, for the next build to use.

The projects are my own public repos pinned on my GitHub profile, in pin order. Each card comes from its repo:
  - name and blurb: the description, as "Name: blurb" (with no "Name: ", the name is the repo's own),
  - link: the website field, or else the repo,
  - picture: a logo file, the first of PICTURES the repo has. With none, the last picture stays, and a repo
    that never had one shows its name instead.

Nothing is written unless everything was read, so a GitHub outage leaves the page as it was. So does having
nothing pinned.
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
ON_THE_PAGE = {"jack.cooper-mcewan", "albums"}  # Albums has its own card, so neither its old nor its new repo gets one
API_URL = "https://api.github.com/graphql"  # pins aren't in the REST API
PINS = """query($owner: String!) { user(login: $owner) { pinnedItems(first: 6, types: REPOSITORY) {
  nodes { ... on Repository { name description homepageUrl url isPrivate owner { login } } }
} } }"""
PICTURE_URL = f"https://raw.githubusercontent.com/{OWNER}/{{repo}}/HEAD/{{path}}"
PICTURES = ("logo.svg", "logo.png", "images/logo.svg", "images/logo.png")
USER_AGENT = "homepage-sync/1.0"
DATA = ROOT / "site" / "data"


def card(repo: dict[str, Any]) -> dict[str, str]:
    """A repo's entry in projects.json."""
    description = clean_text(repo["description"] or "").strip()
    name, colon, about = description.partition(": ")
    if not colon:
        name, about = repo["name"].replace("-", " ").replace("_", " ").capitalize(), description
    website = (repo["homepageUrl"] or "").strip()
    href = website if website.startswith(("https://", "http://")) else repo["url"]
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


def read_pins(body: bytes) -> list[dict[str, Any]]:
    answer = json.loads(body)
    if answer.get("errors"):  # GraphQL reports these with a 200
        raise ValueError(answer["errors"])
    return [
        r
        for r in answer["data"]["user"]["pinnedItems"]["nodes"]
        if r["owner"]["login"] == OWNER and not r["isPrivate"] and r["name"] not in ON_THE_PAGE
    ]


def get(url: str, parse: Any, data: bytes | None = None, token: str = "", **options: Any) -> Any:
    headers = {"User-Agent": USER_AGENT}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    body = fetch(
        lambda: urllib.request.Request(url, data=data, headers=headers),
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
    for path in PICTURES:
        ext = path[-4:]
        try:
            return ext, get(
                PICTURE_URL.format(repo=repo, path=path), check_svg if ext == ".svg" else check_png, **options
            )
        except NotFound:
            continue
    return None


def sync(token: str, data: pathlib.Path = DATA, **options: Any) -> None:
    query = json.dumps({"query": PINS, "variables": {"owner": OWNER}}).encode()
    repos = get(API_URL, read_pins, query, token, **options)
    if not repos:
        print("No project is pinned; keeping the page as it is.")
        return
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
        sync(os.environ["GITHUB_TOKEN"])
    except (NotFound, RuntimeError) as e:
        sys.exit(f"::error::{e}")
