"""The few statistics this project relies on, kept small enough to read and check."""

from __future__ import annotations

import math
from collections.abc import Sequence
from itertools import product

import numpy as np

SEED = 20261230


def wilson(hits: int, total: int, z: float = 1.96) -> tuple[float, float]:
    """95% confidence interval for a proportion that stays sensible at 0% and 100%."""
    if total == 0:
        return 0.0, 1.0
    rate = hits / total
    centre = rate + z * z / (2 * total)
    spread = z * math.sqrt(rate * (1 - rate) / total + z * z / (4 * total * total))
    scale = 1 + z * z / total
    return max(0.0, (centre - spread) / scale), min(1.0, (centre + spread) / scale)


def weighted_kappa(a: Sequence[int], b: Sequence[int], levels: int = 4) -> float | None:
    """Cohen's kappa with quadratic weights. None when chance agreement leaves it undefined."""
    if len(a) != len(b):
        raise ValueError("both raters must score the same items")
    if not a:
        return None
    observed = np.zeros((levels, levels))
    for left, right in zip(a, b, strict=True):
        observed[left - 1, right - 1] += 1
    observed /= len(a)
    expected = np.outer(observed.sum(axis=1), observed.sum(axis=0))
    grid = np.arange(levels)
    weights = (grid[:, None] - grid[None, :]) ** 2 / (levels - 1) ** 2
    chance = float((weights * expected).sum())
    if chance == 0:
        return None
    return 1 - float((weights * observed).sum()) / chance


def kappa_interval(
    a: Sequence[int], b: Sequence[int], groups: Sequence[str], rounds: int = 2000
) -> tuple[float, float] | None:
    """95% bootstrap interval. Whole chats are drawn, as scores in one chat are not independent."""
    rng = np.random.default_rng(SEED)
    left, right = np.array(a), np.array(b)
    names = sorted(set(groups))
    rows = [np.flatnonzero(np.array(groups) == name) for name in names]
    values = []
    for _ in range(rounds):
        picked = np.concatenate([rows[i] for i in rng.integers(0, len(rows), len(rows))])
        value = weighted_kappa(left[picked].tolist(), right[picked].tolist())
        if value is not None:
            values.append(value)
    if len(values) < rounds / 2:
        return None
    low, high = np.percentile(values, [2.5, 97.5])
    return float(low), float(high)


def mean_interval(values: Sequence[float], rounds: int = 5000) -> tuple[float, float]:
    """95% bootstrap interval for a mean."""
    data = np.asarray(values, dtype=float)
    rng = np.random.default_rng(SEED)
    means = data[rng.integers(0, len(data), (rounds, len(data)))].mean(axis=1)
    low, high = np.percentile(means, [2.5, 97.5])
    return float(low), float(high)


def drop_p_value(differences: Sequence[float], rounds: int = 20000) -> float:
    """One-sided paired sign-flip test: how often would chance alone give a drop this large?

    Exact up to 14 non-zero differences, sampled above that.
    """
    moved = np.array([value for value in differences if abs(value) > 1e-9])
    if len(moved) == 0:
        return 1.0
    observed = moved.sum()
    if len(moved) <= 14:
        signs = np.array(list(product((1.0, -1.0), repeat=len(moved))))
        return float(((signs * np.abs(moved)).sum(axis=1) <= observed + 1e-9).mean())
    rng = np.random.default_rng(SEED)
    signs = rng.choice((1.0, -1.0), size=(rounds, len(moved)))
    hits = int(((signs * np.abs(moved)).sum(axis=1) <= observed + 1e-9).sum())
    return (hits + 1) / (rounds + 1)


def holm(p_values: Sequence[float]) -> list[float]:
    """Holm correction: testing seven scores must not multiply the chance of a false alarm."""
    adjusted = [0.0] * len(p_values)
    running = 0.0
    for rank, index in enumerate(sorted(range(len(p_values)), key=lambda i: p_values[i])):
        running = max(running, min(1.0, p_values[index] * (len(p_values) - rank)))
        adjusted[index] = running
    return adjusted
