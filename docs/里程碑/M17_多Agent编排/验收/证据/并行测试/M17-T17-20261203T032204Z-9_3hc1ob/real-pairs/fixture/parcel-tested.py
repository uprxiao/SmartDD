def parcel_fee(parcel_count):
    return 180 * parcel_count if parcel_count >= 4 else 220 * parcel_count
