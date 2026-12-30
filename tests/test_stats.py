"""All numbers here are synthetic. Expected values come from published examples or hand counts."""

import numpy as np
import pytest

from chatjudge.stats import (
    drop_p_value,
    holm,
    kappa_interval,
    mean_interval,
    weighted_kappa,
    wilson,
)


def test_wilson_matches_known_values() -> None:
    assert wilson(10, 10) == pytest.approx((0.7225, 1.0), abs=1e-3)
    assert wilson(0, 30) == pytest.approx((0.0, 0.1135), abs=1e-3)
    assert wilson(0, 0) == (0.0, 1.0)


def test_kappa_by_hand() -> None:
    assert weighted_kappa([1, 2, 3, 4], [1, 2, 3, 4]) == 1
    assert weighted_kappa([1, 1, 4, 4], [4, 4, 1, 1]) == pytest.approx(-1)
    # observed = 1/4 * 1/9; expected = mean squared gap between all value pairs / 9
    a, b = [1, 2, 3, 4], [1, 2, 3, 3]
    expected = np.mean([(x - y) ** 2 for x in a for y in b])
    assert weighted_kappa(a, b) == pytest.approx(1 - 0.25 / expected)


def test_kappa_is_undefined_without_variation() -> None:
    assert weighted_kappa([4, 4, 4], [4, 4, 4]) is None
    assert weighted_kappa([], []) is None
    with pytest.raises(ValueError):
        weighted_kappa([1], [1, 2])


def test_kappa_interval_resamples_chats_not_scores() -> None:
    rng = np.random.default_rng(1)
    a = rng.integers(1, 5, 60).tolist()
    b = [min(4, max(1, x + int(d))) for x, d in zip(a, rng.integers(-1, 2, 60), strict=True)]
    single = kappa_interval(a, b, [str(i) for i in range(60)])
    # The same chats entered four times add no information, so the interval must not shrink.
    repeated = kappa_interval(a * 4, b * 4, [str(i) for i in range(60)] * 4)
    assert single and repeated
    assert repeated == pytest.approx(single, abs=0.02)


def test_sign_flip_test_exact_values() -> None:
    assert drop_p_value([-1.0] * 5) == pytest.approx(1 / 32)
    assert drop_p_value([1.0] * 5) == 1
    assert drop_p_value([0.0] * 20) == 1
    assert drop_p_value([-1, 1, 0, 0]) == pytest.approx(3 / 4)


def test_sign_flip_test_keeps_its_false_alarm_rate() -> None:
    rng = np.random.default_rng(7)
    trials = [drop_p_value(rng.normal(0, 1, 12).tolist()) < 0.05 for _ in range(400)]
    assert np.mean(trials) < 0.08


def test_sampled_and_exact_versions_agree() -> None:
    data = [-0.5, 0.3, -0.8, 0.1, -0.2, -0.6, 0.4, -0.9, -0.1, 0.2, -0.3, -0.4, 0.6, -0.7]
    sampled = drop_p_value([*data, 1e-6])
    assert sampled == pytest.approx(drop_p_value(data), abs=0.015)


def test_holm() -> None:
    assert holm([0.01, 0.04, 0.03]) == pytest.approx([0.03, 0.06, 0.06])
    assert holm([0.9, 0.8]) == [1.0, 1.0]


def test_mean_interval_contains_the_mean() -> None:
    low, high = mean_interval([-1, 0, 0, -1, -1, 0, 0, -1])
    assert low < -0.5 < high
