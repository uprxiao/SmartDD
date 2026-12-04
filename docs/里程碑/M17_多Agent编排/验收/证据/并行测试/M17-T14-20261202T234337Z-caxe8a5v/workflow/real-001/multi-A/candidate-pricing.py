def discount(cents):
    return 0 if cents < 1000 else cents // 10
