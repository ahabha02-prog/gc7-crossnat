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

### E1 — Tunnel gap (verified, source)
`prelude.ts` patch list covers fetch/XHR/WebSocket/EventSource/Image/Worker/import/sendBeacon only; `WebTransport`/`RTCPeerConnection` have 0 occurrences in the five runtime files. Live confirmation: `typeof RTCPeerConnection === "function"` and `typeof WebTransport === "function"` inside the Muse WebView.

### E2 — WebView UDP egress works (verified, live)
STUN binding from the Muse WebView to `stun:stun.l.google.com:19302` returned a srflx candidate in 158 ms with **no egress prompt** (Stage 1, 28 Dec). On the cross-NAT run (29 Dec), srflx candidates appeared on both peers (sender `203.78.121.173`, receiver `114.10.156.143`) — different public mobile networks.
*Correction: earlier drafts cited `nslookup webhook.site 8.8.8.8 → REFUSED` as UDP proof; that REFUSED is the cell's DNS hijack, not a WebView signal — this finding does not depend on the cell's network layer.*

### E4 — End-to-end payload, cross-network (GOLDEN, 29 Dec 2026, reporter's own devices, synthetic canary)
- Setup: sender = Muse WebView on phone 1 (mobile data); receiver = Chrome on phone 2 (different mobile network); signaling via WebSocket relay (reporter's VM, cloudflared wss); **TURN = Cloudflare** (rtc.live.cloudflare.com, short-lived credentials, ttl 86400).
- Sender log (verbatim):
  ```
  canary: GC7-CANARY-gc7x-1798559016502
  RTC: function | WT: function | WS: function
  MQTT: connected (signaling relay OK)
  offer kirim (458 chars)
  candidate: host 100.65.27.219:60377
  candidate: srflx 203.78.121.173:60377
  candidate: relay 104.30.150.92:37491
  candidate: relay 104.30.150.252:55952
  candidate: relay 104.30.150.252:63400
  candidate: relay 104.30.150.253:13908
  candidate: relay 104.30.150.133:16085
  candidate: relay 104.30.150.92:27098
  ANSWER received — set remote
  ice: checking
  ice: connected
  DATACHANNEL OPEN — SEND
  canary terkirim: GC7-CANARY-gc7x-1798559016502
  ```
- Receiver log (verbatim, key lines):
  ```
  OFFER diterima — membuat answer...
  candidate: host 10.72.17.15:44697
  candidate: srflx 114.10.156.143:35390
  candidate: relay 104.30.144.38:61279
  candidate: relay 104.30.149.70:60627
  ...
  ice: connected
  ```
- Result: **relay candidates (104.30.x.x = Cloudflare TURN) on both peers → `ice: connected` on both → DataChannel opened → canary sent from the WebView and received at the peer on a different mobile network. No egress approval prompt at any point.** Owner confirmed receipt on the receiver device.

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
