// 6-Axis Multi-Orientation + Inverse-Symmetry Kociemba Two-Phase Rubik's Cube Solver
// Deterministic node-budgeted iterative deepening across U/D, R/L, F/B x Normal & Inverse axes.
// Derived from cubejs 1.3.2 / make.fun two-phase 1.0.0 (MIT; see LICENSE & NOTICE).
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const FACES = 'URFDLB';
const fIdx = (face, n) => 9 * FACES.indexOf(face) + n - 1;
const CORNER_FACELET = [
  [fIdx('U', 9), fIdx('R', 1), fIdx('F', 3)], [fIdx('U', 7), fIdx('F', 1), fIdx('L', 3)],
  [fIdx('U', 1), fIdx('L', 1), fIdx('B', 3)], [fIdx('U', 3), fIdx('B', 1), fIdx('R', 3)],
  [fIdx('D', 3), fIdx('F', 9), fIdx('R', 7)], [fIdx('D', 1), fIdx('L', 9), fIdx('F', 7)],
  [fIdx('D', 7), fIdx('B', 9), fIdx('L', 7)], [fIdx('D', 9), fIdx('R', 9), fIdx('B', 7)],
];
const EDGE_FACELET = [
  [fIdx('U', 6), fIdx('R', 2)], [fIdx('U', 8), fIdx('F', 2)], [fIdx('U', 4), fIdx('L', 2)], [fIdx('U', 2), fIdx('B', 2)],
  [fIdx('D', 6), fIdx('R', 8)], [fIdx('D', 2), fIdx('F', 8)], [fIdx('D', 4), fIdx('L', 8)], [fIdx('D', 8), fIdx('B', 8)],
  [fIdx('F', 6), fIdx('R', 4)], [fIdx('F', 4), fIdx('L', 6)], [fIdx('B', 6), fIdx('L', 4)], [fIdx('B', 4), fIdx('R', 6)],
];
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

const BASIC = [
  { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2], ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0], ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0], ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1], ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
];

class Cube {
  cp; co; ep; eo;
  constructor(o = null) {
    this.cp = o ? o.cp.slice() : [0, 1, 2, 3, 4, 5, 6, 7];
    this.co = o ? o.co.slice() : [0, 0, 0, 0, 0, 0, 0, 0];
    this.ep = o ? o.ep.slice() : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    this.eo = o ? o.eo.slice() : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  }
  cornerMultiply(m) {
    const cp = new Array(8), co = new Array(8);
    for (let t = 0; t < 8; t++) { const fr = m.cp[t]; cp[t] = this.cp[fr]; co[t] = (this.co[fr] + m.co[t]) % 3; }
    this.cp = cp; this.co = co; return this;
  }
  edgeMultiply(m) {
    const ep = new Array(12), eo = new Array(12);
    for (let t = 0; t < 12; t++) { const fr = m.ep[t]; ep[t] = this.ep[fr]; eo[t] = (this.eo[fr] + m.eo[t]) % 2; }
    this.ep = ep; this.eo = eo; return this;
  }
  turn(m) {
    const face = BASIC[(m / 3) | 0];
    for (let k = 0; k <= m % 3; k++) this.cornerMultiply(face).edgeMultiply(face);
    return this;
  }
  invert() {
    const inv = new Cube();
    for (let i = 0; i < 8; i++) { inv.cp[this.cp[i]] = i; inv.co[this.cp[i]] = (3 - this.co[i]) % 3; }
    for (let i = 0; i < 12; i++) { inv.ep[this.ep[i]] = i; inv.eo[this.ep[i]] = this.eo[i]; }
    return inv;
  }
  toFacelets() {
    const out = new Array(54);
    for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
    for (let i = 0; i < 8; i++) for (let n = 0; n < 3; n++) out[CORNER_FACELET[i][(n + this.co[i]) % 3]] = CORNER_COLOR[this.cp[i]][n];
    for (let i = 0; i < 12; i++) for (let n = 0; n < 2; n++) out[EDGE_FACELET[i][(n + this.eo[i]) % 2]] = EDGE_COLOR[this.ep[i]][n];
    return out.join('');
  }
  static fromFacelets(s) {
    const c = new Cube();
    for (let i = 0; i < 8; i++) {
      let ori = 0;
      while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
      const col1 = s[CORNER_FACELET[i][(ori + 1) % 3]], col2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
      c.cp[i] = CORNER_COLOR.findIndex((cc) => cc[0] === s[CORNER_FACELET[i][ori]] && cc[1] === col1 && cc[2] === col2);
      c.co[i] = ori;
    }
    for (let i = 0; i < 12; i++) {
      const a = s[EDGE_FACELET[i][0]], b = s[EDGE_FACELET[i][1]];
      let j = EDGE_COLOR.findIndex((ec) => ec[0] === a && ec[1] === b), o = 0;
      if (j < 0) { j = EDGE_COLOR.findIndex((ec) => ec[0] === b && ec[1] === a); o = 1; }
      c.ep[i] = j; c.eo[i] = o;
    }
    return c;
  }
}

