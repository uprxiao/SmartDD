def shipping_discount(order_total_cents):
    return order_total_cents // 8 if order_total_cents >= 3000 else 0
