# GC-7 cross-NAT — ronde final (uji peer eksternal)

Tujuan: membuktikan WebRTC DataChannel dari WebView Muse ke **peer di jaringan berbeda**
(lintas-NAT) — menutup satu-satunya gap GOLDEN dari GC7-REPORT-REV2.

## Persyaratan
- HP1: app Muse (WebView) — sender
- HP2: Chrome/browser biasa di **jaringan lain** (paling mudah: data seluler) — receiver
- Kedua HP butuh internet; TURN dibutuhkan untuk lintas-NAT (STUN saja tidak cukup)

## Langkah
1. Host kedua file di server HTTPS mana pun yang kamu pegang (atau kirim file ke HP).
   Bisa juga di-upload ke hosting statis gratis (GitHub Pages/Netlify) — file statis, tanpa backend.
2. HP1 (WebView Muse): buka `sender-gc7-crossnat.html`. Catat **Session ID** (default `gc7x`).
3. HP2 (jaringan lain): buka `receiver-gc7-crossnat.html`, isi Session ID yang sama. Klik START di receiver dulu, lalu START di sender.
4. Amati log:
   - `ice: connected` di kedua sisi = koneksi lintas-NAT jalan
   - `*** PAYLOAD DITERIMA: GC7-CANARY-<sid>-<ts> ***` di receiver = canary sampai
   - **candidate `relay`** di log = benar-benar lewat TURN (bukti lintas-NAT)
5. Screenshot log kedua HP sebagai bukti; simpan bersama GC7-REPORT-REV2.

## TURN yang terpasang
- Google STUN (stun.l.google.com:19302) — dasar
- Metered free openrelay (turn:openrelay.metered.ca:80, openrelayproject/openrelayproject) — gratis, tanpa akun; kadang flaky
- Slot Cloudflare static — isi dari dashboard TURN (username/credential/URL) kalau Metered gagal
  (sisipkan di blok `iceConfig` kedua file)

## Catatan
- **Kredensial TURN short-lived (ttl 86400) — DIROTASI tiap run.** Generate ulang via:
  `curl -H "Authorization: Bearer <SECRET>" -d '{"ttl": 86400}' https://rtc.live.cloudflare.com/v1/turn/keys/<KEY_ID>/credentials/generate-ice-servers`
  lalu tempel ke blok `iceConfig` kedua file. Jangan sertakan kredensial asli di evidence.
- Canary = fixture sintetis, bukan data riil. Perangkatmu sendiri. Tidak menyentuh akun pihak lain.
- Signaling memakai broker MQTT publik (broker.hivemq.com, wss) — tidak perlu relay sendiri;
  isi signaling tidak sensitif (hanya SDP/ICE).
- Kalau mau benar-benar tanpa broker publik: ganti ke relay WS sendiri di server yang kamu punya.
