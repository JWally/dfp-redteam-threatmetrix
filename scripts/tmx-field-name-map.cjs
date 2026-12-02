#!/usr/bin/env node
// Try to map aloyoga profile-token field names to the known TMX param set via char transforms.
const known = ['f', 'af', 'sxy', 'dpr', 'pl', 'ph', 'mt', 'mn', 'c', 'z', 'scd', 'lh', 'hh', 'jso', 'jsb', 'jsou', 'jsbu', 'jsmu', 'nhc', 'ndm', 'nmtp', 'tzd', 'mathr', 'jb', 'lq', 'ja', 'jac', 'bbv', 'je', 'rsh', 'rev', 'medh', 'uah', 'ex3', 'ex4', 'ex5', 'ex6', 'shd', 'bpco', 'csp_nonce', 'la_old', 'jf', 'lsb', 'lsa', 'tdid', 'fid', 'rd', 'h1', 'i', 'gcp', 'ls', 'sid', 'di'];
const obf = ['skdUrfd', 'fc|m', 'qin_|ypg', 'knUkgy', 'yafUyie', '84052c0', '81k', 'jg9lbd928', '306', '01c3', 'a465c', '102cfj', 'm2cd70m8', 'io3f0809062:0i044:cg', 'umj8eadqi'];

// strategy: try fixed char shifts (XOR / +n) on each obf name to see if it lands in known set
for (const o of obf) {
  let best = null;
  for (let x = 0; x < 256; x++) {
    const c = [...o].map(ch => ch === '|' ? '|' : ch === ':' ? ':' : String.fromCharCode(ch.charCodeAt(0) ^ x)).join('');
    if (known.includes(c)) { best = { mode: 'xor', x, c }; break; }
  }
  if (!best) {
    for (let sh = -30; sh <= 30; sh++) {
      const c = [...o].map(ch => {
        if (ch === '|' || ch === ':' || ch === '`' || ch === '_' || ch === '?') return ch;
        return String.fromCharCode(ch.charCodeAt(0) + sh);
      }).join('');
      if (known.includes(c)) { best = { mode: 'shift', sh, c }; break; }
    }
  }
  console.log(o, '->', best ? JSON.stringify(best) : '(no direct match)');
}
// also: maybe obf names = known name with per-char +n on letters only (tmx style)
console.log('--- letter-only transforms ---');
for (const o of obf) {
  for (let sh = -15; sh <= 15; sh++) {
    const c = [...o].map(ch => /[a-zA-Z]/.test(ch) ? String.fromCharCode(ch.charCodeAt(0) + sh) : ch).join('');
    if (known.includes(c)) console.log(o, '-letter+', sh, '->', c);
  }
}