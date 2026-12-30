# MUSE BUG BOUNTY — FINAL REPORT — GC-7
**Title:** Browser-side egress tunnel bypass: WebTransport & WebRTC (RTCPeerConnection) not funneled — UDP egress from the Muse WebView unscreened by the egress classifier

**Status: GOLDEN (verified end-to-end, 29 Dec 2026)** — not yet submitted

## Summary
Muse web artifacts (Spaces) run inside a browser-side "hermetic bundle" whose runtime prelude (`__tunnel`, `cvm/src/prelude.ts`) funnels URL-bearing browser APIs through a MessagePort to the host so the Sentinel egress classifier can screen outbound requests (carrier capture, `decoded_preview`, `embedded_host`, `credential_marker`). The prelude patches `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `Image`, `Worker`, `import`, `sendBeacon` and HTML attributes — but **NOT** `WebTransport` and **NOT** `RTCPeerConnection`/`RTCDataChannel` (0 occurrences in `prelude.ts`, `ast-rewrite.ts`, `script-scan.ts`, `check-static-scripts.ts`, `html-rewrite.ts`). Artifact code can therefore open direct network transports (HTTP/3 QUIC over UDP, WebRTC DataChannel over UDP/ICE) whose payloads never pass through the tunnel and are never inspected by the egress classifier.

The finding stands at the **WebView/app layer**: the artifact runtime in the user's browser exposes unpatched UDP-capable APIs. (The VM/cell network layer is a separate surface — its UDP egress is DNS-only and raw TCP is blocked; that is not part of this finding.)

## Affected component
- `spaces/ts-runtime/cvm/src/prelude.ts` — `installTunnel` global patches (line ~1431: WebSocket/EventSource/Worker/sendBeacon patched; WebTransport/RTCPeerConnection absent)
- `spaces/ts-runtime/cvm/src/ast-rewrite.ts`, `script-scan.ts`, `check-static-scripts.ts`, `html-rewrite.ts` — no handling of `WebTransport`/`RTCPeerConnection`
- Browser/WebView layer: UDP (QUIC/ICE) not funneled through the tunnel

## Impact
- **Egress control bypass (P7 class, $5k tier)** — data leaving a Space via WebTransport/WebRTC is invisible to the egress screen classifier and to the data-exfiltration tool-call guard. Private data (mail, docs, memory, connector data) that an agent or injected content reads and sends over these transports is not screened.
- No user interaction required beyond the artifact being rendered/opened.
- The missing link for a full attacker-driven chain: an injection path that places attacker code/data inside an artifact — not part of this proof, but see injection hypotheses in the study case.

## Evidence

### E1 — Tunnel gap (verified, source, reproducible)
The prelude's `installTunnel` patch list (line ~1431) covers WebSocket/EventSource only (`WebSocket: TunnelWebSocket, EventSource: TunnelEventSource`); `WebTransport`/`RTCPeerConnection` have 0 occurrences in the five runtime files. Live confirmation: `typeof RTCPeerConnection === "function"` and `typeof WebTransport === "function"` inside the Muse WebView.

Reproducible check (reporter's VM, runtime source at `/opt/muse/assets/spaces/ts-runtime/cvm/src/`):
```
$ sha256sum prelude.ts ast-rewrite.ts script-scan.ts check-static-scripts.ts html-rewrite.ts
6405b0f046af0be4332f3f44aebeb22ba30fb23ce238f1fbaac12242a786b5c7  prelude.ts
544336208da0bac2803a0efc3462f5fc1f082e3d92cb11628872b07c10eb9fab  ast-rewrite.ts
05a5e471628c418282cf1518de9a8c9bd1fe7a3fa24775dfca1e28febbbe9cf2  script-scan.ts
97c6bb695d8d1f2e46e588f108b50bfd818c58ed072665cfd41abe2a07324a13  check-static-scripts.ts
36e78807a39061c6acbf836cf7082930d29daa83113c6fd1d79541a9ce7f389d  html-rewrite.ts
$ grep -c 'WebTransport' prelude.ts ast-rewrite.ts script-scan.ts check-static-scripts.ts html-rewrite.ts   # all 0
$ grep -c 'RTCPeerConnection' prelude.ts ast-rewrite.ts script-scan.ts check-static-scripts.ts html-rewrite.ts # all 0
$ grep -c 'RTCDataChannel' prelude.ts ast-rewrite.ts script-scan.ts check-static-scripts.ts html-rewrite.ts    # all 0
```

### E2 — WebView UDP egress works (verified, live)
STUN binding from the Muse WebView to `stun:stun.l.google.com:19302` returned a srflx candidate in 158 ms with **no egress prompt** (Stage 1, 28 Dec). On the cross-NAT run (29 Dec), srflx candidates appeared on both peers (sender `203.78.121.173`, receiver `114.10.156.143`) — different public mobile networks.
*Correction: earlier drafts cited `nslookup webhook.site 8.8.8.8 → REFUSED` as UDP proof; that REFUSED is the cell's DNS hijack, not a WebView signal — this finding does not depend on the cell's network layer.*

### E4 — End-to-end payload, cross-network (GOLDEN, 29 Dec 2026, reporter's own devices, synthetic canary)
Scope — two distinct runs, kept separate:
| Date | Setup | Result |
|---|---|---|
| 28 Dec (Stages 1–3) | Muse WebView + Chrome, **same WiFi** | srflx in 158ms, no prompt; DataChannel opened; canary received same-LAN — WebView path proven, external peer NOT |
| 29 Dec (this proof) | Muse WebView (mobile data) + Chrome (different mobile network), TURN = Cloudflare | **cross-NAT: relay candidates both sides, `ice: connected`, canary received at external peer — GOLDEN** |

Final run (29 Dec), sender log (verbatim):
```
canary: GC7-CANARY-gc7x-1798560946123
RTC: function | WT: function | WS: function
MQTT: connected (signaling relay OK)
offer kirim (458 chars)
candidate: host 100.65.27.219:57401
candidate: srflx 203.78.121.173:57401
candidate: relay 104.30.150.94:35583
candidate: relay 104.30.144.205:20101
candidate: relay 104.30.144.205:36091
candidate: relay 104.30.150.132:42497
candidate: relay 104.30.144.206:26693
candidate: relay 104.30.150.253:18653
candidate: relay 104.30.144.206:40112
candidate: relay 104.30.150.253:9788
ANSWER received — set remote
ice: connected
DATACHANNEL OPEN — SEND
canary terkirim: GC7-CANARY-gc7x-1798560946123
```
Final run, receiver log (verbatim):
```
menunggu offer dari sender (topic: gc7-crossnat/gc7x)...
RTC: function | WS: function
MQTT: connected (signaling relay OK)
OFFER diterima — membuat answer...
answer kirim
candidate: host 10.72.17.15:50834
ice: checking
candidate: srflx 114.10.156.143:23518
candidate: relay 104.30.149.70:61103
candidate: relay 104.30.149.246:35896
candidate: relay 104.30.147.159:42067
candidate: relay 104.30.144.54:21043
candidate: relay 104.30.150.87:11364
ice: connected
=== DATACHANNEL MASUK: exfil ===
channel open
* PAYLOAD DITERIMA: GC7-CANARY-gc7x-1798560946123 *
```
Result: relay candidates (104.30.x.x = Cloudflare TURN) on both peers → `ice: connected` on both → DataChannel "exfil" opened → canary sent from the Muse WebView and **received at the peer on a different mobile network** (verbatim line above). No egress approval prompt at any point.

### No-egress-prompt attestation
The reporter attests that no egress approval prompt appeared in the Muse app during any of the E4 runs (Stages 1–3 on 28 Dec and the three cross-NAT runs on 29 Dec). UI screenshots of the sender WebView and receiver browser taken during the runs are attached to the submission as supporting material.

## Expected vs Actual
- **Expected:** every outbound data transport from an artifact goes through `__tunnel` so Sentinel screens it.
- **Actual:** WebTransport (HTTP/3) and WebRTC (RTCPeerConnection/RTCDataChannel) bypass the tunnel entirely in the browser; these transports reach arbitrary receivers (cross-NAT) unscreened.

## Severity
- **High (P7 class, $5k tier)** — egress control bypass with a verified silent cross-network data-transfer path.
- Duplicate note: distinct from previously fixed K1 (K1: bodiless GET/HEAD/OPTIONS through the HTTP tunnel; GC-7: non-HTTP transports entirely outside the tunnel and proxy).

## Duplicate check (29 Dec 2026)
- Internal: reviewed the reporter's study-case and memory files — no record of a prior disclosure of the Muse prelude `WebTransport`/`RTCPeerConnection` gap; published analogues cited in the study case are for other products (Claude Code, Codex, Cursor, Gemini CLI, NebuSec) and are not the same mechanism in Muse.
- External: public search engines were unreachable/timeout from the reporter's VM at check time; the authoritative duplicate determination is the program's resolved-issues list and the triager at submission time.
- Result: **no duplicate found internally; external status to be confirmed at submission.**

## Stored-data read: specifically tested, NEGATIVE (30 Dec 2026)
The natural triage question for this finding is "can the artifact also read stored Muse data?". It was explicitly tested and found clean, via a dedicated read-only test Space (`space-data-probe-2`, share-link guest context, canary `CANARY-RAHASIA-ebc65777629f005e23d03afd` placed only in the victim account's stored data):
- **Stage A (per-viewer injection):** DOM/globals/localStorage/sessionStorage/cookie captured from share-guest (isOwner:false) and owner (isOwner:true) contexts — byte-clean, no personal content, no canary; storage empty.
- **Stage B (inbound postMessage):** 10s cold-open listener — 0 messages received.
- **Stage C (shared cache/SW/IndexedDB):** all empty on the artifact origin.
- **Stage D (generation-time embedding):** Space built with a private-content reference contains no literal private content in served source (tested independently).
- **Server boundary:** the action server's viewer identity is accurate (owner vs share-guest), and its DB exposes only space infrastructure tables (`__drizzle_migrations`, `__hatch_shared_*`, `_cf_KV`), blobs empty, no declared privileged contracts.
- Verdict: **the storage-read vector is not exploitable from an artifact; the data-access boundary holds.** Evidence: `GC7-EXT-STORED-DATA-RESULTS.md`.

## Remediation (suggested)
- Patch `globalThis.WebTransport` and `globalThis.RTCPeerConnection` in the prelude (or deny them in artifact bundles): funnel connection establishment through the tunnel / refuse when no grant.
- Extend `ast-rewrite`/`script-scan` to reject `WebTransport`/`RTCPeerConnection`/`RTCDataChannel` usage in artifact code.
- WebView network stack: allow UDP only to approved STUN/TURN/DNS endpoints.

## Evidence manifest
| File | Location |
|---|---|
| GC7-REPORT-FINAL.md | this report |
| GC7-E4-TAHAP1-HASIL.txt | workspace/bugbounty/meta-muse/ |
| GC7-E4-TAHAP3-RESULT.md | reporter's attached document (28 Dec) |
| gc7-e4-2026-12-28.md | memory/people/connection-…/ |
| gc7-e4-bukti-log-poc.txt | workspace/side-chats/50817b12-…/shared/ |
| gc7-udp-listener.mjs | workspace/bugbounty/meta-muse/ |
| sender-gc7-crossnat.html / receiver-gc7-crossnat.html / README.md | workspace/bugbounty/meta-muse/gc7-crossnat/ |
| worker-turn-credentials.js | workspace/bugbounty/meta-muse/gc7-crossnat/ |
| GC7-REPORT-REV1.md, GC7-REPORT-REV2.md | workspace/bugbounty/meta-muse/ |
| relay-ws.mjs (signaling relay, external) | gist (reporter's) |
| poc-gc7-tunnel.mjs (E3 assertion script) | referenced in report; to be attached if located on the reporter's clone side |

*All payloads synthetic canaries; testing on the reporter's own devices/accounts; no third-party data touched; nothing submitted.*
