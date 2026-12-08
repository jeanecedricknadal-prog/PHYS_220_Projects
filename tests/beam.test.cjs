const test = require('node:test');
const assert = require('node:assert/strict');
const B = require('../beam.js');
const steel = B.materials.find(m => m.id === 'steel');
const p = { ...B.defaults };
const close = (actual, expected, relative = 1e-9, absolute = 1e-12) => {
  assert.ok(Math.abs(actual - expected) <= absolute + Math.abs(expected) * relative,
    `Expected ${actual} to agree with ${expected}`);
};

test('central point load matches hand-calculated equilibrium, stresses, deflection, and yield load', () => {
  const result = B.analyze(p, steel);
  close(result.reactions.left, 5000);
  close(result.reactions.right, 5000);
  close(result.peakMoment, 5000);
  close(result.peakBending, 60e6);
  close(result.peakShear, 1.5e6);
  close(result.peak.w, 0.002);
  close(result.limit.P, 41666.6666666667);
  close(result.rows[0].w, 0);
  close(result.rows.at(-1).w, 0);
});

test('off-center load balances force and moment, with the correct shear discontinuity', () => {
  const off = { ...p, a: 0.6 };
  const result = B.analyze(off, steel);
  close(result.reactions.left, 7000);
  close(result.reactions.right, 3000);
  close(result.reactions.right * off.L, off.P * off.a);
  const sides = result.rows.filter(row => row.x === off.a);
  assert.equal(sides.length, 2);
  close(sides[0].V - sides[1].V, off.P);
  close(sides[0].M, sides[1].M);
  close(sides[0].w, sides[1].w);
  assert.ok(result.peak.x > off.a);
});

test('double trapezoidal integration converges at approximately second order', () => {
  const errors = B.convergence(p, steel);
  for (let i = 1; i < errors.length; i++) {
    close(errors[i - 1].error / errors[i].error, 4, 1e-6);
  }
});

test('finite elements match the independent closed-form solution and reactions across load locations', () => {
  for (const fraction of [0.05, 0.125, 0.12500001, 0.231, 0.5, 0.72, 0.95]) {
    const beam = { ...p, a: p.L * fraction };
    const result = B.analyze(beam, steel);
    assert.ok(result.feError < result.peak.w * 1e-8);
    close(result.fe.reactions.left, result.reactions.left, 1e-8, 1e-6);
    close(result.fe.reactions.right, result.reactions.right, 1e-8, 1e-6);
    assert.equal(result.fe.elements, 8);
    close(result.fe.u[0], 0);
    close(result.fe.u.at(-2), 0);
  }
});

test('material change preserves internal forces and scales elastic deflection inversely with E', () => {
  const first = B.analyze(p, steel);
  for (const material of B.materials) {
    const other = B.analyze(p, material);
    close(other.peakMoment, first.peakMoment);
    close(other.peakBending, first.peakBending);
    close(other.peak.w * material.E, first.peak.w * steel.E);
    const atLimit = B.analyze({ ...p, P: other.limit.P }, material);
    close(atLimit.utilization, 1);
    close(Math.max(...atLimit.rows.map(r => r.ratio)), 1, 1e-8);
  }
});

test('von Mises uses co-located stress states rather than combining independent maxima', () => {
  const stress = B.stressState(p, steel, p.a, 'left');
  close(stress.ratio, 60e6 / steel.yield);
  assert.ok(stress.ratio < Math.hypot(stress.bending, Math.sqrt(3) * stress.shear) / steel.yield);
  const short = { ...p, L: 0.5, a: 0.025, b: 0.05, h: 0.2 };
  assert.equal(B.strengthLimit(short, steel).mode, 'shear yield');
});

test('zero applied load produces zero stress and deformation, with a finite predicted capacity', () => {
  for (const material of B.materials) {
    const result = B.analyze({ ...p, P: 0 }, material);
    assert.equal(result.utilization, 0);
    assert.ok(Number.isFinite(result.limit.P) && result.limit.P > 0);
    for (const row of result.rows) {
      close(row.M, 0); close(row.w, 0); close(row.fe, 0); close(row.ratio, 0);
    }
  }
});

test('invalid or unsupported inputs fail with clear errors', () => {
  for (const patch of [{ L: 0 }, { b: 0 }, { P: -1 }, { P: NaN }, { a: p.L }, { intervals: 2.5 }]) {
    assert.throws(() => B.analyze({ ...p, ...patch }, steel));
  }
});

test('CSV preserves the point-load jump, numerical results, and SI column labels', () => {
  const result = B.analyze(p, steel);
  const lines = B.toCSV(result).split('\r\n');
  assert.equal(lines.length, result.rows.length + 1);
  assert.ok(lines[0].includes('deflection_FE_m'));
  assert.ok(lines[0].includes('cut_side'));
  const count = lines[0].split(',').length;
  assert.ok(lines.every(line => line.split(',').length === count));
});
