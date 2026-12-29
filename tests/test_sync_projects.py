"""sync_projects.py: the home page's projects, from repo descriptions, websites and pictures."""

from __future__ import annotations

import json
import pathlib
from typing import Any

import pytest

from fakes import Clock, Opener, http_error, ok
from sync_projects import card, sync

SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 384 160"/>'
PNG = b"\x89PNG\r\n\x1a\nrest"


def repo(name: str, **overrides: Any) -> dict[str, Any]:
    r = {
        "name": name,
        "description": f"{name.title()}: about {name}.",
        "homepageUrl": None,
        "url": f"https://github.com/cqkh42/{name}",
        "isPrivate": False,
        "owner": {"login": "cqkh42"},
    }
    return r | overrides


def pins(*repos: dict[str, Any]) -> Any:
    return ok({"data": {"user": {"pinnedItems": {"nodes": list(repos)}}}})


@pytest.fixture
def data(tmp_path: pathlib.Path) -> pathlib.Path:
    """A site/data with one project, "old", already synced."""
    (tmp_path / "projects").mkdir()
    (tmp_path / "projects" / "old.svg").write_text(SVG)
    (tmp_path / "projects.json").write_text('["before"]')
    return tmp_path


def run(data: pathlib.Path, *script: Any) -> Opener:
    opener = Opener(script)
    sync("secret", data, opener=opener, **Clock().options())
    assert not opener.script
    return opener


def files(data: pathlib.Path) -> list[str]:
    return sorted(p.name for p in (data / "projects").iterdir())


@pytest.mark.parametrize(
    ("fields", "name", "about"),
    [
        ({"description": "K-means clustering: Watch it: go."}, "K-means clustering", "Watch it: go."),
        ({"description": " No name here. "}, "K means", "No name here."),
        ({"description": None}, "K means", ""),
    ],
)
def test_the_description_gives_the_name_and_blurb(fields: dict, name: str, about: str) -> None:
    got = card(repo("k_means", **fields))
    assert (got["name"], got["about"]) == (name, about)


def test_the_link_is_the_website_or_else_the_repo() -> None:
    assert card(repo("a", homepageUrl="https://a.test/"))["href"] == "https://a.test/"
    for homepage in (None, "", "javascript:alert(1)"):
        assert card(repo("a", homepageUrl=homepage))["href"] == "https://github.com/cqkh42/a"


def test_pins_are_copied_in_order(data: pathlib.Path) -> None:
    run(data, pins(repo("b"), repo("a")), ok(SVG), http_error(404), ok(PNG))
    assert [p["repo"] for p in json.loads((data / "projects.json").read_text())] == ["b", "a"]
    assert files(data) == ["a.png", "b.svg"]  # and "old", no longer pinned, is gone


def test_only_my_own_public_repos_count_and_albums_is_never_doubled(data: pathlib.Path) -> None:
    theirs = repo("theirs", owner={"login": "someone"})
    skipped = [theirs, repo("secret", isPrivate=True), repo("jack.cooper-mcewan"), repo("albums")]
    run(data, pins(*skipped, repo("a")), ok(SVG))
    assert files(data) == ["a.svg"]


def test_a_repo_with_no_picture_keeps_its_last_one(data: pathlib.Path) -> None:
    run(data, pins(repo("old"), repo("new")), *[http_error(404)] * 8)
    assert files(data) == ["old.svg"]


def test_a_logo_in_the_root_comes_before_one_in_images(data: pathlib.Path) -> None:
    opener = run(data, pins(repo("a")), *[http_error(404)] * 3, ok(PNG))
    base = "https://raw.githubusercontent.com/cqkh42/a/HEAD/"
    looked = [r.full_url.removeprefix(base) for r in opener.requests[1:]]
    assert looked == ["logo.svg", "logo.png", "images/logo.svg", "images/logo.png"]
    assert files(data) == ["a.png"]


def test_a_new_picture_replaces_one_of_another_kind(data: pathlib.Path) -> None:
    run(data, pins(repo("old")), http_error(404), ok(PNG))
    assert files(data) == ["old.png"]


def test_nothing_pinned_changes_nothing(data: pathlib.Path) -> None:
    run(data, pins())
    assert (data / "projects.json").read_text() == '["before"]'
    assert files(data) == ["old.svg"]


@pytest.mark.parametrize("bad", [http_error(500), ok("<html>"), ok("<html/>")])
def test_a_failed_read_or_broken_picture_changes_nothing(data: pathlib.Path, bad: Any) -> None:
    with pytest.raises(RuntimeError):
        run(data, pins(repo("old")), bad, bad, bad)
    assert (data / "projects.json").read_text() == '["before"]'
    assert files(data) == ["old.svg"]


def test_a_graphql_error_is_a_failed_read(data: pathlib.Path) -> None:
    with pytest.raises(RuntimeError):
        run(data, *[ok({"errors": [{"message": "no"}], "data": None})] * 3)
    assert files(data) == ["old.svg"]


def test_only_the_api_gets_the_token(data: pathlib.Path) -> None:
    opener = run(data, pins(repo("old")), ok(SVG))
    assert [r.get_header("Authorization") for r in opener.requests] == ["Bearer secret", None]
