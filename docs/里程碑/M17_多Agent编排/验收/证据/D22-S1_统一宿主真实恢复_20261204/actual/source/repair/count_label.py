def count_label(count):
    """Return the fixed item label for a nonnegative integer count."""
    if isinstance(count, bool) or not isinstance(count, int):
        raise TypeError("count must be an integer")
    if count < 0:
        raise ValueError("count must be nonnegative")
    if count == 0:
        return "empty"
    if count == 1:
        return "1 item"
    return f"{count} items"
