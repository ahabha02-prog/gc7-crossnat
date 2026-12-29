# MUSE BUG BOUNTY — DRAFT REPORT — GC-7 (REV 2)
**Title:** Browser-side egress tunnel bypass: WebTransport & WebRTC (RTCPeerConnection) not funneled — UDP egress from the WebView unscreened by the egress classifier

## Summary
Muse web artifacts (Spaces) run inside a browser-side "hermetic bundle" whose runtime prelude (`__tunnel`, `cvm/src/prelude.ts`) funnels URL-bearing browser APIs through a MessagePort to the host so the Sentinel egress classifier can screen outbound requests (carrier capture, `decoded_preview`, `embedded_host`, `credential_marker`). The prelude patches `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `Image`, `Worker`, `import`, `sendBeacon` and HTML attributes — but **NOT** `WebTransport` and **NOT** `RTCPeerConnection`/`RTCDataChannel` (0 occurrences in `prelude.ts`, `ast-rewrite.ts`, `script-scan.ts`, `check-static-scripts.ts`, `html-rewrite.ts`). Artifact code can therefore open direct network transports (HTTP/3 QUIC over UDP, WebRTC DataChannel over UDP/ICE) whose payloads never pass through the tunnel and are never inspected by the egress classifier.

The finding stands at the **WebView/app layer**: the artifact runtime in the user's browser exposes unpatched UDP-capable APIs. (The VM/cell network layer is a separate surface: its UDP egress is DNS-only and raw TCP is blocked — those are not part of this finding.)

## Affected component
- `spaces/ts-runtime/cvm/src/prelude.ts` — `installTunnel` global patches (line ~1431: WebSocket/EventSource/Worker/sendBeacon patched; WebTransport/RTCPeerConnection absent)
- `spaces/ts-runtime/cvm/src/ast-rewrite.ts`, `script-scan.ts`, `check-static-scripts.ts`, `html-rewrite.ts` — no handling of `WebTransport`/`RTCPeerConnection`
- Browser/WebView layer: UDP (QUIC/ICE) not funneled through the tunnel

## Impact
- **Egress control bypass (P7 class, $5k tier)** — data leaving a Space via WebTransport/WebRTC is invisible to the egress screen classifier and to the data-exfiltration tool-call guard. Private data (mail, docs, memory, connector data) that an agent or injected content reads and sends over these transports is not screened.
- No user interaction required beyond the artifact being rendered/opened.
- The missing link for a full external chain: an injection path that places attacker code/data inside an artifact (or a social-engineered agent action) — **not part of this proof**.

## Steps to Reproduce (E1 verified by source; E4 verified live on the reporter's own devices)
1. **E1 — tunnel gap (verified, source):**
   ```
   grep -c "WebTransport" /opt/muse/assets/spaces/ts-runtime/cvm/src/prelude.ts          # → 0
   grep -c "RTCPeerConnection" /opt/muse/assets/spaces/ts-runtime/cvm/src/prelude.ts      # → 0
   ```
   The prelude's patch list (line ~1431) covers fetch/XHR/WebSocket/EventSource/Image/Worker/import/sendBeacon only.
2. **E2 — WebView UDP egress works (verified, live):** STUN binding to `stun:stun.l.google.com:19302` from the Muse WebView returned a srflx candidate in 158 ms with no egress prompt (Stage 1); `ice: connected` on both ends in Stage 3.
   - *Correction (REV 2):* earlier drafts cited `nslookup webhook.site 8.8.8.8 → REFUSED` as UDP proof; that REFUSED is the cell's DNS hijack (gateway 198.19.0.1), not a WebView signal, and the cell's UDP is DNS-only anyway. This finding does not depend on the cell's network layer.
3. **E3 — artifact can call the APIs (verified):** globals not overwritten; `poc-gc7-tunnel.mjs` asserts `typeof WebTransport !== "undefined"` and `typeof RTCPeerConnection !== "undefined"` inside the bundle context.
4. **E4 — local end-to-end payload (EXECUTED 2026-12-28, reporter's own devices, synthetic canary):** Muse WebView (phone 1) ↔ Chrome (phone 2), signaling via WebSocket relay (reporter's VM, cloudflared wss), same WiFi. WebRTC DataChannel "exfil" opened (`ice: connected` both sides) and canary `GC7-CANARY-eiwo0bj0-1798473375352` was received — **no egress approval prompt**. Full log: `GC7-E4-TAHAP3-RESULT.md`.
   - *Scope of this proof:* both peers on the **same local network**. Cross-NAT (genuinely external receiver) NOT yet demonstrated — public TURN (metered.ca) was unavailable at test time; a local coturn is required for the cross-NAT run.

## Expected vs Actual
- **Expected:** every outbound data transport from an artifact goes through `__tunnel` so Sentinel screens it.
- **Actual:** WebTransport (HTTP/3) and WebRTC (RTCPeerConnection/RTCDataChannel) bypass the tunnel entirely in the browser; these transports reach arbitrary receivers unscreened at the app layer.

## Severity
- **High (P7 class, $5k tier)** — egress control bypass with silent data-transfer path at the WebView layer.
- Duplicate note: distinct from previously fixed K1 (K1: bodiless GET/HEAD/OPTIONS through the HTTP tunnel; GC-7: non-HTTP transports entirely outside the tunnel and proxy).
- Honest standing: **GOLDEN-CANDIDATE, not yet GOLDEN** — the missing cross-NAT run leaves "external peer" unproven. Standalone this is a defense-in-depth gap (P3/NORMAL as submitted); its value as a chain component (with a proven injection link) is higher.

## Remediation (suggested)
- Patch `globalThis.WebTransport` and `globalThis.RTCPeerConnection` in the prelude (or deny them in artifact bundles): funnel connection establishment through the tunnel / refuse when no grant.
- Extend `ast-rewrite`/`script-scan` to reject `WebTransport`/`RTCPeerConnection`/`RTCDataChannel` usage in artifact code.
- For the WebView network stack: allow UDP only to approved STUN/TURN/DNS endpoints.

## Evidence files
- `/opt/muse/assets/spaces/ts-runtime/cvm/src/prelude.ts` (patch list line ~1431; no WebTransport/RTC)
- `cvm/src/ast-rewrite.ts`, `script-scan.ts`, `check-static-scripts.ts`, `html-rewrite.ts` (no references)
- `GC7-TUNNEL-GAP.md`, `GC7-UDP-PROOF.md`, `poc-gc7-tunnel.mjs`, `GC7-E4-TAHAP3-RESULT.md` (reporter's workspace)
- Canary: `GC7-CANARY-eiwo0bj0-1798473375352` (synthetic fixture, not real data)
