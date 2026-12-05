# ThreatMetrix (LexisNexis Risk Solutions) — device-fingerprinting assessment (2026-11-01)

**Subject:** the ThreatMetrix device-profiling engine as embedded inside a
commercial fraud product's client bundle (the fingerprint engine rides inside
the product's `lite` sensor loaded via its script tag).
**Method:** authorized, own-stack test deployment; read-only observation of the
unauthenticated profiling flow; all telemetry fulfilled locally. No
customer/prod data, no accounts, nothing forwarded outside the test estate.

> **TL;DR** ThreatMetrix is the reference implementation of the legacy
> device-fingerprinting generation — and it is *well-engineered*. The client
> ships **encrypted GET beacons** (opaque on the wire) over device-unique
> `g.aa.online-metrix.net` subdomains, sets a `tmx_guid` identity cookie, and
> the *profile* (device_id, lies, anomalies, IP classification) is computed
> and exposed **server-side**. Through our test estate's session-data oracle we
> can read the full decrypted profile per device — and the differential
> (headless vs clean-launch) shows TMX's launch-quality detection working
> precisely (lie_count 3→0, anomalies ×3→none).

---

## 1. How ThreatMetrix ships inside the product

```
script-tag → company_toolkit → o/loader.js → o/lite.js?sessionId=…&postUrl=…
                  └── embeds the TMX engine: imgs.<fraudCDN>/ur1…d69.js (612,604 B)
                        └── window.top.tmx_profiling_started → profiling
```

- The TMX engine is a single ~612 KB bundle loaded only when profiling is
  requested (`profile=true`, a fresh `sessionId`).
- Entry point is the TMX convention (`tmx_profiling_started` /
  `tmx_profiling_complete`, `TMX_VER`), confirming this is the genuine
  ThreatMetrix client, just vendor-embedded.

## 2. The signal surface (from the 612 KB engine)

| Class | Count | Notable signals |
|---|---|---|
| `navigator` | 109 | UA, appVersion, userAgentData (brands/platform/architecture), languages, hardwareConcurrency, deviceMemory, vendor, platform |
| `screen` | 32 | width/height, avail, dpr, colorDepth, orientation |
| `getContext` | 27 | canvas 2d/webgl context probes |
| `storage` | 27 | localStorage/sessionStorage/indexedDB/quota probes |
| `performance` | 42 | timing entries, navigation |
| `webgl`/`fonts`/`audio`/`battery`/`RTCPeerConnection` | ~5-9 each | renderer, fonts, audio ctx, battery level/state, RTC/ICE |

Nothing exotic — the classic TMX mix. What matters is *how much* is cross-checked
server-side (see anomalies below).

## 3. The wire (what ships)

- **GET image/document beacons**, not JSON POSTs:
  - `h.online-metrix.net/<random>` (profiling start)
  - `h64.online-metrix.net/<random>` (continuation)
  - `w2txo5aa…alp.g.aa.online-metrix.net/<random>` — **device-unique
    `g.aa.` subdomain** set per session
- Query payload: a single large token (`?<16-hex>=<~180-char base64url>`),
  which decodes to high-entropy binary — **encrypted/obfuscated client-side**,
  not readable at the boundary.
- Sets `tmx_guid` (HttpOnly) on the fraud CDN domain — the sticky device
  identity cookie.
- **Verdict: client wire is opaque by design.** This is the legacy "send us the
  ciphertext, we decrypt server-side" model (the inverse of Sift's plaintext
  image GET and of SEON's client-readable encoding).

## 4. The oracle — full decrypted profile per device

The test estate's session-data endpoint returns `profile_data` for any
profiled `sessionId`. Full field set (see artifacts):

```json
{
  "session_id":  { "value": "oak946-<ts>-<rand>" },
  "device_id":   { "value": "57dab10a-9bdf-4299-a972-03bfb791668e" },
  "crypto_browser_id": { "value": "MFkwEwYHKoZIzj0CAQY… " },   // EC public key
  "fuzzy_browser_id":  { "value": "4ygnZZks2KwbeYY7HqE26iGzQ/8=" },
  "client_type": { "value": "CLIENT_TYPE_WEB_BROWSER" },
  "device_type": { "value": "DEVICE_TYPE_DESKTOP" },
  "lie_count":   { "value": 3 },
  "anomalies":   { "anomalies": { "MAJOR": [ {"value": "navigator.userAgent scope mismatch"}, … ] } },
  "private_browsing_mode": { "value": "PRIVATE_BROWSING_MODE_ENABLED" },
  "ip_address":  { "dns_ip": {"value":"107.210.133.127"},
                   "true_ip": {"value":"107.210.133.127"}, "client_ip": null },
  "timezone_data": { "zone":"Central Standard Time", "location":"America, Chicago",
                     "offset":360, "offset_computed":-360, "location_epoch":-434570272 },
  "battery": { "level":{"value":1}, "status":{"value":"BATTERY_STATUS_CHARGING"} },
  "device_first_seen": { "seconds":…, "nanos":… },
  "session_last_profiled": …, "profile_time": …, "time_since_profile": …
}
```

Key fields for red-team use:
- **`device_id`** — the UUID identity (fresh per environment; stable across
  runs of the *same* launch signature — see §5).
