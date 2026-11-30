"""
Minimal, zero-dependency ISO/IEC 18004 QR Code SVG generator (Byte mode, ECC Level L, Versions 1..6).
Supports URLs up to 134 bytes — ideal for LAN IPs, .local Bonjour URLs, and Cloudflare Tunnel URLs.
"""

# Version capacities (Byte mode, ECC Level L): (total_data_codewords, ec_codewords_per_block, num_blocks)
VERSION_SPEC = {
    1: (19, 7, 1),
    2: (34, 10, 1),
    3: (55, 15, 1),
    4: (80, 20, 1),
    5: (108, 26, 1),
    6: (136, 18, 2),
}

ALIGNMENT_POS = {
    1: [],
    2: [6, 18],
    3: [6, 22],
    4: [6, 26],
    5: [6, 30],
    6: [6, 34],
}

# Precompute GF(256) log/exp tables with primitive polynomial 0x11D
GF_EXP = [0] * 512
GF_LOG = [0] * 256
_x = 1
for _i in range(255):
    GF_EXP[_i] = _x
    GF_LOG[_x] = _i
    _x <<= 1
    if _x & 0x100:
        _x ^= 0x11D
for _i in range(255, 512):
    GF_EXP[_i] = GF_EXP[_i - 255]


def _gf_mul(a: int, b: int) -> int:
    if a == 0 or b == 0:
        return 0
    return GF_EXP[GF_LOG[a] + GF_LOG[b]]


def _rs_generator_poly(degree: int) -> list:
    poly = [1]
    for i in range(degree):
        new_poly = [0] * (len(poly) + 1)
        root = GF_EXP[i]
        for j, coeff in enumerate(poly):
            new_poly[j] ^= coeff
            new_poly[j + 1] ^= _gf_mul(coeff, root)
        poly = new_poly
    return poly


def _rs_encode(data: list, ec_len: int) -> list:
    gen = _rs_generator_poly(ec_len)
    res = [0] * ec_len
    for b in data:
        factor = b ^ res[0]
        res = res[1:] + [0]
        if factor != 0:
            for i in range(ec_len):
                res[i] ^= _gf_mul(gen[i + 1], factor)
    return res


def _encode_data(raw: bytes):
    n = len(raw)
    ver = 1
    while ver <= 6:
        cap, _, _ = VERSION_SPEC[ver]
        # 4 bits mode + 8 bits len + 8*n bits <= cap*8
        if 4 + 8 + n * 8 <= cap * 8:
            break
        ver += 1
    if ver > 6:
        raw = raw[:134]
        n = len(raw)
        ver = 6

    total_cw, ec_cw, blocks = VERSION_SPEC[ver]
    bits = []

    def push_bits(val: int, length: int):
        for i in range(length - 1, -1, -1):
            bits.append((val >> i) & 1)

    push_bits(0b0100, 4)  # Byte mode
    push_bits(n, 8)
    for b in raw:
        push_bits(b, 8)

    max_bits = total_cw * 8
    term = min(4, max_bits - len(bits))
    push_bits(0, term)
    while len(bits) % 8 != 0:
        bits.append(0)

    codewords = []
    for i in range(0, len(bits), 8):
        byte = 0
        for bit in bits[i : i + 8]:
            byte = (byte << 1) | bit
        codewords.append(byte)

    pad_bytes = [0xEC, 0x11]
    idx = 0
    while len(codewords) < total_cw:
        codewords.append(pad_bytes[idx % 2])
        idx += 1

    # Interleave blocks if blocks > 1
    block_size = total_cw // blocks
    data_blocks = [codewords[i * block_size : (i + 1) * block_size] for i in range(blocks)]
    ec_blocks = [_rs_encode(blk, ec_cw) for blk in data_blocks]

    final_cw = []
    for col in range(block_size):
        for b in range(blocks):
            final_cw.append(data_blocks[b][col])
    for col in range(ec_cw):
        for b in range(blocks):
            final_cw.append(ec_blocks[b][col])

    return ver, final_cw


def _bch_format_bits(ec_level_bits: int, mask: int) -> int:
    data = (ec_level_bits << 3) | mask
    rem = data << 10
    for i in range(14, 9, -1):
        if (rem >> i) & 1:
            rem ^= 0x537 << (i - 10)
    return ((data << 10) | rem) ^ 0x5412


