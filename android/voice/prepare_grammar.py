"""Rebuild the offline grammar when the LCARS command catalog changes.
python android/voice/prepare_grammar.py <extracted bilingual sherpa model directory>
Requires sherpa-onnx and pypinyin. Android uses the resulting text, never Python.
"""
import json
from pathlib import Path
import sys

from sherpa_onnx import text2token

here = Path(__file__).resolve().parent
model = Path(sys.argv[1])
cfg = dict(tokens=str(model / "tokens.txt"), lexicon=str(model / "en.phone"), tokens_type="phone+ppinyin")
catalog = json.loads((here / "../../frontend/src/lcars/voice/commands.json").read_text(encoding="utf8"))
output = here / "../app/src/main/assets/voice"
output.mkdir(parents=True, exist_ok=True)
# BELAY is absent from the model's CMU phone dictionary.
extra = {"BELAY THAT": "B IH0 L EY1 DH AE1 T"}
vocab = {s.split()[0] for s in (model / "tokens.txt").read_text(encoding="utf8").splitlines()}
words = {t.upper(): action for action, phrases in catalog.items() for t in phrases}
assert len(words) == sum(map(len, catalog.values())), "duplicate phrase"
texts = [t for t in words if t not in extra]
phonemes = text2token(texts, **cfg)
assert len(phonemes) == len(texts), "missing pronunciation"
mapping = {t: " ".join(seq) for t, seq in zip(texts, phonemes)}
mapping.update(extra)
table = {}
for text, action in words.items():
    seq = mapping[text]
    if text.startswith("调"):
        # Both pronunciations occur in offline Mandarin speech engines.
        table[seq] = action
        seq = seq.replace("d iào ", "t iáo ", 1)
    assert set(seq.split()) <= vocab
    if seq in table and table[seq] != action:
        raise ValueError(f"Conflicting commands for {text}")
    table[seq] = action
# A detector otherwise treats a command inside "don't turn on the lights" as a request.
# Include the Mandarin tone change before a fourth tone, plus longer negative forms.
veto = ["不要", "不用", "请别", "别再", "不想", "DO NOT", "NEVER", "NOT NOW", "THE LIGHTS ARE"]
vetoes = [" ".join(p) for p in text2token(veto, **cfg)] + ["b ú y ào", "b ú y òng", "DH AH0 L AY1 T S ER0"]
grammar = "".join(f"{p} :3.1 #0.12 @veto\n" for p in dict.fromkeys(vetoes))
grammar += "j ìn zh ǐ :3.8 #0.1 @veto\n"
for prefix in ["b ú y ào", "b ù y ào", "b ú y òng", "b ié", "j ìn zh ǐ"]:
    starts = ["d ǎ k āi", "g uān b ì", "k āi", "g uān"]
    grammar += "".join(f"{prefix} {suffix} :3.1 #0.1 @veto\n" for suffix in starts)
# "Computer, open" can resemble a short isolated "don't". Detect the following verb too.
verbs = text2token(["OPEN", "TURN", "CLOSE", "MUTE", "PLAY", "PAUSE", "SHOW", "ENABLE", "DISABLE", "GO", "STOP"], **cfg)
for prefix in ["D OW1 N T", "D UW1 N AA1 T"]:
    for seq in verbs:
        grammar += f"{prefix} {' '.join(seq)} :2.5 #0.23 @veto\n"
grammar += "".join(f"{k} @{v}\n" for k, v in table.items())
grammar += """CH EY1 M B ER0 T EH1 M P ER0 AH0 CH ER0 @chamber
CH EY1 M B ER0 T EH1 M P ER0 CH ER0 @chamber
M IH1 N IH0 M AH0 M B R AY1 T N AH0 S @lowBright
R IY0 S T AO1 R V AA1 L Y UW0 M @unmute
P L EY1 M Y UW1 Z AH0 K @mediaPlay
P AO1 Z M Y UW1 Z AH0 K @mediaPause
P AA1 Z M Y UW1 Z IH0 K @mediaPause
P AO1 S M Y UW1 Z IH0 K @mediaPause
P AO1 Z M Y UW1 Z IY0 K @mediaPause
"""
# Stop before the lamp keyword can fire in "不需要关仓灯", "don't lights off" or
# "not turn on the lights". A high score on the shared Mandarin prefix rejects
# unrelated phrases. Keep that phrase below the other negations' score.
grammar += """b ù x ū y ào :2.8 #0.11 @veto
D OW1 N T L AY1 T :3.2 #0.13 @veto
N AA1 T L AY1 T :3.8 #0.09 @veto
N AA1 T T ER1 N :3.0 #0.12 @veto
N AA1 T ER1 N :3.1 #0.12 @veto
N AA1 T L AY1 :3.2 #0.12 @veto
"""
# Mandarin sandhi in 声音大一点 can otherwise leave only the shorter 暗一点 match.
grammar += "sh ēng y īn d à y ì d iǎn :3.1 #0.09 @volumeUp\n"
# Distinguish 我要 / 我想 from 不要 / 不想 and keep the 不 in a question
# from becoming a stand-alone veto. These fragments must never authorize a
# keyword action (including in fixed-only mode). With ASR the entire sentence
# still has to match, and any actual negation remains a veto.
for phrase in ("w ǒ y ào", "w ǒ x iǎng", "n éng b ù n éng", "r è b ù r è", "k ě b ù k ě y ǐ"):
    grammar += phrase + " :2.8 #0.14 @cancel\n"
for line in grammar.splitlines():
    assert set(line.split(" @")[0].split(" :")[0].split()) <= vocab, line
(output / "commands.txt").write_bytes(grammar.encode("utf8"))
# Keep the two languages on the same wake detector. The short Mandarin wake needs
# a shorter replay tail so that 脑 cannot be decoded as part of a veto phrase.
wake = ["COMPUTER", "COMPUTING", "COMMUTER", "电脑",
        "电烙铁", "电钮", "电暖", "电闹钟", "变老", "电量", "电池", "点亮", "COME PETER"]
patterns = text2token(wake, **cfg)
assert len(patterns) == len(wake)
triggers = {"COMPUTER": "@computer", "电脑": ":1.4 #0.31 @diannao"}
# Give close Mandarin negatives comparable weight when accepting a softer 电脑.
for word in ("电钮", "电闹钟", "变老"):
    triggers[word] = ":1.65 #0.30 @ignore"
wake_lines = [" ".join(p) + " " + triggers.get(word, "@ignore") for word, p in zip(wake, patterns)]
# Contrast 电烙铁 / 电闹钟, 颠倒, 电动, 我的电脑 and "computerized". Do not
# turn them into wake aliases when the user increases sensitivity.
wake_lines += [
    "d iàn l ào :2.6 #0.14 @ignore",
    "d iàn n ào :2.25 #0.18 @ignore",
    "d iān d ǎo :2.2 #0.18 @ignore",
    "d iàn d òng :2.2 #0.18 @ignore",
    "w ǒ d e d iàn :2.5 #0.20 @ignore",
    "K AH0 M P Y UW1 T ER0 AY2 Z D :2.3 #0.20 @ignore",
]
(output / "wake.txt").write_bytes(("\n".join(wake_lines) + "\n").encode("utf8"))
print(f"{len(catalog)} actions, {len(table)} pronunciations")
