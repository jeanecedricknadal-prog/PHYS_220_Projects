const test = require('node:test');
const assert = require('node:assert/strict');
const B = require('../beam.js');
const P = require('../plasticity.js');
const p = { ...B.defaults };
const steel = B.materials[0];
const close = (actual, expected, relative = 1e-9, absolute = 1e-12) => {
  assert.ok(Math.abs(actual - expected) <= absolute + relative * Math.abs(expected), `${actual} differs from ${expected}`);
};

test('plastic capacities match the independent rectangular-section benchmark', () => {
  const cap = P.capacities(p, steel);
  close(cap.My, 20833.3333333333);
  close(cap.Mp, 31250);
  close(cap.Mp / cap.My, 1.5);
  close(cap.yieldLoad, 41666.6666666667);
  close(cap.collapseLoad, 62500);
});

test('layer quadrature recovers exact elastic stiffness and fully plastic moment', () => {
  for (const layers of [10, 40, 160]) {
    const points = P.fibers(p, layers);
    const I = points.reduce((sum, f) => sum + f.area * f.y ** 2, 0);
    close(I, B.section(p).I);
    close(P.momentAtCurvature(0.001, steel, points), steel.E * B.section(p).I * 0.001);
    close(P.momentAtCurvature(100, steel, points), 31250);
  }
});

test('numerically inverted moment-curvature agrees with the closed-form plastic solution', () => {
  const points = P.fibers(p, 160);
  const cap = P.capacities(p, steel);
  for (const fraction of [0.75, 0.9, 0.95]) {
    const moment = fraction * cap.Mp;
    const kappa = P.curvatureForMoment(moment, p, steel, points);
    const independent = 0.025 / Math.sqrt(3 * (1 - fraction));
    close(kappa, independent, 0.001);
    close(P.momentAtCurvature(kappa, steel, points), moment, 1e-10);
  }
});

test('below-yield loading is reversible and agrees with the elastic integrator', () => {
  const model = P.createModel(p, steel);
  const loaded = model.response(10000);
  const exactDiscrete = B.integrateDeflection(p, steel, model.xs).w;
  assert.equal(loaded.status, 'elastic');
  loaded.w.forEach((w, i) => close(w, exactDiscrete[i]));
  loaded.residualW.forEach(w => close(w, 0));
  const unloaded = model.response(0, 10000);
  unloaded.w.forEach(w => close(w, 0));
});

test('plastic loading produces section yielding, extra deflection, and a residual bend', () => {
  const model = P.createModel(p, steel);
  const loaded = model.response(56250);
  assert.equal(loaded.status, 'plastic');
  assert.ok(loaded.atLoad > loaded.elasticAtLoad);
  assert.ok(loaded.permanentAtLoad > 0.0007 && loaded.permanentAtLoad < 0.0008);
  assert.ok(loaded.yieldedFraction > 0.4 && loaded.yieldedFraction < 0.5);
  assert.ok(loaded.momentError < 1e-10);
  assert.ok(loaded.section.every(f => Math.abs(f.stress) <= steel.yield * (1 + 1e-10)));
  close(loaded.w[0], 0); close(loaded.w.at(-1), 0);
});

test('unloading recovers elastic deflection and leaves self-equilibrated residual stress', () => {
  const model = P.createModel(p, steel);
  const loaded = model.response(56250);
  const unloaded = model.response(0, 56250);
  assert.equal(unloaded.status, 'unloaded');
  close(unloaded.atLoad, loaded.permanentAtLoad);
  close(loaded.atLoad - unloaded.atLoad, loaded.elasticAtLoad);
  assert.ok(unloaded.section.some(f => Math.abs(f.stress) > 1e6));
  close(unloaded.section.reduce((sum, f) => sum + f.stress * f.area, 0), 0, 0, 1e-7);
  close(unloaded.section.reduce((sum, f) => sum + f.stress * f.y * f.area, 0), 0, 0, 1e-7);
});

