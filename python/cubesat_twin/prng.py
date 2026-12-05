"""xoshiro128** seeded with splitmix32, bit-identical to packages/core/src/prng.ts."""
M = 0xFFFFFFFF


def _rotl(v, k):
    return ((v << k) | (v >> (32 - k))) & M


def xoshiro128ss(seed):
    x = seed & M

    def split():
        nonlocal x
        x = (x + 0x9E3779B9) & M
        z = x
        z = ((z ^ (z >> 16)) * 0x85EBCA6B) & M
        z = ((z ^ (z >> 13)) * 0xC2B2AE35) & M
        return (z ^ (z >> 16)) & M

    s = [split(), split(), split(), split()]

    def nxt():
        a, b, c, d = s
        result = (_rotl((b * 5) & M, 7) * 9) & M
        t = (b << 9) & M
        c ^= a
        d ^= b
        b ^= c
        a ^= d
        c ^= t
        d = _rotl(d, 11)
        s[0], s[1], s[2], s[3] = a, b, c, d
        return result / 4294967296.0

    return nxt
