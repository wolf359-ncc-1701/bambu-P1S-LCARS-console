"""Train an auxiliary short-wake spotter on generated words, never on room audio."""

import json
import random
import sys
from math import log
from pathlib import Path

import numpy as np
import soundfile as sf
import torch
import torch.nn as nn
import torch.nn.functional as F

if len(sys.argv) != 3 or sys.argv[2] not in ("quiet", "fan"):
    raise SystemExit("Usage: python train.py DATA_DIRECTORY {quiet|fan}")
noisy = sys.argv[2] == "fan"
root = Path(sys.argv[1])
torch.set_num_threads(4)
rng = np.random.default_rng(1353)
random.seed(1353)
torch.manual_seed(1353)
device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
L = 32 * 320
FREQ = 24
H = 64
dt = np.float32


def read(p):
    a, s = sf.read(p, dtype="float32")
    assert s == 16000
    k = np.flatnonzero(np.abs(a) > 0.008)
    a = a[max(0, k[0] - 160) : k[-1] + 160]
    return a / max(1.0e-4, np.max(abs(a)))


pos = [[], []]
neg = []
for r in json.loads((root / "spoken.json").read_text("utf-8-sig")):
    if r["n"] >= 76:
        continue  # hold out all joined examples
    a = read(root / r["file"])
    if r["expected"] == "wake":
        pos[int(r["voice"] == "Zira")].append(a)
    else:
        neg.append(a)
joined = [[], []]
for r in json.loads((root / "phrase.json").read_text("utf-8-sig")):
    stamps = [list(map(int, i.split("/"))) for i in r["times"].split(",") if i]
    en = int(r["v"] == "Zira")
    if len(stamps) < 2:
        continue
    starts = [ms for pos, ms in stamps if pos >= (8 if en else 2)]
    if not starts:
        continue
    x, s = sf.read(root / r["file"], dtype="float32")
    j = max(0, np.flatnonzero(abs(x) > 0.008)[0] - 180)
    n = starts[0] * 16 - j
    if n < 2100 or n > L - 320:
        continue
    joined[en].append((x[j:] / np.max(abs(x)), n))
print("labelled", [(len(z), np.median([p[1] for p in z])) for z in joined])
print(
    "training",
    device,
    [(len(g), min(len(a) for a in g), max(len(a) for a in g)) for g in pos],
    len(neg),
    flush=True,
)


def example():
    v = rng.random()
    y = 0
    sp = rng.uniform(0.82, 1.16)
    buf = np.zeros(L, dtype=dt)
    if v < 0.32:
        y = 1 + (rng.random() < 0.38)
        if rng.random() < 0.78:
            z, n = random.choice(joined[y - 1])
            end = L - int(rng.uniform(0, 2520))
            st = end - n / sp
            if st < -100:
                return example()
            buf = np.interp(
                (np.arange(L) - st) * sp, np.arange(len(z)), z, left=0, right=0
            ).astype(dt)
            if st > 300 and rng.random() < 0.12:
                lead = random.choice(neg)[-int(st) :]
                buf[int(st) - len(lead) : int(st)] = lead * rng.uniform(0.02, 0.32)
            return buf, y
        z = random.choice(pos[y - 1])
        a = np.interp(np.arange(0, len(z), sp), np.arange(len(z)), z)
        end = L - int(rng.uniform(-160, 2050))
        if len(a) > end + 400:
            return example()
        left = max(0, end - len(a))
        right = min(L, end)
        buf[left:right] = a[left - end + len(a) : right - end + len(a)]
        if end < L and rng.random() < 0.72:
            tail = random.choice(neg)[: L - end]
            buf[end : end + len(tail)] = tail * rng.uniform(0.3, 1.3)
        if left > 0 and rng.random() < 0.22:
            lead = random.choice(neg)[-left:]
            buf[left - len(lead) : left] = lead * rng.uniform(0.02, 0.5)
    elif v < 0.775:
        # Realistic onset with arbitrary amount of preceding quiet and following uninterrupted speech.
        z = random.choice(neg)
        start = int(rng.uniform(0, L * 0.8))
        buf = np.interp(
            (np.arange(L) - start) * sp, np.arange(len(z)), z, left=0, right=0
        ).astype(dt)
    elif v < 0.97:
        z = random.choice(neg)
        offset = int(rng.uniform(-0.10 * L, max(len(z) - 0.25 * L, 0.01)))
        a = z[max(0, offset) :][: int(L * sp) + 1]
        a = np.interp(np.arange(0, len(a), sp), np.arange(len(a)), a)[:L]
        at = int(rng.integers(max(1, L - len(a) + 1)))
        buf[at : at + len(a)] = a
    else:
        for _ in range(int(rng.integers(0, 5))):
            k = int(rng.integers(0, L - 600))
            buf[k : k + 600] += rng.normal(0, 0.32, 600) * np.hanning(600)
    return buf, y


def data(n):
    x, y = zip(*(example() for i in range(n)))
    return torch.from_numpy(np.stack(x)).to(device), torch.tensor(
        y, dtype=torch.long, device=device
    )


