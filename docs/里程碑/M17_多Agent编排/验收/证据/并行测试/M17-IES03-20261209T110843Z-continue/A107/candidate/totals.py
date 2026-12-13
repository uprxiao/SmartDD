def invoice_total(cents, quantities):
    if len(cents) != len(quantities) or any(q < 0 for q in quantities):
        raise ValueError("invalid order")
    return sum(price * q for price, q in zip(cents, quantities))
