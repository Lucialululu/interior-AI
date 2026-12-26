"""Synthesises the soundtrack from cues.json. Everything here is generated: no samples.
usage: python audio.py cues.json out.wav"""
import json, sys, wave
import numpy as np

SR, DUR, BEAT = 48000, 33.6, 0.6
N = int(SR * DUR)
rng = np.random.default_rng(9)
drums, bed, bells, fx = (np.zeros((N, 2)) for _ in range(4))
duck = np.ones(N)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
tt = lambda d: np.arange(int(SR * d)) / SR

def put(bus, t, x, g=1.0, pan=0.0):
    i = int(t * SR)
    if i >= N: return
    if i < 0: x, i = x[-i:], 0
    x = x[: N - i]
    bus[i:i + len(x), 0] += x * g * np.cos((pan + 1) * np.pi / 4) * 1.414
    bus[i:i + len(x), 1] += x * g * np.sin((pan + 1) * np.pi / 4) * 1.414

def band(x, lo=0, hi=SR / 2):
    """FFT band filter with soft edges."""
    f = np.fft.rfftfreq(len(x), 1 / SR); X = np.fft.rfft(x)
    if lo: X *= 1 / np.sqrt(1 + (lo / np.maximum(f, 1)) ** 6)
    if hi < SR / 2: X *= 1 / np.sqrt(1 + (f / hi) ** 6)
    return np.fft.irfft(X, len(x))

def saw(f, d, cut, det=0.0):
    t = tt(d); x = np.zeros_like(t)
    for k in range(1, int(min(cut * 3, 14000) / f) + 1):
        x += np.sin(2 * np.pi * f * (1 + det) * k * t + k) / k / np.sqrt(1 + (k * f / cut) ** 4)
    return x * 0.6

def fade(x, a=0.002, r=0.01):
    x = x.copy(); na, nr = max(int(a * SR), 1), max(int(r * SR), 1)
    x[:na] *= np.linspace(0, 1, na); x[-nr:] *= np.linspace(1, 0, nr); return x

# --- instruments
def kick():
    t = tt(0.5); return fade(np.tanh(1.7 * np.sin(2 * np.pi * (44 * t + 4.2 * (1 - np.exp(-t * 28)))) * np.exp(-t * 7)) + 0.12 * band(rng.standard_normal(len(t)), 2000, 7000) * np.exp(-t * 260))
def snap():
    t = tt(0.4); n = band(rng.standard_normal(len(t)), 1100, 6500)
    return fade(n * (np.exp(-t * 16) + np.where(t > .013, np.exp(-(t - .013) * 120), 0)) * 0.42)
def shaker(d=0.07):
    t = tt(d); return fade(band(rng.standard_normal(len(t)), 6500, 13000) * np.sin(np.pi * t / d) ** 2)
def boom(d=2.6, f=36):
    t = tt(d); return fade(np.tanh(1.6 * np.sin(2 * np.pi * (f * t + 5 * (1 - np.exp(-t * 14)))) * np.exp(-t * 1.9)) + band(rng.standard_normal(len(t)), 120, 1600) * np.exp(-t * 6) * 0.35, r=0.3)
def shimmer(d=2.4):
    t = tt(d); return fade(band(rng.standard_normal(len(t)), 5000, 14000) * np.exp(-t * 2.2) * (0.6 + 0.4 * np.sin(2 * np.pi * 7 * t)), 0.01, 0.4)
def riser(d):
    t = tt(d); u = t / d; n = rng.standard_normal(len(t)); out = np.zeros_like(t)
    for lo, hi, c in ((250, 700, .15), (700, 2000, .45), (2000, 5000, .75), (5000, 12000, 1.0)): out += band(n, lo, hi) * np.exp(-((u - c) / 0.33) ** 2)
    return fade(out * u ** 1.8, r=0.03)
def whoosh(d=1.0):
    t = tt(d); u = t / d; n = rng.standard_normal(len(t))
    return fade(band(n, 160, 900) * np.sin(np.pi * u) ** 2 + 0.4 * band(n, 900, 4500) * np.exp(-((u - .5) / .18) ** 2), r=0.1)
