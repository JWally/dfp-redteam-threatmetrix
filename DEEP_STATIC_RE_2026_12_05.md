# Deep Static Bundle Teardown (2026-12-05)

> Companion static-RE pass over the local production JS/WASM bundles captured in this repository. Back to [README.md](README.md) · [Field Atlas](https://github.com/JWally/dfp-redteam-index/blob/main/guides/DEEP_BUNDLE_TEARDOWNS.md).

# Deep Static RE Teardown — `02_threatmetrix`

## 1. Headline Discovery

The unpacked bundle is a three-layer fingerprinting stack: a **105 KB "lite" sensor** (Keyring-hosted, obfuscated with `_0x` string tables), a **612 KB `tmx-sensor.js`** that lazily instantiates a **WASM module** (`WebAssembly.instantiateStreaming` / `instantiate` with a `td_kA` import object), and a **690 KB `aloyoga-tmx-check.js`** that ships a hand-rolled **SHA-256** implementation (`h0=1779033703 … h7=1541459225`) alongside the sensor. The lite sensor's own string table leaks its entire collection taxonomy in plaintext — `["intl","gpu","offlineAudioContext",…,"cookieMonster","css","cssMedia",…,"svg","timezone",…,"windowFeatures"]` — so the "obfuscation" is cosmetic.

## 2. Exact Unpacked Mechanics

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

## 3. Killer Quirks & Novelties

- **`totalLies` as a first-class field.** The lite sensor literally names its tamper counter `totalLies` and ships `lieList`/`lieDetail`/`lieCount` — the anti-bot verdict is a lie *inventory*, not a boolean.
- **`phantom has no body`** — a string in the lite sensor's table, presumably a DOM-probe failure sentinel. Delightfully ominous.
- **CSS-as-fingerprint.** Hardcoded rules like `#cRect6 { border: solid 2px; border-color: #f72585; transform: perspective(12890px) translateZ(101.5px); }` and `margin-left: 15.0000009099rem` — sub-pixel layout math to detect renderer/zoom tampering.
- **`255255255255171171171255…`** — precomputed RGB pixel strings for canvas hash comparison (no `toDataURL` round-trip needed).
- **`Math.PI.toString()`, `Math.E.toString()`, `Math.random.toString()`** seeded into the hash — constant-tampering detection.
- **`noise factor unavailable`** and **`unknown rotate dimensions`** — graceful-degradation strings that reveal the sensor *expects* to be probed.
- **`cipherTextSignature`** and **`exportKey`/`jwk`** in the lite sensor — subtle-crypto key export is in scope.
- **`inAppWebView`** detection string — targets embedded webviews specifically.

## 4. Builder Takeaway (Copy vs. Avoid)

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
