"""Frozen fictional existing implementation for E-SUP-B (ordinary local behavior)."""


def count_done(states):
    return sum(1 for state in states if state == "done")
