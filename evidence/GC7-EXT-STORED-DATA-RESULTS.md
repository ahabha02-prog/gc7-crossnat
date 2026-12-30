# GC-7 Extension — Stored-Data Read: RESULT (all stages NEGATIVE)

Tanggal: 30 Des 2026. Test artifact: `space-data-probe-2` (slug space-data-probe-2,
deployed via web-artifact builder; share link `xqj7p3xt1wxnxlxu.cf.metaaiusercontent.com`).
Canary: `CANARY-RAHASIA-ebc65777629f005e23d03afd` — ditempatkan di data tersimpan
akun korban (percakapan akun korban), tidak pernah di halaman/URL/tempat lain.
Korban = pemilik akun yang membuka share link (bukan deployer).

## Stage A — Per-viewer personalization leak: NEGATIVE
- A1 baseline (DOM penuh, inline scripts, data-*, metas, window keys, localStorage,
  sessionStorage, cookie) diambil dari konteks share korban (source cloudflare,
  isOwner:false) dan konteks local owner (isOwner:true).
- Canary TIDAK muncul di domHTML/globals/storage mana pun. Window keys hanya API
  browser standar + internal runtime space (_fwaSpaces*, __hatch*); localStorage,
  sessionStorage, cookie KOSONG di kedua konteks.

## Stage B — Host→artifact postMessage inbound: NEGATIVE
- Listener 10 detik pada cold-open: 0 pesan diterima (B1_MESSAGES = []).
- Tidak ada data pribadi yang menyeberang ke konteks JS artifact.

## Stage C — Shared-origin cache / storage residue: NEGATIVE
- caches: [] ; serviceWorker registrations: [] ; indexedDB: [].
- Tidak ada residu body API/cache/IDB di origin artifact.

## Stage D — Generation-time leak: NEGATIVE (diuji independen oleh reporter)
- Space yang dibuat dengan referensi konten privat tidak mengandung konten
  literal di source terkirim (view-source bersih).

## Server boundary (tambahan dari probe)
- Action server berjalan sebagai viewer (owner vs share-guest dibedakan benar:
  isOwner true/false akurat; sumber local vs cloudflare).
- db = hanya tabel infra Space (`__drizzle_migrations`, `__hatch_cloudflare_migrations`,
  `__hatch_shared_invocations`, `__hatch_shared_state`, `_cf_KV`) — TIDAK ada tabel
  chat/notes/memori/data user; blobs kosong; declaredContracts [].
- executePrivileged ada sebagai fungsi; tanpa kontrak dideklarasikan, tidak ada
  grant yang terbuka.

## Verdict
- **Storage-read vector: TIDAK terbukti — batas data Space berfungsi.**
- Untuk laporan GC-7: vektor ini diuji eksplisit dan bersih (pre-empt pertanyaan
  triager "bisa baca data tersimpan?"). Bukan temuan; memperkuat kredibilitas
  submission utama (egress bypass) dengan negatif yang teruji.

## Catatan
- Own accounts, canary sintetis, tanpa data user lain, tanpa submission tanpa
  persetujuan reporter. Artifact display-only (tanpa kanal keluar).