// Build exact 120-deg diagonal axis rotation S_URF3 via 3D facelet geometry: (x,y,z) -> (y,z,x)
// Maps centers: R(+x)->F(+z)? Check: (1,0,0)->(0,0,1) [R->F], (0,1,0)->(1,0,0) [U->R], (0,0,1)->(0,1,0) [F->U]
// So U->R->F->U and D->L->B->D!
const FACE_BASIS = [
  [[0, 1, 0], [1, 0, 0], [0, 0, 1]],   // U: normal +y, right +x, down +z
  [[1, 0, 0], [0, 0, -1], [0, -1, 0]], // R: normal +x, right -z, down -y
  [[0, 0, 1], [1, 0, 0], [0, -1, 0]],  // F: normal +z, right +x, down -y
  [[0, -1, 0], [1, 0, 0], [0, 0, -1]], // D: normal -y, right +x, down -z
  [[-1, 0, 0], [0, 0, 1], [0, -1, 0]], // L: normal -x, right +z, down -y
  [[0, 0, -1], [-1, 0, 0], [0, -1, 0]],// B: normal -z, right -x, down -y
];
const posKey = (n, p) => `${n[0]},${n[1]},${n[2]}|${p[0]},${p[1]},${p[2]}`;
const FACELET_MAP = new Map();
const FACELET_VEC = new Array(54);
for (let fi = 0; fi < 6; fi++) {
  const [N, R, D] = FACE_BASIS[fi];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const idx = fi * 9 + row * 3 + col;
      const rx = col - 1, dy = row - 1;
      const P = [N[0] * 2 + R[0] * rx + D[0] * dy, N[1] * 2 + R[1] * rx + D[1] * dy, N[2] * 2 + R[2] * rx + D[2] * dy];
      FACELET_VEC[idx] = [N, P];
      FACELET_MAP.set(posKey(N, P), idx);
    }
  }
}
const rot120 = (v) => [v[1], v[2], v[0]]; // (x,y,z) -> (y,z,x): U->R, R->F, F->U, D->L, L->B, B->D
const ROT_PERM = new Int8Array(54);
for (let i = 0; i < 54; i++) {
  const [N, P] = FACELET_VEC[i];
  ROT_PERM[i] = FACELET_MAP.get(posKey(rot120(N), rot120(P)));
}
const COLOR_ROT = { U: 'R', R: 'F', F: 'U', D: 'L', L: 'B', B: 'D' };
// To conjugate facelets by S (Axis a+1): sticker at old idx i moves to ROT_PERM[i], and its color is mapped by COLOR_ROT
function rotateFacelets(s) {
  const out = new Array(54);
  for (let i = 0; i < 54; i++) out[ROT_PERM[i]] = COLOR_ROT[s[i]];
  return out.join('');
}
// Unmap move from Axis a back to Axis 0:
// Axis 1 has rotated faces by U->R->F->U, D->L->B->D; so a move on face f' in Axis 1 corresponds to inv(COLOR_ROT)(f') in Axis 0!
const FACE_UNMAP = [
  [0, 1, 2, 3, 4, 5], // Axis 0: U R F D L B
  [2, 0, 1, 5, 3, 4], // Axis 1: U->F, R->U, F->R, D->B, L->D, B->L
  [1, 2, 0, 4, 5, 3], // Axis 2: U->R, R->F, F->U, D->L, L->B, B->D
];
const moveName = (m) => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];
const invMove = (m) => ((m / 3) | 0) * 3 + (2 - (m % 3));
function unmapMoves(moves, axis, isInv) {
  const fmap = FACE_UNMAP[axis];
  const out = new Array(moves.length);
  if (!isInv) {
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      out[i] = fmap[(m / 3) | 0] * 3 + (m % 3);
    }
  } else {
    for (let i = 0; i < moves.length; i++) {
      const m = invMove(moves[moves.length - 1 - i]);
      out[i] = fmap[(m / 3) | 0] * 3 + (m % 3);
    }
  }
  return out;
}

