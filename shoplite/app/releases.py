"""Which version of the shop is running. Kept in memory: a restart goes back to good."""

import secrets
from dataclasses import dataclass


@dataclass(frozen=True)
class Release:
    sha: str
    bad: bool
    message: str


_current = Release(sha="initial", bad=False, message="initial release")


def current_release() -> Release:
    return _current


def switch_release(bad: bool) -> Release:
    """Start running a new release with a made-up commit SHA."""
    global _current
    message = "Reduce payment timeout to speed up checkout" if bad else "Restore payment timeout"
    _current = Release(sha=secrets.token_hex(20), bad=bad, message=message)
    return _current
