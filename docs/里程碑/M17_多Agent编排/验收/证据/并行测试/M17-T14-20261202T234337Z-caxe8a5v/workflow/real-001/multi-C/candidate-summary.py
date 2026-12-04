from pricing import discount
from formatting import label
def summary(cents):
    return label(cents - discount(cents))