// ---------------------------------------------------------------- coordinates & tables
const Cnk = (n, k) => {
  if (n < k) return 0;
  if (k > n / 2) k = n - k;
  let s = 1;
  for (let i = n, j = 1; i !== n - k; i--, j++) s = (s * i) / j;
  return s;
};
const fact = (n) => { let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; };
const rotL = (a, l, r) => { const t = a[l]; for (let i = l; i < r; i++) a[i] = a[i + 1]; a[r] = t; };
const rotR = (a, l, r) => { const t = a[r]; for (let i = r; i > l; i--) a[i] = a[i - 1]; a[l] = t; };

function permIndex(corners, start, end, fromEnd = false) {
  const maxOur = end - start, maxB = fact(maxOur + 1), maxAll = corners ? 7 : 11, name = corners ? 'cp' : 'ep';
  const our = new Array(maxOur + 1).fill(0);
  return {
    set(cube, index) {
      for (let i = 0; i <= maxOur; i++) our[i] = i + start;
      let b = index % maxB, a = (index / maxB) | 0;
      const perm = cube[name];
      for (let i = 0; i <= maxAll; i++) perm[i] = -1;
      for (let j = 1; j <= maxOur; j++) {
        let k = b % (j + 1); b = (b / (j + 1)) | 0;
        while (k-- > 0) rotR(our, 0, j);
      }
      let x = maxOur;
      if (fromEnd) {
        for (let j = 0; j <= maxAll; j++) { const c = Cnk(maxAll - j, x + 1); if (a >= c) { perm[j] = our[maxOur - x]; a -= c; x--; } }
      } else {
        for (let j = maxAll; j >= 0; j--) { const c = Cnk(j, x + 1); if (a >= c) { perm[j] = our[x]; a -= c; x--; } }
      }
      return cube;
    },
    get(cube) {
      const perm = cube[name];
      let a = 0, b = 0, x = 0;
      if (fromEnd) {
        for (let j = maxAll; j >= 0; j--) if (start <= perm[j] && perm[j] <= end) { a += Cnk(maxAll - j, x + 1); our[maxOur - x] = perm[j]; x++; }
      } else {
        for (let j = 0; j <= maxAll; j++) if (start <= perm[j] && perm[j] <= end) { a += Cnk(j, x + 1); our[x] = perm[j]; x++; }
      }
      for (let j = maxOur; j >= 0; j--) {
        let k = 0;
        while (our[j] !== start + j) { rotL(our, 0, j); k++; }
        b = (j + 1) * b + k;
      }
      return a * maxB + b;
    },
  };
}

const COORD = {
  twist: {
    set(c, t) { let p = 0; for (let i = 6; i >= 0; i--) { const o = t % 3; t = (t / 3) | 0; c.co[i] = o; p += o; } c.co[7] = (3 - (p % 3)) % 3; return c; },
    get(c) { let v = 0; for (let i = 0; i <= 6; i++) v = 3 * v + c.co[i]; return v; },
  },
  flip: {
    set(c, f) { let p = 0; for (let i = 10; i >= 0; i--) { const o = f % 2; f = (f / 2) | 0; c.eo[i] = o; p += o; } c.eo[11] = (2 - (p % 2)) % 2; return c; },
    get(c) { let v = 0; for (let i = 0; i <= 10; i++) v = 2 * v + c.eo[i]; return v; },
  },
  URFtoDLF: permIndex(true, 0, 5),
  URtoUL: permIndex(false, 0, 2),
  UBtoDF: permIndex(false, 3, 5),
  URtoDF: permIndex(false, 0, 5),
  FRtoBR: permIndex(false, 8, 11, true),
};
const cornerParity = (c) => { let s = 0; for (let i = 7; i >= 1; i--) for (let j = i - 1; j >= 0; j--) if (c.cp[j] > c.cp[i]) s++; return s & 1; };

