/* Pure numerical functions. SI units throughout: m, N, Pa, rad.
 * The same file runs directly in a browser and in Node's test runner.
 */
(function (root) {
  'use strict';

  const materials = Object.freeze([
    Object.freeze({
      id: 'steel', name: 'ASTM A36 steel', E: 200e9, yield: 250e6,
      kind: 'ductile', criterion: 'First yield (von Mises)',
      source: 'https://www.matweb.com/search/datasheet_print.aspx?matguid=d1844977c5c8440cb9a3a967f8909c3a',
      note: 'Reference bar properties: E = 200 GPa, yield = 250 MPa. Product size and condition affect actual properties.'
    }),
    Object.freeze({
      id: 'aluminum', name: '6061-T6 aluminum', E: 68.9e9, yield: 276e6,
      kind: 'ductile', criterion: 'First yield (von Mises)',
      source: 'https://www.aerospacemetals.com/wp-content/uploads/2023/06/Aluminum-6061-T6-6061-T651.pdf',
      note: 'Typical reference properties: E = 68.9 GPa, yield = 276 MPa; these are not guaranteed design allowables.'
    }),
    Object.freeze({
      id: 'iron', name: 'Class 30 gray cast iron', E: 101e9,
      tensile: 214e6, compressive: 752e6,
      kind: 'brittle', criterion: 'Principal-stress strength estimate',
      source: 'https://www.halseymfg.com/assets/properties_of_grey_cast_iron1.pdf',
      note: 'Rounded typical Class 30 values: tensile 31 ksi, compression 109 ksi. E = 101 GPa is a representative constant within the listed 13–16.4 Mpsi range. Gray iron is approximated as linear elastic.'
    })
  ]);

  const defaults = Object.freeze({ L: 2, b: 0.05, h: 0.1, P: 10000, a: 1, intervals: 80 });

  function validate(p, material) {
    for (const key of ['L', 'b', 'h', 'P', 'a', 'intervals']) {
      if (!Number.isFinite(p[key])) throw new Error('All beam inputs must be finite numbers.');
    }
    if (p.L < 0.5 || p.L > 10) throw new Error('Span must be between 0.5 and 10 m.');
    if (p.b < 0.01 || p.b > 0.2 || p.h < 0.02 || p.h > 0.2) {
      throw new Error('Width must be 10–200 mm and depth must be 20–200 mm.');
    }
    if (p.P < 0 || p.P > 1e9) throw new Error('The downward load must be between 0 and 1,000,000 kN.');
    if (p.a < 0.05 * p.L || p.a > 0.95 * p.L) throw new Error('Load position must be between 5% and 95% of the span.');
    if (!Number.isInteger(p.intervals) || p.intervals < 4 || p.intervals > 640) {
      throw new Error('Use a whole number of sampling intervals between 4 and 640.');
    }
    if (!material || !Number.isFinite(material.E) || material.E <= 0) throw new Error('Choose a valid material.');
    const strengths = material.kind === 'ductile' ? [material.yield] : [material.tensile, material.compressive];
    if (!strengths.every(s => Number.isFinite(s) && s > 0)) throw new Error('Material strengths must be positive.');
  }

  function section(p) {
    return { A: p.b * p.h, I: p.b * p.h ** 3 / 12, c: p.h / 2 };
  }

  function reactions(p) {
    return { left: p.P * (p.L - p.a) / p.L, right: p.P * p.a / p.L };
  }

  // Positive V is upward on the left cut; positive M is sagging.
  // At the point load, V is returned on its right-hand side.
  function internalAt(p, x, side = 'right') {
    const r = reactions(p);
    const leftOfLoad = x < p.a || (x === p.a && side === 'left');
    return {
      V: leftOfLoad ? r.left : -r.right,
      M: x <= p.a ? r.left * x : r.right * (p.L - x)
    };
  }

  // Positive w means downward, so w'' = -M/(EI).
  function exactDeflection(p, material, x) {
    const I = section(p).I;
    const other = p.L - p.a;
    if (x <= p.a) {
      return p.P * other * x * (p.L ** 2 - other ** 2 - x ** 2) / (6 * p.L * material.E * I);
    }
    const remaining = p.L - x;
    return p.P * p.a * remaining * (p.L ** 2 - p.a ** 2 - remaining ** 2) / (6 * p.L * material.E * I);
  }

  function exactPeak(p, material) {
    const other = p.L - p.a;
    const x = p.a <= p.L / 2
      ? p.L - Math.sqrt((p.L ** 2 - p.a ** 2) / 3)
      : Math.sqrt((p.L ** 2 - other ** 2) / 3);
    return { x, w: exactDeflection(p, material, x) };
  }

  function grid(p, intervals = p.intervals) {
    const xs = Array.from({ length: intervals + 1 }, (_, i) => p.L * i / intervals);
    // Make the load a grid point so integration never spans an unsampled M kink.
    const tolerance = p.L * 1e-10;
    const closeIndex = xs.findIndex(x => Math.abs(x - p.a) < tolerance);
    if (closeIndex >= 0) xs[closeIndex] = p.a;
    else xs.push(p.a);
    return xs.sort((a, b) => a - b);
  }

  function integrateDeflection(p, material, xs) {
    const EI = material.E * section(p).I;
    const curvature = xs.map(x => -internalAt(p, x).M / EI);
    const theta = [0];
    const preliminary = [0];
    for (let i = 1; i < xs.length; i++) {
      const dx = xs[i] - xs[i - 1];
      theta.push(theta[i - 1] + dx * (curvature[i - 1] + curvature[i]) / 2);
      preliminary.push(preliminary[i - 1] + dx * (theta[i - 1] + theta[i]) / 2);
    }
    // Enforce w(0)=w(L)=0. Simply supported rotations remain free.
    const initialSlope = -preliminary.at(-1) / p.L;
    return {
      w: preliminary.map((v, i) => v + initialSlope * xs[i]),
      theta: theta.map(t => t + initialSlope)
    };
  }

  // Compare stresses at the SAME (x,y); bending and shear maxima occur at
  // different depths and must never be combined as if co-located.
  function stressState(p, material, x, side = 'right') {
    const { V, M } = internalAt(p, x, side);
    const { A, I, c } = section(p);
    const bending = Math.abs(M) * c / I;
    const shear = 1.5 * Math.abs(V) / A;
    if (material.kind === 'ductile') {
      // For a rectangle, von Mises squared is convex in (y/c)^2.
      // Its maximum is at the outer surface or neutral axis.
      const shearEquivalent = Math.sqrt(3) * shear;
      return {
        bending, shear, ratio: Math.max(bending, shearEquivalent) / material.yield,
        y: bending >= shearEquivalent ? c : 0,
        mode: bending >= shearEquivalent ? 'bending yield' : 'shear yield'
      };
    }
    let result = { bending, shear, ratio: 0, y: 0, mode: 'tensile strength estimate' };
    // Maximum-principal-stress criterion for a brittle material. The depth
    // search is an approximation (201 points), not crack propagation modeling.
    for (let j = 0; j <= 200; j++) {
      const eta = -1 + j / 100;
      const sigma = -M * eta * c / I;
      const tau = 1.5 * V / A * (1 - eta ** 2);
      const radius = Math.hypot(sigma / 2, tau);
      const tensionRatio = (sigma / 2 + radius) / material.tensile;
      const compressionRatio = -(sigma / 2 - radius) / material.compressive;
      const ratio = Math.max(tensionRatio, compressionRatio);
      if (ratio > result.ratio) {
        result = { bending, shear, ratio, y: eta * c,
          mode: tensionRatio >= compressionRatio ? 'tensile strength estimate' : 'compressive strength estimate' };
      }
    }
    return result;
  }

  function strengthLimit(p, material) {
    const unit = { ...p, P: 1 };
    // In each segment V is constant and |M| increases toward the load.
    // Evaluate both one-sided stress states at the load discontinuity.
    const left = stressState(unit, material, p.a, 'left');
    const right = stressState(unit, material, p.a, 'right');
    const controlling = left.ratio >= right.ratio ? { ...left, side: 'left' } : { ...right, side: 'right' };
    return { ...controlling, P: 1 / controlling.ratio, x: p.a,
      location: controlling.mode === 'shear yield'
        ? `${controlling.side === 'left' ? 'Left' : 'Right'} segment, at the neutral axis`
        : `At the load, ${controlling.y === 0 ? 'at the neutral axis' : `y = ${(controlling.y * 1000).toFixed(1)} mm`}` };
  }

  function solveLinearSystem(matrix, vector) {
    const a = matrix.map((row, i) => [...row, vector[i]]);
    const n = vector.length;
    for (let col = 0; col < n; col++) {
      let pivot = col;
      for (let row = col + 1; row < n; row++) if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row;
      if (Math.abs(a[pivot][col]) < Number.MIN_VALUE) throw new Error('The stiffness matrix is singular.');
      [a[col], a[pivot]] = [a[pivot], a[col]];
      for (let row = col + 1; row < n; row++) {
        const factor = a[row][col] / a[col][col];
        a[row][col] = 0;
        for (let j = col + 1; j <= n; j++) a[row][j] -= factor * a[col][j];
      }
    }
    const solution = Array(n).fill(0);
    for (let row = n - 1; row >= 0; row--) {
      let rhs = a[row][n];
      for (let j = row + 1; j < n; j++) rhs -= a[row][j] * solution[j];
      solution[row] = rhs / a[row][row];
    }
    return solution;
  }

  function finiteElements(p, material, xs, baseElements = 8) {
    // Split the mesh at the load, then distribute elements on each side.
    // Inserting a load into a fixed uniform mesh could create a tiny,
    // ill-conditioned element when the load almost coincides with a node.
    if (!Number.isInteger(baseElements) || baseElements < 2 || baseElements > 64) throw new Error('Use 2–64 finite elements.');
    const leftCount = Math.max(1, Math.min(baseElements - 1, Math.round(baseElements * p.a / p.L)));
    const rightCount = baseElements - leftCount;
    const nodes = [
      ...Array.from({ length: leftCount + 1 }, (_, i) => p.a * i / leftCount),
      ...Array.from({ length: rightCount }, (_, i) => p.a + (p.L - p.a) * (i + 1) / rightCount)
    ];
    const size = nodes.length * 2;
    const K = Array.from({ length: size }, () => Array(size).fill(0));
    const f = Array(size).fill(0);
    const EI = material.E * section(p).I;
    for (let e = 0; e < nodes.length - 1; e++) {
      const l = nodes[e + 1] - nodes[e];
      const k = [
        [12, 6 * l, -12, 6 * l],
        [6 * l, 4 * l * l, -6 * l, 2 * l * l],
        [-12, -6 * l, 12, -6 * l],
        [6 * l, 2 * l * l, -6 * l, 4 * l * l]
      ];
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) K[2 * e + i][2 * e + j] += EI / l ** 3 * k[i][j];
    }
    const loadNode = nodes.findIndex(x => Math.abs(x - p.a) < p.L * 1e-10);
    f[2 * loadNode] = p.P;
    const free = Array.from({ length: size }, (_, i) => i).filter(i => i !== 0 && i !== size - 2);
    const reduced = free.map(i => free.map(j => K[i][j]));
    const solved = solveLinearSystem(reduced, free.map(i => f[i]));
    const u = Array(size).fill(0);
    free.forEach((dof, i) => { u[dof] = solved[i]; });
    const supportForces = K.map((row, i) => row.reduce((sum, value, j) => sum + value * u[j], 0) - f[i]);
    const w = xs.map(x => {
      let e = nodes.findIndex((end, i) => i > 0 && end >= x) - 1;
      e = Math.max(0, Math.min(nodes.length - 2, e));
      const l = nodes[e + 1] - nodes[e];
      const t = (x - nodes[e]) / l;
      return (1 - 3 * t ** 2 + 2 * t ** 3) * u[2 * e]
        + l * (t - 2 * t ** 2 + t ** 3) * u[2 * e + 1]
        + (3 * t ** 2 - 2 * t ** 3) * u[2 * e + 2]
        + l * (-(t ** 2) + t ** 3) * u[2 * e + 3];
    });
    return { nodes, u, w, elements: nodes.length - 1, dofs: size,
      reactions: { left: -supportForces[0], right: -supportForces[size - 2] } };
  }

  function analyze(p, material) {
    validate(p, material);
    const xs = grid(p);
    const numerical = integrateDeflection(p, material, xs);
    const exact = xs.map(x => exactDeflection(p, material, x));
    const fe = finiteElements(p, material, xs);
    const limit = strengthLimit(p, material);
    const rows = xs.flatMap((x, i) => (x === p.a ? ['left', 'right'] : ['right']).map(side => ({
      x, side, ...internalAt(p, x, side), ...stressState(p, material, x, side),
      w: numerical.w[i], exact: exact[i], fe: fe.w[i]
    })));
    const peak = exactPeak(p, material);
    return { p, material, rows, fe, limit, peak, section: section(p), reactions: reactions(p),
      utilization: p.P / limit.P,
      peakMoment: internalAt(p, p.a).M,
      peakBending: internalAt(p, p.a).M * section(p).c / section(p).I,
      peakShear: 1.5 * Math.max(reactions(p).left, reactions(p).right) / section(p).A,
      integrationError: Math.max(...rows.map(r => Math.abs(r.w - r.exact))),
      feError: Math.max(...rows.map(r => Math.abs(r.fe - r.exact))) };
  }

  function convergence(p, material) {
    return [20, 40, 80, 160, 320].map(intervals => {
      const xs = grid(p, intervals);
      const result = integrateDeflection(p, material, xs);
      const error = Math.max(...xs.map((x, i) => Math.abs(result.w[i] - exactDeflection(p, material, x))));
      return { intervals, points: xs.length, error };
    });
  }

  function toCSV(result) {
    const { p, material, rows } = result;
    const header = 'material,E_Pa,L_m,width_m,depth_m,load_N,load_position_m,x_m,cut_side,V_N,M_Nm,bending_max_Pa,shear_max_Pa,criterion_ratio,deflection_integrated_m,deflection_exact_m,deflection_FE_m';
    return [header, ...rows.map(r => [material.name, material.E, p.L, p.b, p.h, p.P, p.a, r.x, r.side, r.V, r.M,
      r.bending, r.shear, r.ratio, r.w, r.exact, r.fe].join(','))].join('\r\n');
  }

  const api = { materials, defaults, validate, section, reactions, internalAt, exactDeflection,
    exactPeak, grid, integrateDeflection, stressState, strengthLimit, finiteElements, analyze, convergence, toCSV };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BeamLab = api;
})(typeof window === 'undefined' ? globalThis : window);