def pad(ch, d, cut, a=0.5, r=0.7):
    t = tt(d + r); x = sum(saw(hz(m), d + r, cut, dd) for m in ch for dd in (-.0045, .001, .005))
    return fade(x * (0.85 + 0.15 * np.sin(2 * np.pi * 0.4 * t)) * 0.05, a, r)
def glass(m, d=1.6):
    """struck glass: inharmonic partials"""
    t = tt(d); f = hz(m); return fade(sum(g * np.sin(2 * np.pi * f * k * t) * np.exp(-t * q) for k, g, q in ((1, 1, 3.2), (2.76, .42, 6), (5.4, .2, 11), (8.93, .08, 18))) * 0.6, 0.002, 0.2)
def pluck(m, d=0.6):
    t = tt(d); f = hz(m); return fade(np.sin(2 * np.pi * f * t + 1.3 * np.exp(-t * 14) * np.sin(4 * np.pi * f * t)) * np.exp(-t * 7), 0.003, 0.05)
def bass(m, d):
    t = tt(d); return fade(np.tanh(1.4 * (np.sin(2 * np.pi * hz(m) * t) + 0.35 * saw(hz(m), d, 300))), 0.012, 0.08)

# --- D minor, one chord a bar
ROOT = [38, 34, 41, 36]                                    # D Bb F C
CHORD = [[50, 57, 60, 64, 65], [50, 53, 57, 58, 65], [48, 53, 57, 60, 67], [48, 52, 55, 62, 67]]
BAR = 4 * BEAT
def hit(t, g=1.0):
    put(drums, t, kick(), 0.85 * g); i = int(t * SR); n = min(int(0.4 * SR), N - i)
    duck[i:i + n] = np.minimum(duck[i:i + n], 1 - g * 0.65 * (1 - np.linspace(0, 1, n) ** 1.2))

def bar(k, drum=0, low=0, arp=0, cut=900, padg=1.0):
    t0 = k * BAR; ch = CHORD[k % 4]; rt = ROOT[k % 4]
    put(bed, t0, pad(ch, BAR, cut), padg)
    if low == 1: put(bed, t0, bass(rt, BAR - .1), 0.16)
    if low == 2:
        for b, l in ((0, .8), (1.5, .4), (2.5, .4), (3.25, .3), (3.5, .35)): put(bed, t0 + b * BEAT, bass(rt + (12 if b == 3.25 else 0), l * BEAT), 0.36)
    if arp:
        n = 8 * arp
        for i in range(n):
            t = t0 + i * BAR / n; m = ch[(i * 3 + k) % 5] + 12 + 12 * (i % 8 == 5); g = 0.13 * (1 if i % 4 == 0 else .7)
            for e in range(3): put(bells, t + e * 0.45, pluck(m), g * 0.42 ** e, 0.6 * (-1) ** (i + e))
    if drum == 1:
        hit(t0, .8); hit(t0 + 2.5 * BEAT, .55)
    if drum >= 2:
        for b in (0, 1.5, 2.5) if drum == 2 else (0, 1, 2, 3): hit(t0 + b * BEAT, 1 if b == 0 else .85)
        for b in (1, 3) if drum == 3 else (2,): put(drums, t0 + b * BEAT, snap(), 0.55, 0.05)
    if drum:
        for i in range(16): put(drums, t0 + i * BEAT / 4, shaker(), (0.05, 0.11, 0.17, 0.11)[i % 4] * (0.6 if drum == 1 else 1), 0.35)

bar(0, cut=350, padg=.9); bar(1, cut=600)
bar(2, drum=0, low=1, arp=1, cut=700); bar(3, drum=1, low=1, arp=1, cut=900)
bar(4, drum=1, low=2, arp=1, cut=1000); bar(5, drum=2, low=2, arp=2, cut=1200)
bar(6, low=1, cut=500, padg=1.2)
for k in (7, 8, 9, 10): bar(k, drum=3, low=2, arp=2, cut=1900)
bar(11, drum=1, low=1, arp=2, cut=1100)
put(fx, 6.9 * BAR - 2.1, riser(2.2), 0.55); put(fx, 11.45 * BAR, riser(1.28), 0.4)
# the end: one long chord and a last phrase on glass
END = [50, 57, 60, 64, 65, 69]
x = tt(4.8); put(bed, 28.8, fade(sum(saw(hz(m), 4.8, 1300, d) for m in END for d in (-.004, .004)) * np.exp(-x * .5) * 0.045, 0.01, 1.5), 1.5)
put(bed, 28.8, fade(np.sin(2 * np.pi * hz(38) * x) * np.exp(-x * .8), 0.01, 1.5), 0.45)
for i, m in enumerate([81, 76, 77, 72, 74]): put(bells, 28.8 + (0, 1, 1.5, 2.5, 3.5)[i] * BEAT, glass(m, 2.2), 0.3 * .9 ** i, 0.4 * (-1) ** i)
for i, m in enumerate([74, 81, 77]): put(bells, (0.6, 1.8, 2.7)[i], glass(m, 2.2), 0.26, 0.4 * (-1) ** i)

