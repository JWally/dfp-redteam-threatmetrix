# dfp-redteam-threatmetrix — ThreatMetrix (LexisNexis Risk Solutions)

ThreatMetrix ships **encrypted GET beacons** and a server-assessed `device_id` — the client wire is opaque by design, the inverse of Sift's plaintext image GET. So we broke the client obfuscation ourselves: all 47 string-table modules decoded, the beacon URL template and body XOR key recovered, and the `td_3F` encoder inverted (round-trip verified). Then a second, deeper pass turned up the real story: the "oak" sensor wrapping TMX is a **PerimeterX-class anti-hook / anti-detect engine** in its own right — native-code `toString` checks, a prototype-integrity sweep across GPU/FontFace/MediaDevices/RTC/Worker/History/Intl/CSSRule/Date/Math/Node/Element/DOMRect, WebGPU adapter probing, an AudioWorklet fingerprint, and its own Cloudflare-STUN WebRTC IP-leak probe with a `lied` flag. The punchline: **the TMX client is a reversible XOR — weaker than its reputation — but the server-side device graph is the strongest moat in the whole atlas, and the host sensor around it is doing far more tamper work than the TMX engine itself.**

This is an authorized, own-stack, read-only assessment of the TMX engine as embedded inside a commercial fraud product's client bundle, plus a **live read on aloyoga.com via Keyring** (2026-12-02).

Full detail: [THREATMETRIX_ASSESSMENT_2026_11_01.md](THREATMETRIX_ASSESSMENT_2026_11_01.md) · [Client break](THREATMETRIX_BREAK_2026_11_01.md) · [Live on Alo Yoga (2026-12-02)](TMX_ALOYOGA_LIVE_2026_12_02.md)

---

## At a Glance

