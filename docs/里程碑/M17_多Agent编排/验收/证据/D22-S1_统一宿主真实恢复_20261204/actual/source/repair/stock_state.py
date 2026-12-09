def stock_state(on_hand, reorder_point):
    """Return the stock status after validating both quantities."""
    for name, value in (("on_hand", on_hand), ("reorder_point", reorder_point)):
        if not isinstance(value, int) or isinstance(value, bool):
            raise TypeError(f"{name} must be an integer")
        if value < 0:
            raise ValueError(f"{name} must be non-negative")

    if on_hand == 0:
        return "empty"
    if on_hand <= reorder_point:
        return "low"
    return "ready"
