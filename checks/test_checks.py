"""The tests for the checker itself.

A checker can be wrong in two ways: it can reject good work, or accept bad
work. So every good bracelet must pass everything, and every broken one must
fail the check that was written for that mistake.

Run `npm run build` first, then `npm run check`.
"""
import json
from functools import lru_cache
from pathlib import Path

import pytest

from checks import ALL, inspect

BUILD = Path(__file__).parent.parent / "build"
GOOD = sorted(BUILD.glob("good_*.glb"))
BAD = sorted(BUILD.glob("bad_*.glb"))
report = lru_cache(maxsize=None)(inspect)


def test_files_were_built():
    assert GOOD and BAD, "Nothing to check. Run: npm run build"


@pytest.mark.parametrize("path", GOOD, ids=lambda p: p.stem)
def test_good_ones_pass(path):
    failed = {k: r["note"] for k, r in report(path).items() if not r["ok"]}
    assert not failed


@pytest.mark.parametrize("path", BAD, ids=lambda p: p.stem)
def test_broken_ones_are_caught(path):
    want = json.loads(path.with_suffix(".json").read_text())["caughtBy"]
    assert not report(path)[want]["ok"], f"{want} let this one through"


def test_every_check_is_needed():
    """Each check must be the reason at least one broken file is caught."""
    used = {json.loads(p.with_suffix(".json").read_text())["caughtBy"] for p in BAD}
    assert used == set(ALL)