- **`crypto_browser_id`** — an EC public key (P-256) minted per device,
  base64 DER in the profile — a hardware-anchored-ish identity component.
- **`fuzzy_browser_id`** — an additional fuzzy identity fingerprint.
- **`anomalies.MAJOR`** — exact, named launch-quality tells.
- **`lie_count` / `major_lie_count`** — quantified inconsistency score.
- **`ip_address.{dns,true,client}_ip`** — proxy/hop classification surface
  (true_ip vs client_ip split when a proxy is in front).
- **`timezone_data`** — zone + measured-vs-computed offset (a classic
  spoof-detection signal).
- **`private_browsing_mode`** — incognito classifier.

## 5. The differential (headless vs clean launch) — the oracle in action

Two runs of the same flow: (a) automated/headless browser, (b) clean-launch
real Chrome (plain launch, no automation flags). Same estate, same IP.

| Signal | Headless/automated | Clean-launch Chrome |
|---|---|---|
| `device_id` | `57dab10a-9bdf-4299-a972-03bfb791668e` | `0b73e2bf-cd91-49e8-936b-5f391665e17b` (different) |
| `lie_count` | **3** | **0** |
| `anomalies.MAJOR` | UA / appVersion / userAgentData.platform scope mismatch | **none** |
| `private_browsing_mode` | **ENABLED** (false positive) | DISABLED (correct) |
| timezone offset | findable mismatch (offset 360 vs computed −360) | consistent |

Reading the result:
- TMX's headless detection **worked** — it flags the *scope mismatches*
  (navigator fields disagreeing with each other), i.e. it doesn't look for
  `webdriver`; it cross-checks the browser's own story.
- Clean-launch Chrome scored **0 lies / 0 anomalies** — the launch signature
  (not a fingerprint toggle) is what the server decides on.
- **Two different environments → two different `device_id`s**; the same
  environment across runs holds the same ID. Identity is environment-derived,
  stable per launch signature, and minted fresh per distinct environment.
- `device_first_seen` / `ip_address_first_seen` show TMX keeps history per ID
  and per IP — the long-haul reputation angle.

## 6. What this means (honest)

- **Read payload:** 🟡 on the wire (encrypted GET beacons — no plaintext at
  the boundary) — but 🟢 **via the oracle**: the full decrypted `profile_data`
  (device_id, crypto/fuzzy IDs, lie_count, anomalies, IP class, timezone,
  history) is readable per device through the session-data endpoint. The
  ciphertext is a client-side cost; the *decision surface* is exposed by the
  estate's ingest stack.
- **Tamper with payload:** not exercised — the wire is encrypted and
  server-decrypted; a tamper attempt would mean forging the beacon ciphertext,
  which is out of scope for this pass (and the server-side cross-checks —
  scope mismatches, offset comparison — are exactly what makes naive
  tampering visible).
- **Mint token:** 🔴 — `device_id` is server-assessed with history
  (`device_first_seen`, IP reputation). The client cannot mint a trusted
  identity; the value comes from the server-side record, which is TMX's
  actual moat (decades of graph data, not the client).

## 7. The lesson (for the good-vs-bad framework)

ThreatMetrix is the *reference* legacy design, and the differential shows why
it's still industry-standard: **the client is a ciphertext shuttle, the value
is server-side graph + history.** It deliberately does NOT give a readable
payload (vs Sift's plaintext image GET or SEON's reversible encoding), and its
engine reads the *consistency* of the browser's own story (scope mismatches,
offset comparison) rather than a single "webdriver" flag. The cost of that
design: you need the ingest stack (or oracle) to see anything — but the
client-side price of admission is genuinely higher than the SDK-batch vendors.

## 8. Honest boundaries

- Read-only; no attempts to forge/replay beacons; tamper not exercised.
- The encrypted wire blobs were not decrypted client-side (that's the
  vendor's actual client boundary — better than most in this project).
- Everything ran in the controlled test estate; only public vendor CDN
  artifacts (the TMX engine, the lite bundle) were retained.
- The proxy variants were NOT exercised this pass (the estate supports
  first-party proxy comparisons; direct-flow only here).

## 9. Artifacts

| File | What |
|---|---|
| `artifacts/tmx-sensor.js` | the embedded TMX engine (612,604 B) |
| `artifacts/signifyd-oak-lite.js` | the host product's lite sensor |
| `artifacts/flow.json` | oracle run: requests + polled profiles |
| `artifacts/capture.json` | wire-beacon capture (encrypted blobs) + tmx_guid cookie |
| `artifacts/clean-profile.json` | the clean-launch profile (0 lies, no anomalies) |
| `scripts/tmx-oracle.mjs` | run the oracle + capture the full profile |
| `scripts/tmx-wire-capture.mjs` | capture the TMX beacons + cookies |
| `scripts/tmx-clean-launch-diff.mjs` | headless-vs-clean differential |

> Test-host / ingest names are redacted as placeholders (`<TEST_HOST>`,
> `<INGEST_HOST>`, `<INGEST_DOMAIN>`) per request.

---

> **2026-12-05 Deep Static RE Addendum:** Follow-up full-bundle static unpacking and re-validation findings are documented in [DEEP_STATIC_RE_2026_12_05.md](DEEP_STATIC_RE_2026_12_05.md) and integrated into [README.md](README.md).
