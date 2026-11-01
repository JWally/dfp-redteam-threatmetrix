# ThreatMetrix — client obfuscation BROKEN (deep pass, 2026-11-01)

**We decoded the entire ThreatMetrix client-side obfuscation.** This is the
"break it ourselves" pass — no oracle used for the *decoding* (the oracle is
used only to confirm the server-side meaning of what we recovered). Full
methodology in `THREATMETRIX_ASSESSMENT_2026_11_01.md`.

---

## 1. The string table — fully decoded (47 modules)

The sensor (612 KB, `td_`-obfuscated) protects every string with a two-step
XOR:

```js
// td_1f constructor: arg = "\xNN..." hex bytes
//   td_p = arg.substr(0, 32)              // first 32 bytes = XOR key
//   td_Q = parse remaining 2-char groups as hex  // the ciphertext
//   table = td_p[i%32] ^ td_Q[i]          // per-byte XOR
```

All 47 tables decrypt cleanly (we recovered them). Highlights — **the complete
TMX wire vocabulary**:

```
Wire params:
  &f= &af= &sxy= &dpr= &pl= &ph= &mt= &mn= &c= &z= &scd= &lh= &hh=
  &jso= &jsb= &jsou= &jsbu= &jsmu= &nhc= &ndm= &nmtp= &tzd= &mathr=
  &wglv= &wglr= &gl_h= &glh_h= &wii= &wei= &wi6= &wim= &wnid=
  &batst= &medh= &bbv=3 &jac=1 &je= &rev= &rsh=1 &uah= &audh= &ssi= &uistl=
  &sid_rnd= &sid_date= &sid_type= &sid_key= &sid_sig= &sifr=1/0 &jf= &ex3=…&ex6=

SID signing scheme (matches oracle's crypto_browser_id = EC public key):
  web:ecdsa ECDSA P-256  RSASSA-PKCS1-v1_5 SHA-256  web:rsa  jwk pubkey sigrnd nonce

WASM exports: murmur3_*  (the fingerprint hasher runs in WebAssembly)
Worker protocol: self.postMessage([self.TMX_VER, self.OK/FAILED])
Canvas/WebGL probes: full shader sources + "Magenta 7px Arial",
  "PapayaWhip 23px Arial", "DarkOrange", "Fuchsia", toDataURL tests
WebRTC: internal_mdns / no_internal_data, turn transport=tcp/udp
```

## 2. The wire beacon — URL template decoded

The beacon **URL template** itself is stored in the string table. We decoded a
full concrete example:

```
https://imgs.signifyd.com/TfSLIHGTPkJFKyuj?<16hex>=<opaque>&...oak946-<session>…
```

The XOR key `td_6l` for the body = **the session id string**
(`oak946-<session-id>`).

## 3. The body obfuscator — `td_3F`, fully inverted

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

**Round-trip verified** (`scripts/tmx-break.py`): `encode → decode → identical`
for any payload + the recovered key.

## 4. What this means

- **The client obfuscation is fully readable and forgeable.** Any captured
  beacon can be decoded with its session key; any payload can be encoded
  (minted) with the same algorithm.
- **Why TMX still holds up despite this:** the *inputs* are what matter —
  the canvas/WebGL probes, the WASM murmur3, the SID signature, and the
  server-side device graph + history. The wire encoding is a speed bump, but
  TMX's real defense is the server-side profile (device_first_seen, IP
  reputation, lie_count/anomalies cross-checks), which the oracle shows us.
- This is the honest distinction: **TMX's client obfuscation is weaker than its
  reputation** (a reversible XOR), but **its server-side graph is the strongest
  moat in the project** — the opposite trade-off from Sift (readable wire,
  server trusts client) or SEON (readable wire, client-minted session).

## 5. Files

- `scripts/tmx-break.py` — the string-table decoder + td_3F encode/decode
  round-trip proof
- `artifacts/tables-readable.json` — all 47 decoded string tables
- `artifacts/tmx-sensor.js` — the engine
- `THREATMETRIX_ASSESSMENT_2026_11_01.md` — the full assessment (oracle +
  differential)

## 6. Summary line

> *"TMX's client obfuscation is a reversible XOR: the full string table (47
> modules: wire params, WASM exports, SID-signing scheme, shaders) decodes
> cleanly, the beacon URL template + body key are recoverable, and the
> `td_3F` encoder (len&payload XOR key&10 → hex → base64url) round-trips. We
> can read and mint the wire format ourselves. What keeps TMX strong is
> NOT the client — it's the server-side device graph, the WASM-hashed canvas
> probes, and the signed SID."*
