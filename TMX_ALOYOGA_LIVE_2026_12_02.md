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