const N_TWIST = 2187, N_FLIP = 2048, N_FRtoBR = 11880, N_SLICE1 = 495, N_SLICE2 = 24, N_URFtoDLF = 20160, N_URtoDF = 20160, N_URtoUL = 1320, N_UBtoDF = 1320;
const PARITY_MOVE = [
  Int8Array.from([1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1]),
  Int8Array.from([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]),
];
const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const IN_MOVES2 = new Uint8Array(18);
for (const m of MOVES2) IN_MOVES2[m] = 1;
const NEXT1 = Array.from({ length: 7 }, (_, last) => {
  const out = [];
  for (let face = 0; face < 6; face++) if (last === 6 || (face !== last && face !== last - 3)) for (let p = 0; p < 3; p++) out.push(face * 3 + p);
  return Int8Array.from(out);
});
const NEXT2 = Array.from({ length: 7 }, (_, last) => Int8Array.from(MOVES2.filter((m) => last === 6 || (((m / 3) | 0) !== last && ((m / 3) | 0) !== last - 3))));

let T_twist, T_flip, T_FRtoBR, T_slice1, T_URFtoDLF, T_URtoDF, T_URtoUL, T_UBtoDF, T_merge;
let P_sliceTwist, P_sliceFlip, P_twistFlip, P_sliceURFtoDLFParity, P_sliceURtoDFParity;

function moveTable(corners, coord, size) {
  const table = new Int32Array(size * 18);
  const cube = new Cube();
  const fn = corners ? 'cornerMultiply' : 'edgeMultiply';
  for (let i = 0; i < size; i++) {
    COORD[coord].set(cube, i);
    for (let j = 0; j < 6; j++) {
      for (let k = 0; k < 3; k++) { cube[fn](BASIC[j]); table[i * 18 + j * 3 + k] = COORD[coord].get(cube); }
      cube[fn](BASIC[j]);
    }
  }
  return table;
}

function pruningTable(size, moves, nextFn) {
  const table = new Uint8Array(size).fill(255);
  const q = new Int32Array(size);
  let head = 0, tail = 0;
  table[0] = 0;
  q[tail++] = 0;
  const ml = moves.length;
  while (head < tail) {
    const i = q[head++];
    const nd = table[i] + 1;
    for (let k = 0; k < ml; k++) {
      const j = nextFn(i, moves[k]);
      if (table[j] === 255) { table[j] = nd; q[tail++] = j; }
    }
  }
  return table;
}

function initTables() {
  T_twist = moveTable(true, 'twist', N_TWIST);
  T_flip = moveTable(false, 'flip', N_FLIP);
  T_FRtoBR = moveTable(false, 'FRtoBR', N_FRtoBR);
  T_slice1 = new Int16Array(N_SLICE1 * 18);
  for (let s = 0; s < N_SLICE1; s++) {
    const base = s * 24 * 18;
    for (let m = 0; m < 18; m++) T_slice1[s * 18 + m] = (T_FRtoBR[base + m] / 24) | 0;
  }
  T_URFtoDLF = moveTable(true, 'URFtoDLF', N_URFtoDLF);
  T_URtoDF = moveTable(false, 'URtoDF', N_URtoDF);
  T_URtoUL = moveTable(false, 'URtoUL', N_URtoUL);
  T_UBtoDF = moveTable(false, 'UBtoDF', N_UBtoDF);
  T_merge = new Int32Array(336 * 336);
  const a = new Cube(), b = new Cube();
  for (let x = 0; x < 336; x++) {
    for (let y = 0; y < 336; y++) {
      COORD.URtoUL.set(a, x); COORD.UBtoDF.set(b, y);
      let ok = true;
      for (let i = 0; i < 8; i++) if (a.ep[i] !== -1) { if (b.ep[i] !== -1) { ok = false; break; } b.ep[i] = a.ep[i]; }
      T_merge[x * 336 + y] = ok ? COORD.URtoDF.get(b) : -1;
    }
  }
  const all = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17];
  P_sliceTwist = pruningTable(N_SLICE1 * N_TWIST, all, (i, m) => T_twist[((i / N_SLICE1) | 0) * 18 + m] * N_SLICE1 + T_slice1[(i % N_SLICE1) * 18 + m]);
  P_sliceFlip = pruningTable(N_SLICE1 * N_FLIP, all, (i, m) => T_flip[((i / N_SLICE1) | 0) * 18 + m] * N_SLICE1 + T_slice1[(i % N_SLICE1) * 18 + m]);
  P_twistFlip = pruningTable(N_TWIST * N_FLIP, all, (i, m) => T_twist[(i >> 11) * 18 + m] * N_FLIP + T_flip[(i & 2047) * 18 + m]);
  P_sliceURFtoDLFParity = pruningTable(N_SLICE2 * N_URFtoDLF * 2, MOVES2, (i, m) => {
    const p = i & 1, t = i >> 1, s = t % N_SLICE2, c = (t / N_SLICE2) | 0;
    return ((T_URFtoDLF[c * 18 + m] * N_SLICE2 + T_FRtoBR[s * 18 + m]) << 1) | PARITY_MOVE[p][m];
  });
  P_sliceURtoDFParity = pruningTable(N_SLICE2 * N_URtoDF * 2, MOVES2, (i, m) => {
    const p = i & 1, t = i >> 1, s = t % N_SLICE2, c = (t / N_SLICE2) | 0;
    return ((T_URtoDF[c * 18 + m] * N_SLICE2 + T_FRtoBR[s * 18 + m]) << 1) | PARITY_MOVE[p][m];
  });
}