def make_qr_matrix(text: str) -> list:
    ver, codewords = _encode_data(text.encode("utf-8"))
    size = 17 + 4 * ver
    grid = [[None] * size for _ in range(size)]
    is_func = [[False] * size for _ in range(size)]

    def set_func(r: int, c: int, dark: bool):
        if 0 <= r < size and 0 <= c < size:
            grid[r][c] = dark
            is_func[r][c] = True

    def place_finder(top: int, left: int):
        for dr in range(-1, 8):
            for dc in range(-1, 8):
                r, c = top + dr, left + dc
                if 0 <= r < size and 0 <= c < size:
                    in_outer = 0 <= dr <= 6 and 0 <= dc <= 6
                    on_border = dr in (0, 6) or dc in (0, 6)
                    in_center = 2 <= dr <= 4 and 2 <= dc <= 4
                    set_func(r, c, in_outer and (on_border or in_center))

    place_finder(0, 0)
    place_finder(0, size - 7)
    place_finder(size - 7, 0)

    # Timing patterns
    for i in range(8, size - 8):
        set_func(6, i, i % 2 == 0)
        set_func(i, 6, i % 2 == 0)

    # Alignment patterns
    apos = ALIGNMENT_POS[ver]
    for r in apos:
        for c in apos:
            if (r < 9 and c < 9) or (r < 9 and c > size - 10) or (r > size - 10 and c < 9):
                continue
            for dr in range(-2, 3):
                for dc in range(-2, 3):
                    dark = max(abs(dr), abs(dc)) in (0, 2)
                    set_func(r + dr, c + dc, dark)

    # Dark module + reserve format info areas
    set_func(size - 8, 8, True)
    for i in range(9):
        if not is_func[8][i]:
            set_func(8, i, False)
        if not is_func[i][8]:
            set_func(i, 8, False)
    for i in range(8):
        if not is_func[8][size - 1 - i]:
            set_func(8, size - 1 - i, False)
        if not is_func[size - 1 - i][8]:
            set_func(size - 1 - i, 8, False)

    # Place data bits upward/downward in 2-col zig-zag
    bit_stream = []
    for cw in codewords:
        for i in range(7, -1, -1):
            bit_stream.append((cw >> i) & 1)

    bit_idx = 0
    upward = True
    col = size - 1
    while col > 0:
        if col == 6:
            col -= 1
        row_iter = range(size - 1, -1, -1) if upward else range(size)
        for r in row_iter:
            for dc in (0, -1):
                c = col + dc
                if not is_func[r][c]:
                    dark = bool(bit_stream[bit_idx]) if bit_idx < len(bit_stream) else False
                    bit_idx += 1
                    # Mask 0: (r + c) % 2 == 0
                    if (r + c) % 2 == 0:
                        dark = not dark
                    grid[r][c] = dark
        upward = not upward
        col -= 2

    # Write Format Information (ECC Level L = 0b01, Mask = 0)
    fmt = _bch_format_bits(0b01, 0)
    for i in range(6):
        grid[8][i] = bool((fmt >> (14 - i)) & 1)
    grid[8][7] = bool((fmt >> 8) & 1)
    grid[8][8] = bool((fmt >> 7) & 1)
    grid[7][8] = bool((fmt >> 6) & 1)
    for i in range(9, 15):
        grid[14 - i][8] = bool((fmt >> (14 - i)) & 1)

    # Bottom-left vertical: bits 14..8 at (size-1 .. size-7, 8)
    for i in range(7):
        grid[size - 1 - i][8] = bool((fmt >> (14 - i)) & 1)
    # Top-right horizontal: bits 7..0 at (8, size-8 .. size-1)
    for i in range(8):
        grid[8][size - 8 + i] = bool((fmt >> (7 - i)) & 1)

    return grid


def generate_qr_svg(text: str, border: int = 3) -> str:
    matrix = make_qr_matrix(text)
    n = len(matrix)
    total = n + border * 2
    rects = []
    for r, row in enumerate(matrix):
        for c, dark in enumerate(row):
            if dark:
                rects.append(f"M{c + border},{r + border}h1v1h-1z")
    path_d = "".join(rects)
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {total} {total}" '
        f'shape-rendering="crispEdges" width="220" height="220">'
        f'<rect width="{total}" height="{total}" rx="2" fill="#ffffff"/>'
        f'<path d="{path_d}" fill="#090b12"/>'
        f"</svg>"
    )
