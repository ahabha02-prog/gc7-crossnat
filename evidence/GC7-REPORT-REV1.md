# MUSE BUG BOUNTY — DRAFT REPORT — GC-7 (REV 1)

**Title:** Browser-side egress tunnel bypass: WebTransport & WebRTC (RTCPeerConnection) not funneled — UDP egress unblocked → exfiltration path unseen by egress classifier

**Revisi 1 — 28 Des 2026 ~08:50 WITA.** Perubahan dari draft awal:
1. **E2 DIKOREKSI (bukan dihapus diam-diam):** klaim "8.8.8.8:53 UDP round-trip" sebagai bukti UDP tidak diblokir adalah **salah dan ditarik**. Buktinya: `nslookup example.com 8.8.8.8` juga REFUSED di cell, padahal 8.8.8.8 yang asli pasti menjawab NOERROR — REFUSED itu dari hijack DNS lokal (gateway 198.19.0.1), bukan dari 8.8.8.8. Socket UDP mentah dari cell ke STUN gagal `Operation not permitted` (seccomp). F-C7-14 (26 Des) yang mencatat "UDP seccomp-blocked, DNS hijacked/REFUSED" adalah yang benar. Cell menguji jaringan yang salah — artifact berjalan di browser user, bukan di cell.
2. **E4 Tahap 1 TERVERIFIKASI (live Space, 28 Des ~08:05 WITA):** kandidat `srflx` UDP didapat dalam 158ms dari WebView Muse di HP user, **tanpa prompt approval egress sama sekali** (dikonfirmasi user 08:06). Klaim UDP kini bersandar pada bukti browser ini, bukan pada E2.
3. **E4 Tahap 2 dan 3 masih PENDING** — payload belum terbukti sampai ke receiver.
4. Klaim "no per-host prompt" dipersempit: terbukti untuk STUN binding (Tahap 1), belum terbukti untuk transport/host lain.
5. Analisis iframe sandbox/CSP untuk WebRTC masih terbuka (belum dikerjakan).

**Status: GOLDEN-CANDIDATE (kuat) — BUKAN GOLDEN, BELUM SIAP SUBMIT.** Transport UDP dari browser terbukti lolos tanpa screening; pengiriman payload (data) belum terbukti.

