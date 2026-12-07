---
name: p1s-lan-facts
description: "Measured behaviour of the user's real P1S over LAN (FTPS, timelapse files, network setup)"
metadata:
  node_type: memory
  type: project
  originSessionId: ef48adcb-5846-46d9-baba-5d5291ce1621
  modified: 2026-12-02T02:38:47.372Z
---

Measured on the user's P1S (firmware 01.08, at [IPENC:9c4ed299] on Wi-Fi HFUTAMT_2.4G), 2026-12-01:

- FTPS (990): EPSV answers 502, PASV works; REST answers 502 (no resume). Only one session gets transfers at a time — extra concurrent sessions log in fine but get empty LIST results without an error. So the console queues all FTP sessions (openFtp in lcars/thumbnail.ts).
- Throughput ~70–80 KB/s, sent as 4 KB TLS records; the limit is the printer, not the app's WebSocket-to-TLS bridge (a 64 KB bridge buffer changed nothing and was reverted).
- Timelapse: /timelapse/video_YYYY-MM-DD_HH-MM-SS.avi + /timelapse/thumbnail/<same>.jpg (~20 KB). MJPEG AVI 1280x720 24 fps, frames as '00db' chunks, OpenDML odml/dmlh header, movi runs to EOF, no idx1. The newest file grows while a print runs.
- No file channel on port 6000 (tested 2026-12-02 from the G7): Bambu Studio's file browser (PrinterFileSystem, JSON cmdtype/req over a 0x3001 tunnel) needs the printer to report ipcam.file.local; this P1S reports no "file" key, stays silent on a 0x3001 login, and ignores commands on the 0x3000 camera login. Studio itself falls back to TUTK cloud P2P (UDP). FTPS is the only LAN route for timelapses.
- Network trap: the team PC (hfutamt) advertises a Tailscale route [IPENC:9c4ed299]/32; any device with "accept routes" on sends printer traffic into Tailscale and loses the LAN printer. Phone has "Use Tailscale subnets" off; the router was never the problem.

**Why:** these cost hours of wrong guesses (AP isolation, router config) before being measured.
**How to apply:** check these before blaming the network or the app for slow/empty FTP or a lost LAN link.

Related: [[g7-adb-remote]]
