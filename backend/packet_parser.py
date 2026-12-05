from .packet_format import PACKET_STRUCT, PACKET_MIN_SIZE, FIELDS, Packet


def parse(data: bytes) -> Packet | None:
    if len(data) < PACKET_MIN_SIZE:
        return None
    values = PACKET_STRUCT.unpack_from(data)
    return Packet(**dict(zip(FIELDS, values)))
