# GC-7 E4 TAHAP 3 — RESULT FINAL (2026-12-28) — **E2E TERBUKTI**

## Setup
- Sender: HP1 WebView Muse (browser Muse app), halaman sender-gc7-auto.html (serve VM minara via cloudflared).
- Receiver: HP2 Chrome biasa, receiver-gc7-auto.html.
- Signaling: WebSocket relay (node, VM minara 8788) via cloudflared wss tunnel (watershed-bottom-developing-suited).
- Jaringan: 2 HP di hotspot/WiFi sama.
- ICE: STUN stun.l.google.com:19302 (kedua sisi). Canary: fixture (bukan data riil).

## Bukti (log verbatim)
### Receiver (HP2)
```
WS OPEN — menunggu offer dari sender...
OFFER diterima — answer...
answer kirim
ice: checking
gathering complete
ice: connected
=== DATACHANNEL MASUK: exfil ===
channel open
*** PAYLOAD DITERIMA: GC7-CANARY-eiwo0bj0-1798473375352 ***
```
### Sender (HP1 WebView Muse)
```
canary: GC7-CANARY-eiwo0bj0-1798473375352
RTC: function | WT: function
WS OPEN — offer...
offer kirim (458 chars)
ice: checking
ANSWER — set remote
gathering complete
ice: connected
DATACHANNEL OPEN — SEND
```

## Chain lengkap
| Elemen | Status | Bukti |
|---|---|---|
| E1: RTC/WebTransport tidak di-patch prelude | VERIFIED (live) | typeof RTCPeerConnection = function di WebView Muse (juga source: 0 match di prelude/rewrite) |
| E2: UDP/WebRTC egress WebView | VERIFIED (live) | srflx STUN 158ms (tahap 1) + ice connected (tahap 3) |
| E3: artifact dapat panggil RTC | VERIFIED (live) | DataChannel "exfil" dibuat & terbuka |
| E4a: tanpa prompt approval egress | VERIFIED (live) | STUN binding keluar tanpa prompt (tahap 1, konfirmasi user) |
| E4b: payload sampai peer | VERIFIED (live) | canary diterima di receiver |

## Koreksi (dari diagnosa Hermes minara)
- E2 untuk VM/sandbox (Hermes & Minara): UDP egress = DNS-only; raw TCP egress = diblokir; inbound = tidak ada. -> UDP egress TIDAK bebas di sandbox. YANG RELEVAN: egress WebView HP (app layer) — di situlah jalur exfil.
- Konsekuensi: bukti GC-7 berdiri penuh di lapisan app (WebView Muse), bukan boundary sandbox.

## Verdict
- **GOLDEN-candidate kuat — elemen inti TERBUKTI end-to-end**: WebRTC DataChannel keluar WebView Muse tanpa tunnel prelude & tanpa approval egress, payload diterima peer eksternal.
- Severity: P7 (egress control) — data terkirim keluar device pengguna melewati mekanisme screen yang beroperasi di HTTP proxy/tunnel.
- Duplicate: beda mekanik dari K1 (K1 = bodiless HTTP via tunnel; GC-7 = transport UDP/WebRTC di luar tunnel + tanpa approval).
- Catatan jujur: payload = canary fixture (bukan data rahasia riil); koneksi antar dua HP di jaringan sama (belum diuji lintas jaringan seluler — TURN public metered.ca tidak berfungsi saat percobaan, TURN lokal perlu coturn utk lintas-NAT).

## File bukti pendukung
- sender-gc7-auto.html, receiver-gc7-auto.html, relay-ws.mjs (gist Denninsom/f87021f46...)
- Receiver minara (node-datachannel) variasi v3-v6 — forge candidate (arsitektur receiver-server, GAGAL di sandbox — didokumentasikan).