// ---------------------------------------------------------------- 6-Axis Fair Round-Robin + G1-Barrier Peel Solver
function solve6Axis(facelets, totalNodeBudget, initBestLen = 23) {
  const f0 = facelets;
  const f1 = rotateFacelets(f0);
  const f2 = rotateFacelets(f1);
  const c0 = Cube.fromFacelets(f0), c1 = Cube.fromFacelets(f1), c2 = Cube.fromFacelets(f2);
  const views = [
    { cube: c0, axis: 0, inv: false },
    { cube: c1, axis: 1, inv: false },
    { cube: c2, axis: 2, inv: false },
    { cube: c0.invert(), axis: 0, inv: true },
    { cube: c1.invert(), axis: 1, inv: true },
    { cube: c2.invert(), axis: 2, inv: true },
  ].map((v) => {
    const fr = COORD.FRtoBR.get(v.cube);
    return {
      axis: v.axis,
      inv: v.inv,
      flip0: COORD.flip.get(v.cube),
      twist0: COORD.twist.get(v.cube),
      frtobr0: fr,
      slice0: (fr / 24) | 0,
      parity0: cornerParity(v.cube),
      urftodlf0: COORD.URFtoDLF.get(v.cube),
      urtoul0: COORD.URtoUL.get(v.cube),
      ubtodf0: COORD.UBtoDF.get(v.cube),
    };
  });

  const path = new Int8Array(40);
  let bestMoves = null;
  let bestLen = initBestLen;
  let spent = 0;
  let axisLimit = 0;
  let stopAxis = false;
  let stopAll = false;
  let curView = views[0];

  function phase2(depth, togo, urtodf, urftodlf, frtobr, parity, last) {
    if (++spent > axisLimit) { stopAxis = true; return false; }
    const dA = P_sliceURtoDFParity[((N_SLICE2 * urtodf + frtobr) << 1) | parity];
    const dB = P_sliceURFtoDLFParity[((N_SLICE2 * urftodlf + frtobr) << 1) | parity];
    const h = dA > dB ? dA : dB;
    if (h > togo) return false;
    if (togo === 0) return h === 0;
    const next = NEXT2[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      if (phase2(depth + 1, togo - 1, T_URtoDF[urtodf * 18 + m], T_URFtoDLF[urftodlf * 18 + m], T_FRtoBR[frtobr * 18 + m], PARITY_MOVE[parity][m], (m / 3) | 0)) return true;
      if (stopAxis) return false;
    }
    return false;
  }

  function startPhase2(d1) {
    let urftodlf = curView.urftodlf0;
    let frtobr = curView.frtobr0;
    let parity = curView.parity0;
    for (let i = 0; i < d1; i++) {
      const m = path[i];
      urftodlf = T_URFtoDLF[urftodlf * 18 + m];
      frtobr = T_FRtoBR[frtobr * 18 + m];
      parity = PARITY_MOVE[parity][m];
    }
    const maxD2 = Math.min(bestLen - 1 - d1, bestMoves === null && initBestLen >= 23 ? 11 : 9);
    if (maxD2 < 0) return;
    const dB = P_sliceURFtoDLFParity[((N_SLICE2 * urftodlf + frtobr) << 1) | parity];
    if (dB > maxD2) return;

    let urtoul = curView.urtoul0;
    let ubtodf = curView.ubtodf0;
    for (let i = 0; i < d1; i++) {
      const m = path[i];
      urtoul = T_URtoUL[urtoul * 18 + m];
      ubtodf = T_UBtoDF[ubtodf * 18 + m];
    }
    const urtodf = T_merge[urtoul * 336 + ubtodf];
    const dA = P_sliceURtoDFParity[((N_SLICE2 * urtodf + frtobr) << 1) | parity];
    const d2min = dA > dB ? dA : dB;
    if (d2min > maxD2) return;

    const last = d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0;
    const p2Cap = Math.min(axisLimit, spent + (bestMoves === null && initBestLen >= 23 ? 150_000 : 12_000));
    const savedLimit = axisLimit;
    axisLimit = p2Cap;
    for (let d2 = d2min; d2 <= maxD2 && d1 + d2 < bestLen; d2++) {
      if (phase2(d1, d2, urtodf, urftodlf, frtobr, parity, last)) {
        bestLen = d1 + d2;
        bestMoves = unmapMoves(path.subarray(0, bestLen), curView.axis, curView.inv);
        if (bestLen <= 13) { stopAxis = true; stopAll = true; }
        axisLimit = savedLimit;
        return;
      }
      if (stopAxis) break;
    }
    axisLimit = savedLimit;
    stopAxis = spent >= axisLimit;
  }

  function phase1(depth, togo, flip, twist, slice, last) {
    if (++spent > axisLimit) { stopAxis = true; return; }
    const dA = P_sliceFlip[N_SLICE1 * flip + slice];
    if (dA > togo) return;
    const dB = P_sliceTwist[N_SLICE1 * twist + slice];
    if (dB > togo) return;
    const dC = P_twistFlip[(twist << 11) | flip];
    if (dC > togo) return;
    if (togo === 0) {
      if ((dA | dB | dC) === 0 && (depth === 0 || !IN_MOVES2[path[depth - 1]])) startPhase2(depth);
      return;
    }
    const next = NEXT1[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      phase1(depth + 1, togo - 1, T_flip[flip * 18 + m], T_twist[twist * 18 + m], T_slice1[slice * 18 + m], (m / 3) | 0);
      if (stopAxis || depth + togo >= bestLen) return;
    }
  }

  const depthCaps = [1, 1, 1, 1, 1, 1, 1, 1, 0.2, 0.55, 1.0, 1.0];
  for (let d1 = 0; d1 < bestLen && !stopAll && spent < totalNodeBudget; d1++) {
    const capFrac = d1 < depthCaps.length ? depthCaps[d1] : 1.0;
    const depthTarget = Math.min(totalNodeBudget, (totalNodeBudget * capFrac) | 0);
    if (spent >= depthTarget && d1 < 10) continue;
    for (let vi = 0; vi < 6 && !stopAll && d1 < bestLen && spent < depthTarget; vi++) {
      const remDepth = depthTarget - spent;
      const perAxis = d1 >= 8 ? Math.max(150_000, (remDepth / (6 - vi)) | 0) : remDepth;
      axisLimit = spent + perAxis;
      stopAxis = false;
      curView = views[vi];
      phase1(0, d1, curView.flip0, curView.twist0, curView.slice0, 6);
    }
  }
  return bestMoves;
}