test('load history survives unloading and reloading; a higher peak adds permanent deformation', () => {
  const model = P.createModel(p, steel);
  const trial = P.createExperiment(model);
  const first = trial.applyLoad(56250);
  trial.applyLoad(0);
  const reloaded = trial.applyLoad(30000);
  assert.equal(reloaded.peakLoad, 56250);
  assert.equal(reloaded.status, 'unloading');
  close(reloaded.permanentAtLoad, first.permanentAtLoad);
  close(reloaded.atLoad, first.permanentAtLoad + model.elasticCompliance * 30000);
  const higher = trial.applyLoad(59000);
  assert.ok(higher.permanentAtLoad > first.permanentAtLoad);
});

test('collapse has no fabricated static state and remains terminal until a new test', () => {
  const model = P.createModel(p, steel);
  const trial = P.createExperiment(model);
  const collapsed = trial.applyLoad(model.capacities.collapseLoad);
  assert.equal(collapsed.status, 'collapsed');
  assert.equal(collapsed.w, null);
  assert.equal(collapsed.atLoad, null);
  assert.equal(trial.applyLoad(0).status, 'collapsed');
  const fresh = P.createExperiment(model);
  assert.equal(fresh.current.status, 'elastic');
  close(fresh.current.atLoad, 0);
  const previousCount = fresh.records.length;
  assert.throws(() => fresh.applyLoad(Infinity));
  assert.equal(fresh.records.length, previousCount);
  assert.throws(() => model.envelope(model.capacities.collapseLoad));
});

test('unsupported materials and shear-dominated or deep configurations are screened', () => {
  assert.equal(P.createModel(p, B.materials[1]).supported, false);
  assert.equal(P.createModel(p, B.materials[2]).supported, false);
  assert.equal(P.createModel({ ...p, a: 0.1 }, steel).supported, false);
  assert.equal(P.createModel({ ...p, L: 0.5, a: 0.25, h: 0.2 }, steel).supported, false);
  assert.throws(() => P.fibers(p, 19));
});

test('off-center plastic integration enforces both support conditions', () => {
  const beam = { ...p, a: 0.6 };
  const model = P.createModel(beam, steel);
  assert.equal(model.supported, true);
  const result = model.response(model.capacities.collapseLoad * 0.9);
  assert.ok(result.permanentAtLoad > 0);
  close(result.w[0], 0); close(result.w.at(-1), 0);
  close(result.residualW[0], 0); close(result.residualW.at(-1), 0);
});

test('section refinement reduces the benchmark error without imposing an artificial convergence order', () => {
  const rows = P.sectionConvergence(p, steel);
  assert.ok(rows.at(-1).errorPercent < rows[0].errorPercent);
  assert.ok(rows.at(-1).errorPercent < 0.01);
});

test('CSV exports retain residual response and leave post-collapse quantities blank', () => {
  const model = P.createModel(p, steel);
  const trial = P.createExperiment(model);
  trial.applyLoad(56250); trial.applyLoad(0);
  const history = P.historyCSV(trial.records, model);
  assert.ok(history.includes('permanent_deflection_at_load_m'));
  assert.ok(history.includes('unloaded'));
  assert.ok(history.includes('span_intervals,section_layers'));
  assert.ok(history.includes('ASTM A36 steel,200000000000,250000000,2,0.05,0.1,1,80,40'));
  const spatial = P.spatialCSV(B.analyze({ ...p, P: 0 }, steel), trial.current);
  assert.ok(spatial.includes('residual_curvature_1_per_m'));
  for (const csv of [history, spatial, P.spatialCSV(B.analyze(p, steel), model.response(62500))]) {
    assert.ok(!/NaN|Infinity/.test(csv));
    const rows = csv.split('\r\n').map(line => line.split(','));
    assert.ok(rows.every(row => row.length === rows[0].length));
  }
});