hz = np.linspace(0.0, 8000.0, 257)
bands = 700 * (
    np.exp(np.linspace(log(1 + 100 / 700), log(1 + 7400 / 700), FREQ + 2)) - 1
)
W = np.stack(
    [
        np.maximum(0.0, np.minimum((hz - a) / (b - a), (c - hz) / (c - b)))
        for a, b, c in zip(bands, bands[1:], bands[2:])
    ],
    axis=1,
)
mel = torch.tensor(W, dtype=torch.float32, device=device)
win = torch.hann_window(320, periodic=False, device=device)
net = nn.Sequential(
    nn.Linear(32 * FREQ, H),
    nn.ReLU(),
    nn.Dropout(0.22),
    nn.Linear(H, 32),
    nn.ReLU(),
    nn.Dropout(0.1),
    nn.Linear(32, 3),
).to(device)
op = torch.optim.AdamW(net.parameters(), lr=0.0025, weight_decay=0.012)


def feats(x, aug):
    n = x.shape[0]

    def r(a, b):
        return torch.empty((n, 1), device=device).uniform_(a, b)

    if aug:
        delay = random.randrange(150, 1900)
        x = x + F.pad(x[:, :-delay], (delay, 0)) * r(0, 0.46)
        x = x + r(-0.6, 0.6) * torch.roll(x, 1, 1)
        if noisy:
            # Independent broadband noise and harmonics of a variable fan speed.
            t = torch.arange(L, device=device) * 6.283185 / 16000
            tone = t * r(75, 300) + r(0, 6.28)
            fan = torch.sin(tone) + r(0.1, 0.75) * torch.sin(2 * tone + r(0, 6.28))
            fan += r(0, 0.4) * torch.sin(4 * tone + r(0, 6.28))
            fan += r(0.18, 1.1) * torch.randn_like(x)
            energy = x.square().mean(1, keepdim=True).clamp_min(0.0025)
            scale = (energy / fan.square().mean(1, keepdim=True)).sqrt()
            # Keep quiet rooms and short weak commands in the training mix.
            scale *= torch.where(
                r(0, 1) > 0.55, 10 ** r(-0.74, 0.05), 10 ** r(-3.4, -0.65)
            )
            x = (x + scale * fan) * 10 ** r(-1.2, 0)
        else:
            noise = torch.randn_like(x) * r(0.2, 1)
            t = torch.arange(L, device=device) * 6.283185 / 16000
            noise += torch.sin(t * r(90, 320)) * r(0.01, 1.2) + torch.sin(
                t * r(320, 1550)
            ) * r(0, 0.46)
            x = (x + noise * 10 ** r(-5, -0.98)) * 10 ** r(-1.2, 0)
    p = torch.fft.rfft(x.view(n, 32, 320) * win, n=512).abs().square() @ mel
    logp = torch.log(p + 0.00001)
    if aug:
        logp += torch.randn(n, 1, FREQ, device=device) * 0.48
        logp += torch.linspace(-1.0, 1.0, FREQ, device=device) * r(-2.1, 2.1).view(
            n, 1, 1
        )
    f = (logp - logp.mean(1, keepdim=True)).clamp(-8, 8) * 0.25
    if aug:
        fs = random.randint(0, 22)
        f[:, :, fs : fs + random.randint(0, 3)] = 0
        t0 = random.randint(0, 31)
        f[:, t0 : t0 + random.randint(0, 3), :] = 0
    return f.flatten(1)


X, Y = data(12288)
V, U = data(1536)
decays = (50, 85, 112, 130) if noisy else (32, 55, 78)
for ep in range(150 if noisy else 100):
    if ep in decays:
        op.param_groups[0]["lr"] *= 0.45
    if ep and ep % 10 == 0:
        X, Y = data(12288)
    net.train()
    for idx in torch.randperm(len(Y), device=device).split(256):
        out = net(feats(X[idx], True))
        loss = F.cross_entropy(out, Y[idx], weight=out.new_tensor([2.5, 1.0, 1.0]))
        op.zero_grad()
        loss.backward()
        op.step()
    if ep % 5 == 4:
        net.eval()
        with torch.no_grad():
            out = net(feats(V, True)).softmax(1)
            print(
                ep,
                "acc",
                float((out.argmax(1) == U).float().mean()),
                "fp",
                int((out[U == 0, 1:].max(1).values > 0.99).sum()),
                "recall",
                float((out[U != 0, 1:].max(1).values > 0.99).float().mean()),
                flush=True,
            )
        with (root / (sys.argv[2] + ".bin")).open("wb") as f:
            f.write(b"KWS1")
            for layer in net:
                if not isinstance(layer, nn.Linear):
                    continue
                w = layer.weight.detach().cpu().numpy()
                scale = np.max(abs(w), axis=1) / 127
                f.write(scale.astype(">f4").tobytes())
                f.write(layer.bias.detach().cpu().numpy().astype(">f4").tobytes())
                f.write(np.round(w / scale[:, None]).astype("i1").tobytes())

if noisy:
    # The application reads the two networks sequentially on service start.
    models = [(root / name).read_bytes() for name in ("quiet.bin", "fan.bin")]
    if not all(len(m) == 52092 and m[:4] == b"KWS1" for m in models):
        raise ValueError("Missing or incompatible weights")
    (root / "fast-wake.bin").write_bytes(b"".join(models))
