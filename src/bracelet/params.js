// Every number that shapes the bracelet lives here. Units are millimetres.
export const DEFAULTS = {
  wrist: 170,        // measured wrist, all the way round
  ease: 12,          // extra room so it can move
  ovality: 1.14,     // a wrist is wider than it is deep
  pitch: 6.7,        // hinge to hinge distance we aim for
  stone: 4.0,        // stone diameter
  halfWidth: 5.4,    // half the width of one shell
  legReach: 10.6,    // how far a leg goes from the centre line
  legSweep: 3.2,     // how far a leg leans back
  legRadius: 0.72,   // thickness of the leg where it leaves the shell
  headLength: 14,
  tailLength: 13,
  pin: 0.55,         // hinge pin radius
  pinGap: 0.17,      // air between the pin and the ring that turns on it
};

export const LIMITS = {
  wrist: [140, 210], stone: [3, 4.4], legReach: [8, 13], legSweep: [0, 5],
};

export function withDefaults(p = {}) {
  const out = { ...DEFAULTS, ...p };
  for (const [k, [lo, hi]] of Object.entries(LIMITS)) {
    if (!Number.isFinite(out[k])) throw new Error(`${k} must be a number`);
    out[k] = Math.min(hi, Math.max(lo, out[k]));
  }
  return out;
}