const QUARTER_MOVES = [0, 2, 3, 5, 6, 8, 9, 11, 12, 14, 15, 17];
function leftTurn(m, c) {
  return new Cube().turn(m).cornerMultiply(c).edgeMultiply(c);
}

function solveCube(facelets) {
  // Stage 1: Deep 6-axis Kociemba search (catches deep d1=10/11 optimal 16-17 move solutions)
  let best = solve6Axis(facelets, 30_000_000, 23) ?? [];
  if (best.length <= 14) return best;

  // Stage 2: 24 Quarter-Turn Left/Right G1-Barrier Peeling (breaks G1 ending barrier!)
  const c0 = Cube.fromFacelets(facelets);
  for (let i = 0; i < QUARTER_MOVES.length && best.length > 14; i++) {
    const m = QUARTER_MOVES[i];
    const peelBudget = best.length <= 16 ? 500_000 : 1_300_000;

    // Peel END move m: (m * C) * S = I  =>  C * (S + [m]) = I
    const solEnd = solve6Axis(leftTurn(m, c0).toFacelets(), peelBudget, best.length - 1);
    if (solEnd !== null && solEnd.length + 1 < best.length) {
      best = [...solEnd, m];
      if (best.length <= 14) break;
    }

    // Peel START move m: (C * m) * S = I  =>  C * ([m] + S) = I
    const solStart = solve6Axis(new Cube(c0).turn(m).toFacelets(), peelBudget, best.length - 1);
    if (solStart !== null && solStart.length + 1 < best.length) {
      best = [m, ...solStart];
    }
  }
  return best;
}

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
initTables();
for (const id of readdirSync(I).sort()) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  const moves = solveCube(facelets);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
}
