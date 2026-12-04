def rebate_cents(total_cents: int) -> int:
    """Calculate the synthetic cents rebate."""
    return total_cents // 10 if total_cents >= 2000 else 0