# --- effects, on the picture's own cues
def tick(f=1900):
    t = tt(0.05); return fade(np.sin(2 * np.pi * f * t) * np.exp(-t * 130) + 0.5 * band(rng.standard_normal(len(t)), 2500, 8000) * np.exp(-t * 200))
SCALE = [74, 77, 79, 81, 84, 86]
for c in json.load(open(sys.argv[1])):
    t, name, v = c['t'], c['name'], int(c['v'])
    if name == 'rise': put(fx, 0, whoosh(1.3), 0.45); put(fx, 0.5, boom(), 0.6)
    elif name == 'bell': put(fx, t, shimmer(), 0.05)
    elif name == 'whoosh': put(fx, t - 0.1, whoosh(), 0.5)
    elif name == 'cards':
        for i in range(6): put(fx, t + i * 0.045, tick(1500 + 160 * i), 0.3, (i - 2.5) * .2)
    elif name == 'drop': put(fx, t, boom(1.6, 42), 0.75); put(fx, t, shimmer(1.5), 0.13)
    elif name == 'glass': put(bells, t, glass(SCALE[v]), 0.24, (v - 2.5) * .25)
    elif name == 'suck': put(fx, t - 0.35, whoosh(0.5), 0.12, (v - 2.5) * .25); put(bells, t, glass(SCALE[5 - v] - 12, .8), 0.12)
    elif name == 'big': put(fx, t, boom(), 0.8); put(fx, t, shimmer(), 0.26)
    elif name == 'step': put(fx, t, whoosh(0.5), 0.3, .3 * (-1) ** v); put(bells, t + .25, glass(SCALE[v] - 12, 1.0), 0.2)
    elif name == 'flick':
        put(fx, t, whoosh(1.5), 0.6)
        for i in range(5): put(bells, t + .15 + i * .17, glass(SCALE[i], .7), 0.13, (i - 2) * .3)
    elif name == 'click': put(fx, t, tick(), 0.5)
    elif name == 'open': put(fx, t, whoosh(1.1), 0.5); put(bells, t + .9, glass(69), 0.3)
    elif name == 'close': put(fx, t, whoosh(.9), 0.4)
    elif name == 'grid':
        for i in range(8): put(fx, t + .3 + i * .05, tick(1200 + 130 * i), 0.22, (i - 3.5) * .2)
    elif name == 'end': put(fx, t, boom(3.4, 34), 0.85); put(fx, t, shimmer(2.6), 0.24)

dry = drums * .8 + bed * duck[:, None] * .95 + bells * .9 + fx * .75
L_IR = int(SR * 2.8)                                        # a large, dark room
ir = rng.standard_normal((L_IR, 2)) * np.exp(-np.arange(L_IR) / SR * 2.4)[:, None]
n = 1 << int(np.ceil(np.log2(N + L_IR))); mix = dry.copy()
for ch in (0, 1):
    send = band(bells[:, ch] + fx[:, ch] * .45 + bed[:, ch] * .25 + drums[:, ch] * .1, 220, 6500)
    mix[:, ch] += np.fft.irfft(np.fft.rfft(send, n) * np.fft.rfft(band(ir[:, ch], 200, 5500), n), n)[:N] * 0.011
mix = np.tanh(mix * 1.1)
k = int(1.3 * SR); mix[-k:] *= np.linspace(1, 0, k)[:, None] ** 1.4
mix *= 0.89 / np.abs(mix).max()
with wave.open(sys.argv[2], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype('<i2').tobytes())
