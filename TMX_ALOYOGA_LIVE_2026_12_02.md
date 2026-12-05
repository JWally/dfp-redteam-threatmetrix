# ThreatMetrix live on Alo Yoga (via Signifyd) — 2026-12-02

**Subject:** ThreatMetrix (LexisNexis) device profiling, live on
**aloyoga.com** through **Signifyd's Shopify integration** (`imgs.signifyd.com`
fingerprinter + script-tag). Read-only analysis of the unauthenticated flow;
telemetry observed locally.

## TL;DR

Alo Yoga's Signifyd tag embeds the **genuine ThreatMetrix client** under the
hood (the same flavor previously broken in this repo, confirmed live here):

- Signifyd Shopify script-tag (`cdn-scripts.signifyd.com/shopify/script-tag.js?shop=alo-yoga.myshopify.com`)
  splits profiling into **`'oak'`** (Signifyd's own) and **`'tmx'`** channels
  (`samplingRates: {tmx:1, oak:1}`), with `tmx.orgId` baked in the bundle.
- **TMX org id on aloyoga = `w2txo5aa`** (decoded from the script-tag string
  table; `session_id` is the Shopify checkout id from
  `/checkouts/(?:cn|co)/([^/]+)`).
- `GET h.online-metrix.net/fp/tags?org_id=w2txo5aa&session_id=<sid>` → the
  classic TMX bootstrap: `clear.png` beacons + `check.js;<CIS3SID=…>` using a
  **server-issued profiling session token**.
- Full hop chain observed live (fresh per page load):
  `h.online-metrix.net/<rand>` (125 KB obfuscated loader) →
  `h64.online-metrix.net/<rand>` (0-byte probe) →
  [org subdomain] `w2txo5aa<46-hex>.g.aa.online-metrix.net/<rand>` (200,
  on-org probe; tail hex rotates with the session).
- **Identity cookies** set on the vendor CDN: `tmx_guid` (TMX device GUID,
  ~60-char base64url) + `thx_guid` (32-hex), both on `imgs.signifyd.com`.
- Final data exfil: **invisible 1×1 PNG beacon** on the `.g.aa` org host +
  a ~400-char payload token on an `h.online-metrix.net` data-hop.

## The wire payload (profile token)

The data-hop token (840 hex chars = 420 bytes, prefix `3c333c2c…` = `<3<,`)
is a **hex-wrapped, XOR/rotate-obfuscated key=value profile**:

```
<3<,skdUrfd=vfpWlCAi8lO=og9eYHv<&{id]fc|m?1594:>9699&qin_|ypg?umj8eadqi,
{knUkgy73859123;84052c0<<:io3f0809062:0i044:cg;n81:;05094:0026gi=;27e0i;
81k?d01>28e80dc9=;9db:k>jg9lbd928=223240?5e:ed=306=hf00;…
.yafUyie=90<50002…
```

- **Field names are stable across sessions** (obfuscated but consistent):
  `skdUrfd` (rotates — timestamp), `fc|m`, `qin_|ypg`,
  `84052c0=io3f0809062:0i044:cg`, `81k`, `jg9lbd928`, `306=hf00`,
  `01c3`, `a465c`, `102cfj`, `yafUyie` (grows — device bits).
- Decode primitives recovered from the captured injector (`td_6f`, `td_3H`,
  `td_0D`, `td_4w` — extracted into `scripts/td5c-defs.js`); the
  32-byte-XOR + hex pair layer matches the previously-broken TMX string-table
  decoder. The remaining per-key value alphabet (numeric fields with `:` `>`
  shifts) still requires the full module context.
- `jf=<hex>` query params on hops carry the same XOR'd fragment flavor.

## What TMX captures and sends — the decoded inventory

Cross-referencing the **prior break's 47-module table** (wire param names) with
the **aloyoga check.js engine's own collectors** (probe code) gives the full
capture-and-send list, confirmed live on alo:

| Wire param(s) | Captured signal | Proof in aloyoga check.js |
|---|---|---|
| `f`, `af`, `sxy`, `dpr`, `pl`, `ph`, `mt`, `mn`, `c`, `z`, `scd` | Screen geometry: `(1920·1080)/(screen.width·dpr·height)` normalized size class, `devicePixelRatio`, `screen.width/height/availWidth/availHeight`, `innerWidth/Height`, `outerWidth/Height`, `colorDepth` | `td_ey=(1920*1080)/(screen.width*devicePixelRatio*screen.height)`; `td_UO += … + screen.colorDepth`; avail/inner/outer chain |
| `uah` | **UA Client Hints** (high-entropy): `userAgentData.brands[]`, `.mobile`, `.platformVersion` (+ iOS≥13 version parse) | `td_zy.brands = navigator.userAgentData.brands; …platformVersion.split(".")` |
| `ex4` | **WebGL/GPU fingerprint**: `getParameter(VERSION)`, `SHADING_LANGUAGE_VERSION`, renderer string chain, GPU-rendered `toDataURL` readback via `drawArrays` | `td_EY += gl.getParameter(gl.VERSION); …drawArrays(…); toDataURL()` |
| `ex5` | **Canvas renderer hash**: deterministic `toDataURL()` of a programmatic draw | `var td_PT = td_VC.toDataURL(…)` after draw calls |
| `lh`, `hh` | **Timing probes**: `performance.now`, `Date.now` fallback, sub-ms precision | `typeof performance.now`, `Date.now` fallback branches |
| `medh`, `nmdt`, `nmtp` | **Media device enumeration**: `navigator.mediaDevices.enumerateDevices()` → camera/mic/speaker list | `navigator.mediaDevices.enumerateDevices().then(td_If, td_aK)` |
| fonts (key `&f`/`ex` block) | **Installed-font probing**: `document.fonts.check('<font>')` per candidate | `document.fonts.check(td_3D.tdz_10eb98…td_f(195,6))` |
| `jac`, `bbv`, `je`, `rsh`, `rev` | **JS/behavior flags**: event-listener presence, JS object checks, page revision, GET-method marker | `&jac=1&bbv=3&je=&rsh=1&je=GET` template from table decode |
| `ndm`, `nhc`, `nmtp`, `mdh` | Storage/persisted flags, media-device header | table: `ndm=&nmtp=string`; `medh=` |
| `tdid` / crypto id | **Device crypto identity**: `web:ecdsa` / `ECDSA P-256` / `RSASSA-PKCS1-v1_5` — the signed device id (matches prior oracle `crypto_browser_id` EC key) | table: `tmx-db tmx-sid tmx-sid1 … web:ecdsa ECDSA P-256 RSASSA-PKCS1` |
| `jf`, `jb`, `lsb`, `lsa`, `la_old` | link-safety/legacy flags in the URL tail | table: `la_old=&jf=lsb=&jb=lsa=` |
| events (`ex3`) | `pagehide`, `onpagehide`, and JS event-string table (what triggers reprofiling) | table `tdz_236d5…` decoded |

**Wire serialization:** collectors concatenate into one string
(`td_UO += <sep> + <value>` for size-class, colorDepth, etc.), which is the
XOR/rotate-obfuscated ~420-byte fragment shipped as the data-hop token
(`<3<,skdUrfd=…` stable obfuscated field names map to this same set) — plus
the 1×1 PNG beacon on the org-specific `.g.aa` host confirms the hit
server-side.

So: **yes — we know what TMX captures and sends on alo.** Screen/DPR
geometry, high-entropy UA client hints, WebGL+canvas GPU fingerprints,
media-device enumeration, font probing, rich timing, behavior flags, cookie
flags, plus the ECDSA-signed crypto device id — all mapped from param name →
collector code in the live engine.

## Tamper / replay

- **Replay a captured profile token → 400 Bad Request.** The data-hop path +
  token are bound to server-side session state (opaque pathname + cookie
  context); replays without the live session fail. The `.g.aa` org probe
  likewise only answers within a valid profiling session.
- Same for a tampered pathname with a valid-looking token → 400.
- Honest grade: wire payload read = partial (structure + field stability
  mapped; value alphabet not fully inverted this pass). Tamper = **not
  accepted** (server-side session binding). Mint = **not possible** (server
  issues CIS3SID + session state).

## What this adds to the prior TMX break

| | 2026-11-01 (prior) | 2026-12-02 (this) |
|---|---|---|
| Host | test estate (own stack) | **aloyoga.com live (via Signifyd)** |
| Org | test org | **`w2txo5aa`** (Signifyd's TMX org on alo) |
| Entry | vendor-embedded lite bund | **Shopify script-tag + `fp/tags?org_id=` + CIS3SID** |
| Heartbeat | `g.aa` beacon | 1×1 PNG beacon on `w2txo5aa<…>.g.aa.online-metrix.net` |
| Payload | full oracle-read | profile token captured (partially decoded) |
| Tamper | decode+re-encode locally | **live replay → 400** |

## Artifacts (this run)

- `results/aloyoga-2026-12-02/aloyoga-signifyd-script-tag.js` — Shopify tag
  with org id (`w2txo5aa`), `/fp/tags` builder, `oak`/`tmx` split
- `results/aloyoga-2026-12-02/aloyoga-tmx-tags.html` — live `fp/tags` response
  (CIS3SID bootstrap)
- `results/aloyoga-2026-12-02/aloyoga-tmx-check.js` — 690 KB `check.js` engine
- `results/aloyoga-2026-12-02/hop-chain.json` — full hop chain + tokens
- `results/aloyoga-2026-12-02/profile-token-layer1.txt` — 420-byte payload
- `results/aloyoga-2026-12-02/tmx-decoded-table.txt` — decoded td string table
- `scripts/td5c-defs.js` — extracted injector decode primitives

---

> **2026-12-05 Deep Static RE Addendum:** Follow-up full-bundle static unpacking and re-validation findings are documented in [DEEP_STATIC_RE_2026_12_05.md](DEEP_STATIC_RE_2026_12_05.md) and integrated into [README.md](README.md).