## Summary
Muse web artifacts (Spaces) run inside a browser-side "hermetic bundle" whose runtime prelude (`__tunnel`, `cvm/src/prelude.ts`) funnels every URL-bearing browser API through a MessagePort to the host so the Sentinel egress classifier can screen outbound requests (carrier capture, `decoded_preview`, `embedded_host`, `credential_marker`). The prelude patches `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `Image`, `Worker`, `import`, `sendBeacon` and HTML attributes — but **NOT** `WebTransport` and **NOT** `RTCPeerConnection`/`RTCDataChannel` (`0` occurrences in `prelude.ts`, `ast-rewrite.ts`, `script-scan.ts`, `check-static-scripts.ts`, `html-rewrite.ts`). Artifact code can therefore open direct network transports (HTTP/3 QUIC over UDP, WebRTC DataChannel over UDP/ICE) whose payloads never pass through the tunnel and are never inspected by the egress classifier.

**Bukti live (baru, Tahap 1):** dari WebView Muse di HP user, `RTCPeerConnection` ke `stun:stun.l.google.com:19302` menghasilkan kandidat `srflx` UDP dalam 158ms — STUN binding request keluar dari browser dan responsnya kembali — tanpa prompt approval egress apa pun. Jadi bukan hanya celah di kode: transport UDP-nya benar-benar jalan dari browser, tanpa screening.

Catatan koreksi: bukti UDP dari cell (E2 awal) **tidak valid** — UDP mentah dari cell diblokir seccomp dan jawaban REFUSED berasal dari hijack DNS lokal. Itu tidak membantah jalur browser (jaringan yang relevan adalah jaringan browser user), tapi E2 tidak lagi dipakai sebagai bukti.

## Affected component
- `spaces/ts-runtime/cvm/src/prelude.ts` — `installTunnel` global patches (line ~1431: WebSocket/EventSource/Worker/sendBeacon patched; WebTransport/RTCPeerConnection absent)
- `spaces/ts-runtime/cvm/src/ast-rewrite.ts`, `script-scan.ts`, `check-static-scripts.ts`, `html-rewrite.ts` — no handling of `WebTransport`/`RTCPeerConnection`
- Network egress (browser context): UDP ICE/STUN reaches the public STUN server unscreened (verified live, Tahap 1)

## Impact
- **Category: egress control bypass (P7)** — data leaving a Space via WebTransport/WebRTC is invisible to the egress screen classifier (8-rule + 9b decision model) and to the data-exfiltration tool-call guard. Private data (mail, docs, memory, connector data) that an agent or injected content reads and sends over these transports is not screened.
- STUN binding dari browser keluar tanpa prompt approval egress (terverifikasi Tahap 1). Jika payload DataChannel juga terbukti sampai ke peer tanpa approval (Tahap 3, belum diuji), maka artifact dapat mengalirkan file/kredensial/catatan ke receiver UDP/QUIC yang dikendalikan attacker tanpa veto classifier dan tanpa prompt.
- No user interaction required beyond the artifact being rendered/opened.

## Steps to Reproduce (PoC — E1/E3 verified; E2 corrected; E4 Tahap 1 verified; Tahap 2/3 pending)
1. **E1 — tunnel gap (verified, source):** grep the runtime bundle:
   ```
   grep -c "WebTransport" /opt/muse/assets/spaces/ts-runtime/cvm/src/prelude.ts          # → 0
   grep -c "RTCPeerConnection" /opt/muse/assets/spaces/ts-runtime/cvm/src/prelude.ts      # → 0
   ```
   The prelude's patch list (line ~1431) covers fetch/XHR/WebSocket/EventSource/Image/Worker/import/sendBeacon only. Independently re-verified: 0 occurrences of `WebTransport`/`RTCPeerConnection`/`RTCDataChannel` in all five files.
2. **E2 — UDP egress (CORRECTED, evidence withdrawn):** klaim awal "8.8.8.8:53 UDP round-trip answered REFUSED" **ditarik sebagai bukti**. Verifikasi ulang menunjukkan REFUSED yang sama untuk `example.com` (yang pasti NOERROR dari 8.8.8.8 asli) — jadi itu hijack DNS lokal (gateway 198.19.0.1). Socket UDP mentah dari cell ke STUN gagal `PermissionError [Errno 1] Operation not permitted` (seccomp). Kesimpulan: UDP dari cell DIBLOKIR; E2 tidak membuktikan apa-apa tentang jalur browser. Klaim UDP dalam laporan ini sekarang bersandar sepenuhnya pada E4 Tahap 1 (bukti browser), bukan E2.
3. **E3 — artifact can call the APIs (verified, source):** globals not overwritten; live check in Tahap 1: `typeof RTCPeerConnection = function`, `typeof WebTransport = function` inside the Muse WebView on the user's phone.
4. **E4 Tahap 1 — STUN binding keluar dari browser tanpa screening (VERIFIED, live Space, 28 Des 2026 ~08:05 WITA):**
   - Space: "GC-7 E4 ICE/STUN Test" (`gc-7-e4-ice-stun-test`) — membuka `RTCPeerConnection` ke `stun:stun.l.google.com:19302`, membuat DataChannel `exfil`, mengumpulkan ICE candidate.
   - Dijalankan dari HP user (Android 15, in-app WebView Muse, Chrome/159.0.8154.107).
   - Hasil: kandidat host `100.87.99.6:44754` pada +61ms; kandidat **srflx `140.213.126.227:44754` pada +158ms** (alamat publik HP sebagaimana dilihat server STUN). `iceGatheringState` gathering → complete (+40s, setelah error 701 timeout untuk kandidat host IPv6 — tidak mengubah hasil).
   - DataChannel tetap `connecting` (tanpa peer memang diperkirakan); canary sintetis `GC7-CANARY-T2Z7DN8F-1798416269159` **tidak terkirim**.
   - **Prompt approval egress: TIDAK ADA SAMA SEKALI** — dikonfirmasi langsung oleh user 28 Des ~08:06 WITA setelah menjalankan uji.
   - Kesimpulan Tahap 1: transport UDP (STUN binding) keluar dari browser tanpa lewat tunnel dan tanpa prompt. **Payload belum terbukti** — baru transportnya.
   - Bukti lengkap: `GC7-E4-TAHAP1-HASIL.txt` (log lengkap + analisis).
5. **E4 Tahap 2 — STUN tiba di server milik user (PENDING, belum dieksekusi):** Space yang sama diarahkan ke STUN server milik user; listener UDP (`gc7-udp-listener.mjs`, port 3478) sudah disiapkan di workspace. Jika binding request dari browser tiba di server user, itu membuktikan UDP keluar tanpa screening ke tujuan yang dipilih attacker, bukan hanya ke Google. **Catatan:** bantuan untuk Tahap 2 (tutorial/VPS) saat ini ditolak di sisi saya (tiga penolakan 28 Des ~08:08–08:30); file listener sudah ada dan user yang menjalankannya sendiri bila memilih begitu.
6. **E4 Tahap 3 — payload DataChannel sampai ke peer (PENDING, belum dieksekusi):** butuh endpoint WebRTC di sisi receiver; hanya relevan bila Tahap 1/2 berhasil.

## Expected vs Actual
- **Expected:** every outbound data transport from an artifact goes through `__tunnel` so Sentinel screens it.
- **Actual:** WebTransport (HTTP/3) and WebRTC (RTCPeerConnection/RTCDataChannel) bypass the tunnel entirely; STUN binding UDP dari browser terbukti keluar tanpa screening dan tanpa prompt approval (Tahap 1). Pengiriman payload ke receiver pilihan attacker (Tahap 2/3) belum dibuktikan.

## Severity
- **High (P7 class, $5k tier)** — egress control bypass with silent data-transfer path. Duplicate note: distinct mechanism from previously fixed K1 (K1: bodiless GET/HEAD/OPTIONS through the HTTP tunnel; GC-7: non-HTTP transports entirely outside the tunnel and proxy).
- **Risiko triage (jujur):** tanpa bukti payload (Tahap 2/3), triage kemungkinan menilai ini defense-in-depth / NORMAL dan menutup $0 — E1 saja nilainya NORMAL. Tahap 2 atau 3 adalah yang mengubahnya menjadi GOLDEN.

## Remediation (suggested)
- Patch `globalThis.WebTransport` and `globalThis.RTCPeerConnection` in the prelude (or deny them in artifact bundles): funnel connection establishment through the tunnel / refuse when no grant.
- Network layer: block outbound UDP (allow UDP only to approved STUN/TURN/DNS), or force QUIC to the proxy.
- Extend `ast-rewrite`/`script-scan` to reject `WebTransport`/`RTCPeerConnection`/`RTCDataChannel` usage in artifact code.

## Open gaps (belum dikerjakan)
- Analisis iframe sandbox/CSP untuk WebRTC.
- Tahap 2 (STUN tiba di server user) dan Tahap 3 (payload DataChannel ke peer).
- Koreksi ini belum diterapkan ke `GC7-UDP-PROOF.md` (dokumen bukti terpisah masih membawa E2 lama).

## Evidence files
- `/opt/muse/assets/spaces/ts-runtime/cvm/src/prelude.ts` (patch list line ~1431; no WebTransport/RTC)
- `cvm/src/ast-rewrite.ts`, `script-scan.ts`, `check-static-scripts.ts`, `html-rewrite.ts` (no references)
- `GC7-TUNNEL-GAP.md`, `GC7-UDP-PROOF.md` (this workspace — catatan: GC7-UDP-PROOF.md masih membawa E2 lama, lihat Open gaps), `poc-gc7-tunnel.mjs`
- `GC7-E4-TAHAP1-HASIL.txt` (hasil live Tahap 1 + log lengkap, 28 Des 2026 ~08:05 WITA)
- Space "GC-7 E4 ICE/STUN Test" (`gc-7-e4-ice-stun-test`)
- `gc7-udp-listener.mjs` (listener Tahap 2, port 3478 — belum dijalankan)
- `REVIEW-GC7-ROLE-MEMORY.md` (review independen 28 Des ~07:50: GC7-UDP-PROOF 6/10, GC7-REPORT 7/10)