| | |
|---|---|
| **Read** | 🟢 own-stack (oracle-read full decrypted `profile_data`) · 🟡 live (structure + stable field names; value alphabet not fully inverted) |
| **Tamper** | 🟢 own-stack (`td_3F` re-encode) · 🔴 live replay → **400** (server session binding) |
| **Mint** | 🔴 `device_id` is server-assessed with graph history; client can't mint trusted identity |
| **Verdict** | 🟡 own-stack `lie_count` 3→0 / anomalies→none; live replay rejected |
| **Proof Model** | Encrypted GET beacons + `tmx_guid` (HttpOnly) identity cookie; `crypto_browser_id` = EC P-256 public key + `fuzzy_browser_id` server-side; SID persisted in IndexedDB (`tmx-db`/`tmx-sid`); `device_id` = server-assessed with graph history |
| **Reviewed Grade** | 3 |
| **Scope** | Own-stack test estate (embedded in a commercial fraud product) + live aloyoga.com via Keyring Shopify integration |
| **Atlas** | [dfp-redteam-index](https://github.com/JWally/dfp-redteam-index) · [Device Identity dossier](https://github.com/JWally/dfp-redteam-index/blob/main/dossiers/02-device-identity-and-integrity.md) · [API shapes](https://github.com/JWally/dfp-redteam-index/blob/main/guides/INTEGRATION_AND_API_SHAPES.md) · [Quirks](https://github.com/JWally/dfp-redteam-index/blob/main/guides/QUIRKS_AND_NOVELTIES.md) · [Proof models](https://github.com/JWally/dfp-redteam-index/blob/main/guides/PROOF_MODELS_AND_CRYPTO.md) |

---

## How It Works & Integrates

The engine rides inside the host product's `lite` sensor, loaded via its script tag:

```
script-tag → company_toolkit → o/loader.js → o/lite.js?sessionId=…&postUrl=…
                  └── embeds the TMX engine: imgs.<fraudCDN>/ur1…d69.js (612,604 B)
                        └── window.top.tmx_profiling_started → profiling
```

- The TMX engine is a single ~612 KB bundle loaded only when profiling is requested (`profile=true`, a fresh `sessionId`).
- Entry point is the TMX convention (`tmx_profiling_started` / `tmx_profiling_complete`, `TMX_VER`), confirming this is the genuine ThreatMetrix client, just vendor-embedded.
- **The host `lite` sensor is not plumbing.** It's a full anti-detect library (`totalLies` engine, `lied` flags, `{data, totalLies}` return shape) that runs its own fingerprint + tamper sweep *alongside* TMX. Two independent lie-detectors in one bundle.

**The wire** — GET image/document beacons, not JSON POSTs:

```
h.online-metrix.net/<rand>                         profiling start
h64.online-metrix.net/<rand>                       continuation
w2txo5aa…alp.g.aa.online-metrix.net/<rand>         device-unique g.aa. subdomain
  query: ?<16-hex>=<base64url blob>  →  high-entropy binary (encrypted client-side)
  sets: tmx_guid (HttpOnly, on the fraud CDN domain)
```

The query payload is a single large token (`?<16-hex>=<~180-char base64url>`) that decodes to high-entropy binary — **encrypted/obfuscated client-side, not readable at the boundary**. This is the legacy "send us the ciphertext, we decrypt server-side" model.

**Server API shape.** The merchant backend calls the Session Query API (`session_id` + txn context) and gets back `review_status` (Pass/Challenge/Review/Reject), `risk_rating`, `reason_code[]`, `exact_id`, `fuzzy_device_id`, `device_first_seen`, and proxy/IP/TZ mismatch flags. What it **withholds**: the proprietary consortium graph edges and global cross-merchant links — only aggregate velocity/age/reason codes come back, by design (cross-merchant privacy). The client never sees a verdict oracle.

---

## How We Took It Apart

**The chokepoint was the string table.** The sensor (612 KB, `td_`-obfuscated) protects every string with a two-step XOR:

```js
// td_1f constructor: arg = "\xNN..." hex bytes
//   td_p = arg.substr(0, 32)              // first 32 bytes = XOR key
//   td_Q = parse remaining 2-char groups as hex  // the ciphertext
//   table = td_p[i%32] ^ td_Q[i]          // per-byte XOR
```

All 47 tables decrypt cleanly. The module IDs are **UUIDs** (`td_2o.tdz_68c4994be34d427d8efccef2aa90a536`, `tdz_c1e9fd1b…`, `tdz_f63b39ed…`, `tdz_4b7b8a57…`, `tdz_017a0559…`, `tdz_b6a67cfd…`, …) and they **differ between the own-stack build and the live aloyoga build** (`td_2o` vs `td_3D` namespace) — a per-deployment build fingerprint. Same logical table, different UUID. Highlights — **the complete TMX wire vocabulary**:

```
Wire params:
  &f= &af= &sxy= &dpr= &pl= &ph= &mt= &mn= &c= &z= &scd= &lh= &hh=
  &jso= &jsb= &jsou= &jsbu= &jsmu= &nhc= &ndm= &nmtp= &tzd= &mathr=
  &wglv= &wglr= &gl_h= &glh_h= &wii= &wei= &wi6= &wim= &wnid=
  &batst= &medh= &bbv=3 &jac=1 &je= &rev= &rsh=1 &uah= &audh= &ssi= &uistl=
  &sid_rnd= &sid_date= &sid_type= &sid_key= &sid_sig= &sifr=1/0 &jf= &ex3=…&ex6=
  &pm=yes/no            ← private-mode wire param (missed on first pass)

SID signing scheme (matches oracle's crypto_browser_id = EC public key):
  web:ecdsa ECDSA P-256  RSASSA-PKCS1-v1_5 SHA-256  web:rsa  jwk pubkey sigrnd nonce
  persisted: tmx-db / tmx-sid / tmx-sid1 / id / readonly / readwrite / 000230

Test-mode sentinels baked into the table: TESTDATA  TESTKEY
Browser-name table: Chrome Opera Edge Brave Android iPad iPhone
  Chromium-based browser Firefox Explorer Safari
OS/UA table: Windows 11  MacIntel  Vision…

WASM exports: murmur3_hash128  free   (full murmur3-128 hasher + manual allocator,
  loaded via WebAssembly.instantiateStreaming)
Worker protocol: self.postMessage([self.TMX_VER, self.OK/FAILED])
Canvas/WebGL probes: full shader sources + "Magenta 7px Arial",
  "PapayaWhip 23px Arial", "DarkOrange", "Fuchsia", toDataURL tests
WebRTC: internal_mdns / no_internal_data, turn transport=tcp/udp
```

**The beacon URL template** is itself stored in the string table. We decoded a full concrete example:

```
https://imgs.<fraudCDN>/TfSLIHGTPkJFKyuj?<16hex>=<opaque>&...oak946-<session>…
```

The XOR key `td_6l` for the body = **the session id string** (`oak946-<session-id>`).

**The body obfuscator — `td_3F`, fully inverted:**

```js
td_3F = function(data, key):
  DT = data.length + "&" + data
  for each char c in DT:
    v = c.charCodeAt(i) ^ (key.charCodeAt(i%len) & 10)   // only bit 0x08 of key!
    out += hex(v)                                          // 2 hex chars per byte
  // -> the wire value (then base64url'd)
```

**This is a reversible XOR encoding, not encryption.** The inverse:

```
decoded = [ b ^ (key[i%len] & 10) for each hex byte b ]
payload = strip leading "N&" length prefix
```

Round-trip verified with `scripts/tmx-break.py`: `encode → decode → identical` for any payload + the recovered key. **What stayed opaque:** the `.g.aa` profile token's per-key value alphabet, and the exact server-side scoring of `lie_count`.

**TMX's own anti-hook layer (new on the deep pass).** The engine isn't purely a collector — it defends itself:

- **Worker factory with terminate-on-throw.** `td_V` / `td_f` construct a `Worker`, and on throw they `terminate()` and **stringify the exception** — a CSP/blocked-worker tell.
- **RTC anti-hook.** `td_fH` checks `createDataChannel`; if it's missing or hooked it sets `td_Vr = true` (a "lied"/tamper flag) and bails. Otherwise it opens `createDataChannel(Math.random()…)` against `iceServers` from the string table.
- **Blob capability gate.** `window.URL.createObjectURL === null` → bail (Worker-blob probe).
- **ServiceWorker presence gate** feeds the profile.
- **WASM is a real hasher.** `murmur3_hash128` + `free` exports — murmur3-128 with manual memory management, not a toy.

**The host "oak" sensor — the real tamper engine.** The `lite` sensor wrapping TMX is a PerimeterX-class anti-detect library:

- **Native-code / hook detection.** `Function.prototype.toString`, `[native code]`, `getOwnPropertyDescriptor`, `getPrototypeOf`, plus stack-trace regexes `at Function\.toString`, `at Object\.toString`, `at (Function\.)?\[Symbol.hasInstance\]`, `at (Proxy\.)?\[Symbol.hasInstance\]`, `strict mode`. The helper compares `toString` of a function vs its prototype to flag monkey-patching. Result: `{data, totalLies}` via `reduce((x,o)=>x+t[o].length,0)`.
- **Prototype-integrity sweep** over a huge surface: `GPU`/`GPUAdapter` (`requestAdapter`, `requestAdapterInfo`), `FontFace`, `MediaDevices` (`enumerateDevices`, `getUserMedia`), `RTCPeerConnection`, `ServiceWorker`, `SharedWorker`, `Worker`, `History`, `Plugin`/`PluginArray`/`MimeTypeArray`, `Intl`, `CSSRule` (`style`, `cssText`), `Date`, `Math`, `Node` (`appendChild`, `insertBefore`), `Element`, `DOMRect`/`DOMRectReadOnly`, `HTMLCanvasElement`, `HTMLElement` (`clientHeight`, …).
- **`__sandboxed__` / `__mini_print__`** flags in the oak payload builder — explicit sandbox/iframe-context detection.
- **`incognito.isPrivate`** — a dedicated private-mode probe, separate from TMX's `private_browsing_mode`.
- **Scheme sniffing:** `brave://`, `edge://`, `puffin://`, `safari`, `[object SafariRemoteNotification]` — Brave/Edge/Puffin/Safari-Remote (iOS automation) detection. Plus `inAppWebView` and `currentScript` (script-origin/injection).
- **`webkitRequestFileSystem`** — legacy FS probe (quota/private-mode tell).

---

## Signals, Tells & Live Behavior

**From the 612 KB TMX engine:**

| Class | Count | Notable signals |
|---|---|---|
| `navigator` | 109 | UA, appVersion, userAgentData (brands/platform/architecture), languages, hardwareConcurrency, deviceMemory, vendor, platform, **getGamepads** |
| `screen` | 32 | width/height, avail, dpr, colorDepth, orientation |
| `getContext` | 27 | canvas 2d/webgl context probes |
| `storage` | 27 | localStorage/sessionStorage/indexedDB/quota probes |
| `performance` | 42 | timing entries, navigation |
| `webgl`/`fonts`/`audio`/`battery`/`RTCPeerConnection` | ~5-9 each | renderer, fonts, audio ctx, battery level/state, RTC/ICE |

**From the host "oak" sensor (the deeper probe set):**

- **WebGPU is first-class.** `navigator.gpu.requestAdapter()` → `{isFallbackAdapter, features:[…].sort(), limits:{…}}` enumerating ~30 limits (`maxBufferSize`, `maxTextureDimension2D`, `maxComputeWorkgroupSizeX/Y/Z`, `maxSamplerAnisotropy`, …). **`isFallbackAdapter` is the headless/software-GPU tell**, plus an `/RTC/gi` filter on adapter info to flag software adapters.
- **AudioWorklet fingerprint.** Full inline `AudioWorkletProcessor` source (`totalSamplesProcessed`, `sampleRate`, `frequency…`) — stronger than a plain `OfflineAudioContext` oscillator. Plus `offlineAudioContexts`, `createAnalyser`/`fftSize`/`gain`/`channelCountMode`/`AudioBuffer`/`duration`.
- **WebRTC STUN hardcoded to Cloudflare.** `stun:stun.cloudflare.com:3478`, `createDataChannel("dummyChannel")`, 4 ICE attempts / 2s timeout. Result `{ipAddresses:[…], lied:t}` — **`lied` flag on mDNS-vs-real-IP mismatch**. Independent of TMX's own `internal_mdns` probe.
- **Battery is a real `getBattery()` read:** `{charging, chargingTime, dischargingTime, level}`.
- **`navigator.storage.estimate()` quota heuristic:** flags `quota < 2e9` (2 GB) as a private-mode/incognito tell.
- **`getHighEntropyValues`** with explicit hints `["architecture","bitness","model","platformVersion","uaFullVersion","wow64"]`, plus separate **`bluetoothAvailability`** and **`permissions`** probes.
- **Permissions sweep** over `accelerometer, ambient-light-sensor, background-fetch, background-sync, bluetooth, camera, clipboard-read, clipboard-write, device-info, display-capture, gamepad, geolocation, gyroscope, magnetometer, …` — `clipboard-read`/`clipboard-write`/`display-capture`/`device-info` are the interesting ones (headless often returns `denied` or throws).
- **Intl deep probe:** `DateTimeFormat` (month/timeZoneName), `DisplayNames`, `ListFormat`, `PluralRules`, `RelativeTimeFormat` — a locale/timezone coherence fingerprint, independent of TMX's `timezone_data`.
- **CSS media-query matrix:** `forced-colors`, `inverted-colors`, `any-pointer`, `pointer`, `hover`, `prefers-reduced-motion`, `monochrome` — computed-style fingerprint (`cssMedia` / `cssMediaComputed`).
- **Rich font-render probe:** `DejaVu Sans`, `Helvetica Neue`, `Liberation Mono`, `Dancing Script`, `SignPainter-HouseScript Semibold`, `HoloLens MDL2 Assets`, `Segoe Fluent Icons`, `small-caption`, `Range.getClientRects`, `TextMetrics.fontBoundingBoxDescent`, `measureText`, `getLineDash`, plus a **CSS-transform sub-pixel matrix probe** (`#cRect4 { transform: matrix(1.11, 2.0001, -1.0001, 1… }`, `#cRect6 { transform: perspecti… }`, `rect-known`, `domrect-emoji`, `svg-container`, `font-size: 200px !important`).
- **Shadow DOM trap:** `attachShadow({mode:…})` + a `1px` div inside a `{opacity:0, pointerEvents:none, zIndex:-1}` host — layout/rect fingerprint in an isolated tree.

Nothing exotic in the *categories* — the classic TMX mix. What matters is *how much* is cross-checked server-side, and how much independent tamper work the host sensor layers on top.

**The oracle.** The test estate's session-data endpoint returns the full decrypted `profile_data` per `sessionId`:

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

**The differential — headless vs clean launch (the oracle in action):**

| Signal | Headless/automated | Clean-launch Chrome |
|---|---|---|
| `device_id` | `57dab10a-…` | `0b73e2bf-…` (different) |
| `lie_count` | **3** | **0** |
| `anomalies.MAJOR` | UA/appVersion/userAgentData scope mismatches | **none** |
| `private_browsing_mode` | ENABLED (false positive) | DISABLED |
| timezone offset | findable mismatch (offset 360 vs computed −360) | consistent |

TMX detects headless by **cross-checking the browser's own story** (navigator scope mismatches, measured-vs-computed timezone) — not a `webdriver` flag. The launch signature decides; identity is server-assessed with history (`device_first_seen`, IP reputation). Two different environments → two different `device_id`s; the same environment across runs holds the same ID.

**Live on aloyoga.com (via Keyring).** The Keyring Shopify script-tag splits profiling into `'oak'` (Keyring's own) and `'tmx'` channels (`samplingRates: {tmx:1, oak:1}`), with `tmx.orgId` baked in. TMX org id on aloyoga = `w2txo5aa`; `session_id` is the Shopify checkout id from `/checkouts/(?:cn|co)/([^/]+)`. Full hop chain observed live (fresh per page load):

```
h.online-metrix.net/fp/tags?org_id=w2txo5aa&session_id=<sid>   → clear.png + check.js;<CIS3SID=…>
h.online-metrix.net/<rand>                                     (125 KB obfuscated loader)
h64.online-metrix.net/<rand>                                   (0-byte probe)
w2txo5aa<46-hex>.g.aa.online-metrix.net/<rand>                 (200, on-org probe; tail hex rotates)
```

Identity cookies set on the vendor CDN: `tmx_guid` (~60-char base64url) + `thx_guid` (32-hex), both on `<keyring-img-cdn>`. Final data exfil: an **invisible 1×1 PNG beacon** on the `.g.aa` org host + a ~400-char payload token on an `h.online-metrix.net` data-hop.

The data-hop token (840 hex chars = 420 bytes, prefix `3c333c2c…` = `<3<,`) is a **hex-wrapped, XOR/rotate-obfuscated key=value profile**:

```
<3<,skdUrfd=vfpWlCAi8lO=og9eYHv<&{id]fc|m?1594:>9699&qin_|ypg?umj8eadqi,
{knUkgy73859123;84052c0<<:io3f0809062:0i044:cg;n81:;05094:0026gi=;27e0i;
81k?d01>28e80dc9=;9db:k>jg9lbd928=223240?5e:ed=306=hf00;…
.yafUyie=90<50002…
```

Field names are stable across sessions (obfuscated but consistent): `skdUrfd` (rotates — timestamp), `fc|m`, `qin_|ypg`, `84052c0=io3f0809062:0i044:cg`, `81k`, `jg9lbd928`, `306=hf00`, `01c3`, `a465c`, `102cfj`, `yafUyie` (grows — device bits). Decode primitives recovered from the captured injector (`td_6f`, `td_3H`, `td_0D`, `td_4w` — extracted into `scripts/td5c-defs`).

---

## Quirks & Novelties

- **Device-unique `g.aa.` subdomains.** The org subdomain (`w2txo5aa<46-hex>.g.aa.online-metrix.net`) rotates its tail hex per session — a per-device routing label baked into DNS, not the query string. Nice hygiene.
- **`crypto_browser_id` is an EC public key.** P-256, base64 DER in the profile — a hardware-anchored-ish identity component minted per device, alongside the separate `fuzzy_browser_id`.
- **SID signing with a server-delivered `CIS3SID`, persisted in IndexedDB.** `web:ecdsa` / ECDSA P-256 / `RSASSA-PKCS1-v1_5 SHA-256` / JWK pubkey — the identity is session-bound to a server-issued token, which is exactly why live replay returns 400. The SID table spells out the storage: `tmx-db` / `tmx-sid` / `tmx-sid1` object store, `readonly`/`readwrite` modes, format tag `000230`.
- **`&pm=yes/no` is a private-mode wire param** — the first-pass wire list missed it. The same table carries `TESTDATA` / `TESTKEY` sentinels (a QA backdoor string baked into production) and the browser-name table (`Chrome/Opera/Edge/Brave/Android/iPad/iPhone/Chromium-based browser/Firefox/Explorer/Safari`).
- **Per-build UUID table IDs.** `td_2o.tdz_<uuid>` on the own-stack build vs `td_3D.tdz_<uuid>` on the live aloyoga build — the same logical table gets a different UUID per deployment. A build fingerprint hiding in plain sight.
- **WASM murmur3-128 with manual memory management.** `murmur3_hash128` + `free` exports, loaded via `WebAssembly.instantiateStreaming` — a real hasher, not a toy, kept out of plain JS.
- **TMX defends its own RTC.** `td_fH` sets `td_Vr = true` (a "lied" flag) when `createDataChannel` is missing or hooked — TMX's own anti-hook on the WebRTC surface.
- **The host "oak" sensor is a PerimeterX-class tamper engine.** Native-code `toString` checks,
`Function.prototype.toString` integrity probes, and a `debugger`-trap loop — the host product ships its own anti-tamper layer *on top of* TMX, so the two obfuscation stacks are stacked, not merged.

- **`&pm=yes/no` is a private-mode wire param** — the first-pass wire list missed it. The same table carries `TESTDATA` / `TESTKEY` sentinels (a QA backdoor string baked into production) and the browser-name table (`Chrome/Opera/Edge/Brave/Android/iPad/iPhone/Chromium-based browser/Firefox/Explorer/Safari`).
- **Per-build UUID table IDs.** `td_2o.tdz_<uuid>` on the own-stack build vs `td_3D.tdz_<uuid>` on the live aloyoga build — the same logical table gets a different UUID per deployment. A build fingerprint hiding in plain sight.
- **WASM murmur3-128 with manual memory management.** `murmur3_hash128` + `free` exports, loaded via `WebAssembly.instantiateStreaming` — a real hasher, not a toy, kept out of plain JS.
- **TMX defends its own RTC.** `td_fH` sets `td_Vr = true` (a "lied" flag) when `createDataChannel` is missing or hooked — TMX's own anti-hook on the WebRTC surface.
- **The host "oak" sensor is a PerimeterX-class tamper engine.** Native-code `toString` checks, `Function.prototype.toString` integrity probes, and a `debugger`-trap loop — the host product ships its own anti-tamper layer *on top of* TMX, so the two obfuscation stacks are stacked, not merged.

---

## Quirks & Novelties (continued)

- **`crypto_browser_id` is an EC public key.** P-256, base64 DER in the profile — a hardware-anchored-ish identity component minted per device, alongside the separate `fuzzy_browser_id`.
- **SID signing with a server-delivered `CIS3SID`, persisted in IndexedDB.** `web:ecdsa` / ECDSA P-256 / `RSASSA-PKCS1-v1_5 SHA-256` / JWK pubkey — the identity is session-bound to a server-issued token, which is exactly why live replay returns 400. The SID table spells out the storage: `tmx-db` / `tmx-sid` / `tmx-sid1` object store, `readonly`/`readwrite` modes, format tag `000230`.
- **`&pm=yes/no` is a private-mode wire param** — the first-pass wire list missed it. The same table carries `TESTDATA` / `TESTKEY` sentinels (a QA backdoor string baked into production) and the browser-name table (`Chrome/Opera/Edge/Brave/Android/iPad/iPhone/Chromium-based browser/Firefox/Explorer/Safari`).
- **Per-build UUID table IDs.** `td_2o.tdz_<uuid>` on the own-stack build vs `td_3D.tdz_<uuid>` on the live aloyoga build — the same logical table gets a different UUID per deployment. A build fingerprint hiding in plain sight.
- **WASM murmur3-128 with manual memory management.** `murmur3_hash128` + `free` exports, loaded via `WebAssembly.instantiateStreaming` — a real hasher, not a toy, kept out of plain JS.
- **TMX defends its own RTC.** `td_fH` sets `td_Vr = true` (a "lied" flag) when `createDataChannel` is missing or hooked — TMX's own anti-hook on the WebRTC surface.
- **The host "oak" sensor is a PerimeterX-class tamper engine.** Native-code `toString` checks, `Function.prototype.toString` integrity probes, and a `debugger`-trap loop — the host product ships its own anti-tamper layer *on top of* TMX, so the two obfuscation stacks are stacked, not merged.

---

## Strengths, Weaknesses & Builder Takeaway

**Copy:**
- Server-side device graph + first-seen history (`device_first_seen`, `ip_address_first_seen`) — the deepest moat in the atlas.
- Scope-mismatch cross-checks: make UA / appVersion / userAgentData agree-or-disagree a first-class signal.
- Measured-vs-computed timezone comparison instead of trusting the reported zone.
- EC-key device identity (`crypto_browser_id`) alongside a fuzzy fingerprint.
- Signed SID bound to a server-issued session (`CIS3SID`) — kills replay.

**Avoid:**
- Trusting a `td_3F`-style XOR as protection. It round-trips; any captured beacon is decodable and any payload encodable with the session key.
- Assuming `webdriver` is a useful tell — TMX doesn't use it and neither should you.
- Treating client obfuscation as the security boundary. TMX's real defense is server-side; the client is a speed bump.

**The honest distinction:** TMX's client obfuscation is *weaker than its reputation* (a reversible XOR), but its server-side graph is the *strongest moat in the project* — the opposite trade-off from Sift (readable wire, server trusts client) or SEON (readable wire, client-minted session).

---

---

## Deep Static Bundle Teardown — Pure `tmx-sensor.js` vs. Host Sensor

### 1. Headline Discovery

The unpacked bundle is a three-layer fingerprinting stack: a **105 KB "lite" sensor** (Keyring-hosted, obfuscated with `_0x` string tables), a **612 KB `tmx-sensor.js`** that lazily instantiates a **WASM module** (`WebAssembly.instantiateStreaming` / `instantiate` with a `td_kA` import object), and a **690 KB `aloyoga-tmx-check.js`** that ships a hand-rolled **SHA-256** implementation (`h0=1779033703 … h7=1541459225`) alongside the sensor. The lite sensor's own string table leaks its entire collection taxonomy in plaintext — `["intl","gpu","offlineAudioContext",…,"cookieMonster","css","cssMedia",…,"svg","timezone",…,"windowFeatures"]` — so the "obfuscation" is cosmetic.

### 2. Exact Unpacked Mechanics

**Lite sensor (105 KB) — collection modules (`an` array, verbatim):**
- `intl`, `gpu`, `offlineAudioContext`, `cookieMonster`, `css`, `cssMedia`, `svg`, `timezone`, `windowFeatures`
- WebGL probe: `getExtension("WEBGL_debug_renderer_info")` → `UNMASKED_VENDOR_WEBGL` / `UNMASKED_RENDERER_WEBGL`
- UA-CH: `navigator.userAgentData.getHighEntropyValues([...])` with `fullVersionList`, `platformVersion`, `uaFullVersion`, `wow64`, `model`
- Storage: `navigator.storage.estimate()` → flags `quota < 2e9` as suspicious
- Battery: `navigator.getBattery`; Media: `enumerateDevices`; WebRTC: `RTCPeerConnection`
- Hashing: `Fe = async(e,t="SHA-1") => Bt(t, JSON.stringify(e))` — **SHA-1 over JSON-serialized fingerprint**
- Nonce: `String(Math.random()*nn+xn)+Math.random().toString(36).slice(-7)`

**`tmx-sensor.js` (612 KB) — WASM + lie detection:**
- WASM bootstrap: `td_bh()` checks `instantiateStreaming`, `td_zE()` checks `instantiate`, `td_Pm()` gates on `WebAssembly.Memory`, `TextDecoder`, `TextEncoder`, `Uint8Array`, `Int32Array`, `Float*Array` presence
- Import object `td_kA`, exports accessed via `td_N5.instance.exports.free`
- `td_3F` = string-encode helper (`td_b.length+"&"+td_b`); `td_O4` = LEB128 varint encoder
- Worker probe: `new Worker(td_d)` with `terminate()` on failure
- `OfflineAudioContext(1, 44100, 44100)` — 1ch/44.1kHz render
- `speechSynthesis.getVoices()` enumeration; `navigator.storage.estimate()` quota check
- `RTCPeerConnection` / `webkitRTCPeerConnection` fallback chain

**`aloyoga-tmx-check.js` (690 KB) — crypto + lie detector:**
- Full SHA-256 (`JS_SHA256_NO_NODE_JS` guard, `Array.isArray` monkey-patch)
- Lie detector `x(()=>Target,{target:[...]})` over: `MediaDevices` (`enumerateDevices`,`getUserMedia`), `Navigator`, `Node`, `OffscreenCanvas`, `OffscreenCanvasRenderingContext2D`, `WebGL2RenderingContext`, `RTCPeerConnection` (`ignore:["peerIdentity"]`), `Plugin`, `PluginArray`, `MimeTypeArray`, `ServiceWorker`, `SharedWorker`, `Worker`, `History`
- Native-code regexes: `/at Function\.toString/`, `/at Object\.toString/`, `/at (Function\.)?\[Symbol\.hasInstance\]/`, `/at (Proxy\.)?\[Symbol\.hasInstance\]/`, `/strict mode/`
- Output: `{lieDetector, lieList, lieDetail, lieCount, propsSearched}`

### 3. Killer Quirks & Novelties

- **`totalLies` as a first-class field.** The lite sensor literally names its tamper counter `totalLies` and ships `lieList`/`lieDetail`/`lieCount` — the anti-bot verdict is a lie *inventory*, not a boolean.
- **`phantom has no body`** — a string in the lite sensor's table, presumably a DOM-probe failure sentinel. Delightfully ominous.
- **CSS-as-fingerprint.** Hardcoded rules like `#cRect6 { border: solid 2px; border-color: #f72585; transform: perspective(12890px) translateZ(101.5px); }` and `margin-left: 15.0000009099rem` — sub-pixel layout math to detect renderer/zoom tampering.
- **`255255255255171171171255…`** — precomputed RGB pixel strings for canvas hash comparison (no `toDataURL` round-trip needed).
- **`Math.PI.toString()`, `Math.E.toString()`, `Math.random.toString()`** seeded into the hash — constant-tampering detection.
- **`noise factor unavailable`** and **`unknown rotate dimensions`** — graceful-degradation strings that reveal the sensor *expects* to be probed.
- **`cipherTextSignature`** and **`exportKey`/`jwk`** in the lite sensor — subtle-crypto key export is in scope.
- **`inAppWebView`** detection string — targets embedded webviews specifically.

### 4. Builder Takeaway (Copy vs. Avoid)

**Copy:**
- The **lie-detector-as-data-structure** pattern (`lieList`/`lieDetail`/`propsSearched`) — ship tamper evidence, let the server score it.
- **Native-code regex battery** (`/at Function\.toString/`, `[Symbol.hasInstance]` variants) — cheap, high-signal.
- **Sub-pixel CSS layout probes** with absurd precision (`15.0000009099rem`) — catches zoom/renderer spoofing that integer probes miss.
- **WASM capability gating** (`td_Pm`) before instantiation — fail closed, degrade gracefully.

**Avoid:**
- **SHA-1 for fingerprint hashing** (`Fe` defaults to `"SHA-1"`) — the 690 KB sibling already ships SHA-256; use it.
- **Plaintext taxonomy in the string table** — the entire `an` module list is greppable in 30 seconds.
- **`Math.random()` nonces** — `rn` uses `Math.random()` twice; predictable.
- **Monkey-patching `Array.isArray`** in the SHA-256 shim — global pollution that other scripts will trip over.
- **`totalLies` as a wire field name** — free intel for anyone reading your traffic.

## Demo, Artifacts & Files

**Repro:**

```
wire = hex( (len(payload) + "&" + payload) XOR (key[i%len] & 10) ) → base64url
```

Round-trip verified with `scripts/tmx-break.py`.

**Writeups:**
- [THREATMETRIX_ASSESSMENT_2026_11_01.md](THREATMETRIX_ASSESSMENT_2026_11_01.md) — full assessment (oracle + differential)
- [THREATMETRIX_BREAK_2026_11_01.md](THREATMETRIX_BREAK_2026_11_01.md) — the full client-side break
- [TMX_ALOYOGA_LIVE_2026_12_02.md](TMX_ALOYOGA_LIVE_2026_12_02.md) — live on aloyoga.com via Keyring

**Artifacts:**
- `artifacts/tmx-sensor.js` — the embedded TMX engine (612 KB)
- `artifacts/<keyring-host-lite-sensor>.js` — the host product's lite sensor
- `artifacts/tables-readable.json` — all 47 decoded string tables
- `artifacts/flow.json`, `capture.json`, `clean-profile.json` — oracle + wire captures

**Scripts:**
- `scripts/tmx-break.py` — the string-table decoder + `td_3F` encode/decode round-trip proof
- `scripts/tmx-oracle.mjs`, `tmx-wire-capture.mjs`, `tmx-clean-launch-diff.mjs` — repro scripts
- `scripts/td5c-defs` — decode primitives (`td_6f`, `td_3H`, `td_0D`, `td_4w`) extracted from the live injector

**Scope & caveats.** Own-stack oracle read is 🟢; **live aloyoga read is partial** (structure + field stability; value alphabet not fully inverted). Tamper on own stack was a local re-encode; **live tamper → not accepted (400)**. Mint is **not possible** (server issues `CIS3SID` + state). TMX is exercised here as embedded inside Keyring's Shopify integration — the `<keyring-img-cdn>` host is a Keyring CDN property, not a TMX component.

> Test-host / ingest names redacted as placeholders (`<TEST_HOST>`, `<INGEST_HOST>`, `<INGEST_DOMAIN>`) per request.
- **Deep static RE companion (2026-12-05):** [`DEEP_STATIC_RE_2026_12_05.md`](DEEP_STATIC_RE_2026_12_05.md)
