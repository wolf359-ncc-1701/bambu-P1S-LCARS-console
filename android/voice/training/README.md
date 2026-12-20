# Local short wake words

The base keyword spotter listens for **电脑** and **Computer** at every sensitivity. Above 50%, `VoiceFastWake` also checks whether a short, joined utterance begins with a wake word. It can only emit a wake event. It has no command, number, network or device interface.

## Rebuild

Use PowerShell 7 on Windows with the System.Speech voices Microsoft Huihui, Yaoyao, Kangkang and Zira Desktop installed. Use Python 3.11 with numpy, soundfile and PyTorch. Run from the repository root with a new scratch directory **outside** the checkout.

```powershell
$data = Join-Path ([IO.Path]::GetTempPath()) ("lcars-wake-" + [guid]::NewGuid())
$src = "android/voice/training"
pwsh -NoProfile -File "$src/words.ps1" -OutputDirectory $data
pwsh -NoProfile -File "$src/phrases.ps1" -OutputDirectory $data
python "$src/train.py" $data quiet
python "$src/train.py" $data fan
Get-FileHash "$data/fast-wake.bin"
```

The second run concatenates the two quantized networks in quiet/fan order. The Android asset is `android/app/src/main/assets/voice/fast-wake.bin` (104,184 bytes). Rebuilding the app uses the checked-in weights and does not require Python training, generated WAVs, an account or a microphone. CUDA is optional. Different SAPI voices, PyTorch builds or CUDA kernels can change the resulting bytes, even with the fixed seed.

## Data and evaluation

- `words.ps1` reads `acoustic.txt` in line order. Lines 1–75 supply 12 isolated positives and 429 negative examples across the selected rates and voices. Lines 76 onward are joined test commands, excluded from training. Keep that split intact when editing the file.
- `phrases.ps1` creates 576 other joined utterances. Speech progress timestamps mark the transition from the keyword to the next word. Training varies speed, level, reflections and noise. The fan run adds harmonics and broadband noise with variable gain.
- A 640 ms window is represented by 32 non-overlapping 20 ms frames with 24 log-mel bands. Two 64/32-unit hidden layers produce three scores. The first 80 ms determine which network to evaluate. Silence, steady noise and isolated peaks cannot qualify alone. The same label must clear its margin on three successive evaluations.
- The Java tests load the actual asset, reject truncated files, exercise reset, and check synthetic noise at several sensitivity levels. Before replacing weights replay joined and separated commands, speech with pauses, negations, questions and near-homophones through the complete detector. Count wake events separately from correct commands and unintended actions. Synthetic voices and repeated distractors are regression checks. Measure end-to-end latency and false wakes per hour separately on real hardware with consent.

Neither generated speech nor room recordings are shipped as training data.
