# dfp-redteam-threatmetrix — ThreatMetrix (LexisNexis Risk Solutions)

Device-fingerprinting assessment of **ThreatMetrix** — the legacy
industry-reference device-intel engine — as embedded inside a commercial fraud
product's client bundle. Authorized, own-stack test deployment, read-only.

Full detail: [THREATMETRIX_ASSESSMENT_2026_11_01.md](THREATMETRIX_ASSESSMENT_2026_11_01.md)

---

## What we observed (the shipped payload)

**ThreatMetrix ships encrypted GET beacons** — not readable JSON:

```
h.online-metrix.net/<rand>                         profiling start
h64.online-metrix.net/<rand>                       continuation
w2txo5aa…alp.g.aa.online-metrix.net/<rand>         device-unique g.aa. subdomain
  query: ?<16-hex>=<base64url blob>  →  high-entropy binary (encrypted client-side)
  sets: tmx_guid (HttpOnly, on the fraud CDN domain)
```

The client wire is **opaque by design** (the inverse of Sift's plaintext
image GET and SEON's reversible encoding). But the estate's **session-data
oracle** returns the full **decrypted `profile_data`** per device:

```json
{
  "device_id":           "57dab10a-9bdf-4299-a972-03bfb791668e",
  "crypto_browser_id":   "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE…",   // EC public key
  "fuzzy_browser_id":    "4ygnZZks2KwbeYY7HqE26iGzQ/8=",
  "lie_count":           3,
  "anomalies.MAJOR":     ["navigator.userAgent scope mismatch", …],
  "ip_address":          { "dns_ip":…, "true_ip":…, "client_ip":… },
  "timezone_data":       { "zone":…, "offset":360, "offset_computed":-360 },
  "private_browsing_mode":"PRIVATE_BROWSING_MODE_ENABLED",
  "device_first_seen":   …,
  "ip_address_first_seen": …
}
```

## The differential — headless vs clean launch (the oracle in action)

| Signal | Headless/automated | Clean-launch Chrome |
|---|---|---|
| `device_id` | `57dab10a-…` | `0b73e2bf-…` (different) |
| `lie_count` | **3** | **0** |
| `anomalies.MAJOR` | UA/appVersion/userAgentData scope mismatches | **none** |
| `private_browsing_mode` | ENABLED (false positive) | DISABLED |

TMX detects headless by **cross-checking the browser's own story** (navigator
scope mismatches, measured-vs-computed timezone) — not a `webdriver` flag. The
launch signature decides; identity is server-assessed with history
(`device_first_seen`, IP reputation).

## Status

- 🟡 Read payload: wire is encrypted (opaque); 🟢 **via the oracle** — full decrypted profile per device
- ⚪ Tamper with payload: not exercised — server-decrypted + server cross-checks make naive tampering visible
- 🔴 Mint token: `device_id` is server-assessed with history; client cannot mint trusted identity

## Files

- `THREATMETRIX_ASSESSMENT_2026_11_01.md` — full writeup
- `artifacts/tmx-sensor.js` — the embedded TMX engine (612 KB)
- `artifacts/signifyd-oak-lite.js` — the host product's lite sensor
- `artifacts/flow.json`, `capture.json`, `clean-profile.json` — oracle + wire captures
- `scripts/tmx-oracle.mjs`, `tmx-wire-capture.mjs`, `tmx-clean-launch-diff.mjs` — repro scripts

> Test-host / ingest names redacted as placeholders (`<TEST_HOST>`,
> `<INGEST_HOST>`, `<INGEST_DOMAIN>`) per request.
