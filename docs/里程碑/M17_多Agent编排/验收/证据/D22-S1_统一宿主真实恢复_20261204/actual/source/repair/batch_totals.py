"""Validated quantity aggregation by category."""


def category_totals(rows):
    """Return category totals in Python string sort order."""
    if not isinstance(rows, list):
        raise TypeError('rows must be a list')
    totals = {}
    for row in rows:
        if not isinstance(row, tuple) or len(row) != 2:
            raise TypeError('each row must be a two-item tuple')
        category, quantity = row
        if not isinstance(category, str):
            raise TypeError('category must be a string')
        if not isinstance(quantity, int) or isinstance(quantity, bool):
            raise TypeError('quantity must be an integer, excluding bool')
        if not category or category.strip() != category:
            raise ValueError('category must be nonempty without edge whitespace')
        if quantity < 0:
            raise ValueError('quantity must be nonnegative')
        totals[category] = totals.get(category, 0) + quantity
    return dict(sorted(totals.items()))


def grand_total(rows):
    """Return the sum after validating every row."""
    return sum(category_totals(rows).values())
