/* Elastic–perfectly plastic STEEL bending under a fixed, nonnegative point
 * load pattern. SI units. Loading history is the largest previous load;
 * unloading/reloading is elastic until that maximum is exceeded.
 */
(function (root) {
  'use strict';
  const B = typeof module !== 'undefined' && module.exports ? require('./beam.js') : root.BeamLab;
  const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value));

  function capacities(p, material) {
    const { I, c } = B.section(p);
    const My = material.yield * I / c;
    const Mp = material.yield * p.b * p.h ** 2 / 4;
    const unitMoment = p.a * (p.L - p.a) / p.L;
    return { My, Mp, yieldLoad: My / unitMoment, collapseLoad: Mp / unitMoment,
      yieldCurvature: material.yield / (material.E * c) };
  }

  function fibers(p, layers = 40) {
    if (!Number.isInteger(layers) || layers < 10 || layers > 160 || layers % 2) {
      throw new Error('Use an even number of section layers between 10 and 160.');
    }
    const thickness = p.h / layers;
    const offset = thickness / (2 * Math.sqrt(3));
    return Array.from({ length: layers }, (_, layer) => {
      const center = -p.h / 2 + (layer + 0.5) * thickness;
      // Two-point Gauss quadrature integrates elastic stress*y exactly in
      // each layer. Clipped, partly yielded layers introduce quadrature error.
      return [-offset, offset].map(dy => ({ layer, y: center + dy, area: p.b * thickness / 2 }));
    }).flat();
  }

  function momentAtCurvature(kappa, material, points) {
    return points.reduce((sum, f) => sum + clamp(material.E * kappa * f.y, material.yield) * f.y * f.area, 0);
  }

  function curvatureForMoment(moment, p, material, points) {
    const cap = capacities(p, material);
    if (!Number.isFinite(moment) || moment < 0 || moment >= cap.Mp) {
      throw new Error('A finite loading curvature requires 0 ≤ M < the plastic moment.');
    }
    if (moment <= cap.My) return moment / (material.E * B.section(p).I);
    const target = moment / cap.Mp;
    const c = p.h / 2;
    const terms = points.map(f => ({ eta: Math.abs(f.y / c), weight: material.yield * Math.abs(f.y) * f.area / cap.Mp }));
    const normalizedMoment = q => terms.reduce((sum, t) => sum + t.weight * Math.min(q * t.eta, 1), 0);
    let low = 1, high = 2;
    while (normalizedMoment(high) < target) high *= 2;
    for (let iteration = 0; iteration < 44; iteration++) {
      const middle = (low + high) / 2;
      if (normalizedMoment(middle) < target) low = middle;
      else high = middle;
    }
    return (low + high) / 2 * cap.yieldCurvature;
  }

  function referenceCurvature(moment, p, material) {
    const cap = capacities(p, material);
    if (moment >= cap.Mp) return Infinity;
    return moment <= cap.My ? moment / (material.E * B.section(p).I)
      : cap.yieldCurvature / Math.sqrt(3 * (1 - moment / cap.Mp));
  }

  function integrateCurvature(xs, kappa) {
    const theta = [0], trial = [0];
    for (let i = 1; i < xs.length; i++) {
      const dx = xs[i] - xs[i - 1];
      theta.push(theta[i - 1] - dx * (kappa[i - 1] + kappa[i]) / 2);
      trial.push(trial[i - 1] + dx * (theta[i - 1] + theta[i]) / 2);
    }
    const initialSlope = -trial.at(-1) / xs.at(-1);
    return trial.map((w, i) => w + initialSlope * xs[i]);
  }

  function createModel(p, material, layers = 40) {
    B.validate(p, material);
    if (material.id !== 'steel') return { supported: false,
      reason: 'Select ASTM A36 steel to explore plastic bending. Aluminum and gray iron retain their elastic reference and strength checks.' };
    const cap = capacities(p, material);
    const atCapacity = { ...p, P: cap.collapseLoad };
    const r = B.reactions(atCapacity);
    const shearRatio = Math.sqrt(3) * 1.5 * Math.max(r.left, r.right) / (p.b * p.h * material.yield);
    if (p.L / p.h < 10 || shearRatio > 0.2) return { supported: false, capacities: cap,
      reason: 'This bending-only extension requires L/h ≥ 10 and equivalent shear stress at the bending limit ≤ 20% of yield. Increase the span, reduce the depth, or move the load toward midspan. This is a teaching-model screening rule, not a design-code check.' };
    const points = fibers(p, layers);
    const xs = B.grid(p);
    const loadIndex = xs.indexOf(p.a);
    const EI = material.E * B.section(p).I;
    const unitMoments = xs.map(x => B.internalAt({ ...p, P: 1 }, x).M);
    const elasticW = integrateCurvature(xs, unitMoments.map(M => M / EI));
    const cache = new Map();

    function envelope(load) {
      if (!Number.isFinite(load) || load < 0 || load >= cap.collapseLoad) {
        throw new Error('No finite static loading state exists at or above the ideal plastic-hinge limit.');
      }
      if (cache.has(load)) return cache.get(load);
      const kappa = unitMoments.map(M => curvatureForMoment(load * M, p, material, points));
      const w = integrateCurvature(xs, kappa);
      const state = { kappa, w, atLoad: w[loadIndex] };
      cache.set(load, state);
      if (cache.size > 180) cache.delete(cache.keys().next().value);
      return state;
    }

    function response(load, previousPeak = load) {
      if (![load, previousPeak].every(v => Number.isFinite(v) && v >= 0)) throw new Error('Load history must be finite and nonnegative.');
      const peakLoad = Math.max(load, previousPeak);
      if (peakLoad >= cap.collapseLoad * (1 - 1e-10)) {
        return { status: 'collapsed', load, peakLoad, w: null, residualW: null,
          atLoad: null, permanentAtLoad: null, section: null, xs };
      }
      const peak = envelope(peakLoad);
      const released = peakLoad - load;
      const residualKappa = peak.kappa.map((k, i) => Math.max(0, k - peakLoad * unitMoments[i] / EI));
      const currentKappa = residualKappa.map((k, i) => k + load * unitMoments[i] / EI);
      const w = integrateCurvature(xs, currentKappa);
      const residualW = integrateCurvature(xs, residualKappa);
      const peakK = peak.kappa[loadIndex];
      const releasedMoment = released * unitMoments[loadIndex];
      const sectionState = points.map(f => {
        const peakStress = -clamp(material.E * peakK * f.y, material.yield);
        const plasticStrain = -peakK * f.y - peakStress / material.E;
        return { ...f, stress: peakStress + releasedMoment * f.y / B.section(p).I,
          plasticStrain, yielded: Math.abs(plasticStrain) > 1e-12 };
      });
      const yieldedFraction = sectionState.reduce((sum, f) => sum + (f.yielded ? f.area : 0), 0) / (p.b * p.h);
      const recoveredMoment = -sectionState.reduce((sum, f) => sum + f.stress * f.y * f.area, 0);
      const state = yieldedFraction === 0 ? 'elastic'
        : load === 0 ? 'unloaded' : released > peakLoad * 1e-10 ? 'unloading' : 'plastic';
      return { status: state, load, peakLoad, xs, w, residualW, kappa: currentKappa, residualKappa,
        atLoad: w[loadIndex], permanentAtLoad: residualW[loadIndex], section: sectionState,
        yieldedFraction, momentError: Math.abs(recoveredMoment - load * unitMoments[loadIndex]) / cap.Mp,
        peakCurvature: peakK, elasticAtLoad: load * elasticW[loadIndex] };
    }

    const backboneLoads = [...Array.from({ length: 29 }, (_, i) => cap.collapseLoad * 0.98 * i / 28), cap.yieldLoad].sort((a, b) => a - b);
    const backbone = backboneLoads.map(load => ({ load, deflection: envelope(load).atLoad }));
    return { supported: true, capacities: cap, xs, points, layers, shearRatio,
      metadata: { material: material.name, E: material.E, yield: material.yield,
        L: p.L, b: p.b, h: p.h, a: p.a, intervals: p.intervals, layers },
      envelope, response, backbone, elasticCompliance: elasticW[loadIndex] };
  }

  function sectionConvergence(p, material) {
    const cap = capacities(p, material);
    const moment = 0.9 * cap.Mp;
    const exact = referenceCurvature(moment, p, material);
    return [10, 20, 40, 80, 160].map(layers => {
      const kappa = curvatureForMoment(moment, p, material, fibers(p, layers));
      return { layers, kappa, errorPercent: 100 * Math.abs(kappa - exact) / exact };
    });
  }

  function historyCSV(records, model) {
    const meta = model?.metadata;
    const header = (meta ? 'material,E_Pa,yield_Pa,L_m,width_m,depth_m,load_position_m,span_intervals,section_layers,' : '')
      + 'applied_load_N,maximum_previous_load_N,deflection_at_load_m,permanent_deflection_at_load_m,state';
    const prefix = meta ? [meta.material, meta.E, meta.yield, meta.L, meta.b, meta.h, meta.a, meta.intervals, meta.layers] : [];
    return [header, ...records.map(r => [...prefix, r.load, r.peakLoad, r.atLoad ?? '',
      r.permanentAtLoad ?? '', r.status].join(','))].join('\r\n');
  }

  function createExperiment(model) {
    if (!model.supported) throw new Error('This configuration does not support the plastic bending experiment.');
    let peakLoad = 0, lastLoad = 0, current = model.response(0, 0);
    const compact = r => ({ load: r.load, peakLoad: r.peakLoad, atLoad: r.atLoad,
      permanentAtLoad: r.permanentAtLoad, status: r.status });
    const records = [compact(current)];
    return {
      get records() { return records; },
      get current() { return current; },
      applyLoad(load) {
        if (!Number.isFinite(load) || load < 0) throw new Error('Applied load must be finite and nonnegative.');
        if (load === lastLoad) return current;
        const steps = load > lastLoad && peakLoad < model.capacities.collapseLoad ? 8 : 1;
        for (let step = 1; step <= steps; step++) {
          const next = lastLoad + (load - lastLoad) * step / steps;
          peakLoad = Math.max(peakLoad, next);
          current = model.response(next, peakLoad);
          records.push(compact(current));
        }
        lastLoad = load;
        // Retain the most recent path points; the peak-load state is never discarded.
        if (records.length > 1000) records.splice(0, records.length - 1000);
        return current;
      }
    };
  }

  function spatialCSV(elastic, result) {
    const lines = B.toCSV(elastic).split('\r\n');
    lines[0] += ',plastic_model_state,maximum_previous_load_N,plastic_deflection_m,residual_deflection_m,curvature_1_per_m,residual_curvature_1_per_m';
    const indexes = result && result.w ? new Map(result.xs.map((x, i) => [x, i])) : null;
    elastic.rows.forEach((r, index) => {
      const i = indexes?.get(r.x);
      lines[index + 1] += ',' + [result?.status || 'unavailable', result?.peakLoad ?? '',
        i === undefined ? '' : result.w[i], i === undefined ? '' : result.residualW[i],
        i === undefined ? '' : result.kappa[i], i === undefined ? '' : result.residualKappa[i]].join(',');
    });
    return lines.join('\r\n');
  }

  const api = { capacities, fibers, momentAtCurvature, curvatureForMoment, referenceCurvature,
    integrateCurvature, createModel, createExperiment, sectionConvergence, historyCSV, spatialCSV };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PlasticBeam = api;
})(typeof window === 'undefined' ? globalThis : window);
