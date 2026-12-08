(function () {
  'use strict';
  const B = window.BeamLab;
  const P = window.PlasticBeam;
  const $ = id => document.getElementById(id);
  const fmt = (value, digits = 2) => Number(value).toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits });
  const small = value => value === 0 ? '0' : value < 0.0001 ? value.toExponential(2) : fmt(value, 5);
  let current;
  let plasticKey = '', plasticModel, experiment, plasticResult, layerStudy = [];

  function chart(id, series, options = {}) {
    const element = $(id);
    // Match the drawing coordinates to the actual card width so labels stay
    // readable rather than shrinking with a fixed SVG viewBox in a side panel.
    const W = Math.max(240, element.getBoundingClientRect().width);
    const H = 240, left = 66, right = 17, top = 17, bottom = 42;
    element.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const tick = value => value !== 0 && (Math.abs(value) >= 1e4 || Math.abs(value) < 0.01)
      ? value.toExponential(1) : fmt(value, Math.abs(max) < 2 ? 2 : 1);
    const all = series.flatMap(s => s.values.map(pair => pair[1]));
    let min = Math.min(0, ...all), max = Math.max(0, ...all);
    if (max === min) { max = 1; min = options.signed ? -1 : 0; }
    const padding = (max - min) * 0.08;
    if (min < 0) min -= padding;
    if (max > 0) max += padding;
    const xMin = options.xMin ?? 0;
    const xMax = options.xMax ?? current.p.L;
    const x = v => left + (v - xMin) / (xMax - xMin) * (W - left - right);
    const y = v => options.downward
      ? top + (v - min) / (max - min) * (H - top - bottom)
      : H - bottom - (v - min) / (max - min) * (H - top - bottom);
    let svg = '';
    for (let i = 0; i <= 4; i++) {
      const value = min + (max - min) * i / 4;
      const Y = y(value);
      svg += `<line x1="${left}" y1="${Y}" x2="${W - right}" y2="${Y}" stroke="#e7edf5"/><text x="${left - 9}" y="${Y + 5}" text-anchor="end" fill="#53657b" font-size="14">${tick(value)}</text>`;
    }
    for (let i = 0; i <= 4; i++) {
      const value = xMin + (xMax - xMin) * i / 4;
      svg += `<text x="${x(value)}" y="${H - 18}" text-anchor="middle" fill="#53657b" font-size="14">${fmt(value, 2)}</text>`;
    }
    svg += `<line x1="${left}" y1="${y(0)}" x2="${W - right}" y2="${y(0)}" stroke="#aebdd1"/>`;
    if (options.markerX !== false) svg += `<line x1="${x(current.p.a)}" y1="${top}" x2="${x(current.p.a)}" y2="${H - bottom}" stroke="#c5d3e5" stroke-dasharray="3 5"/>`;
    if (options.zeroX) svg += `<line x1="${x(0)}" y1="${top}" x2="${x(0)}" y2="${H - bottom}" stroke="#aebdd1"/>`;
    svg += `<text x="${W - right}" y="${H - 1}" text-anchor="end" fill="#53657b" font-size="13">${options.xLabel || 'x (m)'}</text>`;
    for (const s of series) {
      const d = s.values.map(([X, Y], i) => `${i ? 'L' : 'M'} ${x(X).toFixed(2)} ${y(Y).toFixed(2)}`).join(' ');
      svg += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.width || 2.7}" ${s.dash ? `stroke-dasharray="${s.dash}"` : ''} stroke-linejoin="round"/>`;
    }
    if (options.point) svg += `<circle cx="${x(options.point[0])}" cy="${y(options.point[1])}" r="4.5" fill="#7952b5" stroke="white" stroke-width="1.5"/>`;
    element.innerHTML = svg;
  }

  function drawBeam() {
    const { p, rows, reactions, peak, utilization } = current;
    const x = value => 70 + value / p.L * 660;
    const baseY = 111;
    const d = rows.map((r, i) => `${i ? 'L' : 'M'} ${x(r.x)} ${baseY + 56 * (peak.w ? r.exact / peak.w : 0)}`).join(' ');
    const color = utilization >= 1 - 1e-8 ? '#ae3036' : '#245fcc';
    const aX = x(p.a);
    $('beam-diagram').innerHTML = `
      <defs><marker id="load-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#172b43"/></marker></defs>
      <line x1="70" y1="${baseY}" x2="730" y2="${baseY}" stroke="#c6d3e4" stroke-width="14"/>
      <line x1="70" y1="${baseY}" x2="730" y2="${baseY}" stroke="${color}" stroke-width="6"/>
      <path d="${d}" stroke="#53657b" stroke-width="2.5" stroke-dasharray="6 5" fill="none"/>
      <path d="M 70 120 L 55 145 L 85 145 Z" fill="#fff" stroke="#53657b" stroke-width="2"/>
      <line x1="49" y1="150" x2="91" y2="150" stroke="#a8b8cb" stroke-width="2"/>
      <path d="M 730 120 L 715 143 L 745 143 Z" fill="#fff" stroke="#53657b" stroke-width="2"/>
      <circle cx="721" cy="149" r="4" fill="#fff" stroke="#53657b"/><circle cx="739" cy="149" r="4" fill="#fff" stroke="#53657b"/>
      <line x1="709" y1="157" x2="751" y2="157" stroke="#a8b8cb" stroke-width="2"/>
      <line x1="${aX}" y1="42" x2="${aX}" y2="98" stroke="#172b43" stroke-width="2.5" marker-end="url(#load-arrow)"/>
      <text x="${Math.min(706, Math.max(94, aX))}" y="30" text-anchor="middle" font-size="18" font-weight="650" fill="#172b43">P = ${fmt(p.P / 1000)} kN</text>
      <text x="70" y="181" text-anchor="middle" font-size="14" fill="#53657b">A</text><text x="730" y="181" text-anchor="middle" font-size="14" fill="#53657b">B</text>
      <line x1="70" y1="209" x2="730" y2="209" stroke="#a8b8cb"/><path d="M 70 203 V 215 M 730 203 V 215" stroke="#a8b8cb"/>
      <rect x="330" y="197" width="140" height="25" fill="white"/><text x="400" y="215" text-anchor="middle" font-size="15" fill="#53657b">L = ${fmt(p.L)} m</text>
      <text x="400" y="240" text-anchor="middle" font-size="13" fill="#53657b">Load position: ${fmt(p.a)} m from A</text>`;
    $('reaction-label').textContent = `Reactions upward: A ${fmt(reactions.left / 1000)} kN · B ${fmt(reactions.right / 1000)} kN`;
  }

  function render() {
    const { p, material, rows, limit, peak } = current;
    const exceeded = current.utilization >= 1 - 1e-8;
    $('metric-moment').textContent = `${fmt(current.peakMoment / 1000)} kN·m`;
    $('moment-location').textContent = `At x = ${fmt(p.a)} m`;
    $('metric-stress').textContent = `${fmt(current.peakBending / 1e6)} MPa`;
    $('shear-value').textContent = `Peak shear stress: ${fmt(current.peakShear / 1e6)} MPa`;
    $('metric-deflection').textContent = `${fmt(peak.w * 1000, 3)} mm`;
    $('metric-utilization').textContent = `${fmt(current.utilization * 100, 1)}%`;
    $('status').textContent = exceeded ? 'Strength limit reached' : 'Within modeled limit';
    $('status').classList.toggle('exceeded', exceeded);
    $('utilization-card').classList.toggle('exceeded', exceeded);
    $('limit-load').textContent = `${fmt(limit.P / 1000, 3)} kN`;
    $('limit-description').textContent = `${limit.mode.charAt(0).toUpperCase() + limit.mode.slice(1)} · ${limit.location}`;
    $('material-facts').innerHTML = `<span>E <strong>${fmt(material.E / 1e9, 1)} GPa</strong></span><span>${material.kind === 'ductile' ? 'Yield' : 'Tension'} <strong>${fmt((material.yield || material.tensile) / 1e6, 0)} MPa</strong></span>`;
    const notes = [];
    if (exceeded) notes.push(material.id === 'steel'
      ? 'First yield has been reached. The elastic plots above are extrapolations; use the plastic bending experiment below for permanent deformation.'
      : 'The chosen strength criterion has been reached. The elastic reference does not model this material after its strength limit.');
    else notes.push(material.kind === 'ductile' ? 'The predicted limit is first yield, the onset of permanent deformation.' : 'The predicted limit is an approximate brittle strength threshold, not a fracture simulation.');
    if (p.L / p.h < 10) notes.push('This beam is relatively deep: neglected shear deformation can materially affect deflection.');
    if (peak.w / p.L > 0.05) notes.push('Deflection exceeds 5% of span; the small-deflection assumption is questionable.');
    $('model-notice').textContent = notes.join(' ');
    $('model-notice').classList.toggle('warning', exceeded || p.L / p.h < 10 || peak.w / p.L > 0.05);
    drawBeam();
    const r = current.reactions;
    chart('shear-chart', [{ color: '#087e81', values: [[0, r.left / 1000], [p.a, r.left / 1000], [p.a, -r.right / 1000], [p.L, -r.right / 1000]] }], { signed: true });
    chart('moment-chart', [{ color: '#245fcc', values: rows.map(r => [r.x, r.M / 1000]) }]);
    chart('stress-chart', [
      { color: '#245fcc', values: rows.map(r => [r.x, r.bending / 1e6]) },
      { color: '#c46520', values: [[0, 1.5 * r.left / current.section.A / 1e6], [p.a, 1.5 * r.left / current.section.A / 1e6], [p.a, 1.5 * r.right / current.section.A / 1e6], [p.L, 1.5 * r.right / current.section.A / 1e6]] }
    ]);
    chart('deflection-chart', [
      { color: '#7952b5', width: 3.5, values: rows.map(r => [r.x, r.w * 1000]) },
      { color: '#53657b', dash: '7 6', width: 2.5, values: rows.map(r => [r.x, r.exact * 1000]) },
      { color: '#16845c', dash: '1 7', width: 2.5, values: rows.map(r => [r.x, r.fe * 1000]) }
    ], { downward: true });
    $('comparison-body').innerHTML = B.materials.map(m => {
      const capacity = B.strengthLimit(p, m).P;
      return `<tr ${m.id === material.id ? 'class="selected"' : ''}><td>${m.name}</td><td>${fmt(m.E / 1e9, 1)}</td><td>${fmt(B.exactPeak(p, m).w * 1000, 3)}</td><td>${fmt(capacity / 1000, 3)}</td><td>${fmt(100 * p.P / capacity, 1)}%</td></tr>`;
    }).join('');
    const convergence = B.convergence(p, material);
    $('convergence-body').innerHTML = convergence.map((c, i) => `<tr ${c.intervals === p.intervals ? 'class="selected"' : ''}><td>${c.intervals}</td><td>${c.points}</td><td>${small(c.error * 1000)}</td><td>${i && c.error > 1e-14 ? `${fmt(convergence[i - 1].error / c.error, 2)}×` : '—'}</td></tr>`).join('');
    $('fe-details').innerHTML = [
      ['Elements / total degrees of freedom', `${current.fe.elements} / ${current.fe.dofs}`],
      ['Integration error', `${small(current.integrationError * 1000)} mm`],
      ['Finite element error', `${small(current.feError * 1000)} mm`],
      ['Load balance residual', `${small(Math.abs(current.fe.reactions.left + current.fe.reactions.right - p.P))} N`]
    ].map(([term, value]) => `<div><dt>${term}</dt><dd>${value}</dd></div>`).join('');
    renderPlastic();
  }

  function syncPlastic() {
    const { p, material } = current;
    const layers = Number($('layer-count').value);
    const key = JSON.stringify([material.id, p.L, p.b, p.h, p.a, p.intervals, layers]);
    if (key !== plasticKey) {
      const nextModel = P.createModel(p, material, layers);
      plasticModel = nextModel;
      experiment = nextModel.supported ? P.createExperiment(nextModel) : null;
      layerStudy = nextModel.supported ? P.sectionConvergence(p, material) : [];
      plasticKey = key;
    }
    plasticResult = experiment ? experiment.applyLoad(p.P) : null;
  }

  function drawPlasticShape() {
    const { p } = current;
    const r = plasticResult;
    const x = v => 60 + 680 * v / p.L;
    const maxW = r.w ? Math.max(1e-12, ...r.w, ...r.residualW) : 1;
    const shape = values => values.map((w, i) => `${i ? 'L' : 'M'} ${x(r.xs[i])} ${84 + 75 * w / maxW}`).join(' ');
    let content = `<line x1="60" y1="84" x2="740" y2="84" stroke="#cad6e6" stroke-width="8"/>
      <path d="M 60 93 L 46 116 L 74 116 Z M 740 93 L 726 116 L 754 116 Z" fill="white" stroke="#53657b" stroke-width="2"/>
      <line x1="${x(p.a)}" y1="35" x2="${x(p.a)}" y2="72" stroke="#172b43" stroke-width="2"/>
      <path d="M ${x(p.a) - 5} 63 L ${x(p.a)} 73 L ${x(p.a) + 5} 63" fill="none" stroke="#172b43" stroke-width="2"/>
      <text x="400" y="22" text-anchor="middle" fill="#53657b" font-size="16">Current applied load: ${fmt(p.P / 1000)} kN</text>`;
    if (r.w) content += `<path d="${shape(r.w)}" fill="none" stroke="#245fcc" stroke-width="3"/>
      <path d="${shape(r.residualW)}" fill="none" stroke="#7952b5" stroke-width="3" stroke-dasharray="6 5"/>
      <text x="400" y="215" text-anchor="middle" fill="#53657b" font-size="15">Current deflection ${fmt(r.atLoad * 1000, 3)} mm · permanent ${fmt(r.permanentAtLoad * 1000, 3)} mm</text>`;
    else content += `<circle cx="${x(p.a)}" cy="84" r="12" fill="white" stroke="#ae3036" stroke-width="4"/>
      <text x="400" y="170" text-anchor="middle" fill="#ae3036" font-size="18">Plastic hinge reached at x = ${fmt(p.a)} m</text>
      <text x="400" y="204" text-anchor="middle" fill="#53657b" font-size="15">No unique static post-collapse shape</text>`;
    $('plastic-beam').innerHTML = content;
    if (!r.section) {
      $('plastic-section-layers').innerHTML = '<text x="130" y="115" text-anchor="middle" fill="#53657b" font-size="15">Static section unavailable</text>';
      return;
    }
    const layers = plasticModel.layers;
    let section = '';
    for (let layer = 0; layer < layers; layer++) {
      const yielded = r.section.some(f => f.layer === layer && f.yielded);
      section += `<rect x="82" y="${30 + (layers - layer - 1) * 165 / layers}" width="96" height="${165 / layers + 0.1}" fill="${yielded ? '#e59b48' : '#c9d9f0'}"/>`;
    }
    section += '<rect x="82" y="30" width="96" height="165" fill="none" stroke="#53657b"/><line x1="65" y1="112.5" x2="195" y2="112.5" stroke="#53657b" stroke-dasharray="4 4"/><text x="130" y="222" text-anchor="middle" fill="#53657b" font-size="14">Historical plastic strain</text>';
    $('plastic-section-layers').innerHTML = section;
  }

  function renderPlastic() {
    const supported = plasticModel?.supported;
    $('plastic-results').hidden = !supported;
    for (const id of ['plastic-demo', 'unload', 'show-hinge', 'new-test', 'export-history']) $(id).disabled = !supported;
    if (!supported) {
      $('plastic-notice').textContent = plasticModel?.reason || 'Enter valid beam inputs to run this experiment.';
      $('plastic-notice').className = 'plastic-notice';
      return;
    }
    const r = plasticResult;
    const cap = plasticModel.capacities;
    const collapsed = r.status === 'collapsed';
    $('unload').disabled = collapsed;
    $('plastic-demo').disabled = collapsed;
    $('show-hinge').disabled = collapsed;
    const phaseNames = { elastic: 'Elastic response', plastic: 'Plastic loading', unloading: 'Elastic unloading / reloading', unloaded: 'Unloaded with a permanent bend', collapsed: 'Collapse reached; start a new test' };
    const messages = {
      elastic: 'The steel is elastic at this loading history. Unloading returns it to its original shape.',
      plastic: 'The outer layers have yielded. The section softens as plasticity spreads inward; the model retains permanent strain.',
      unloading: 'Unloading or reloading below the previous maximum follows the elastic stiffness. The permanent strain is retained.',
      unloaded: 'The applied load is zero. The bend and self-equilibrated stresses that remain are caused by the previous plastic loading.',
      collapsed: 'This test reached the ideal plastic-hinge load. A finite static post-collapse deflection is not defined. Start a new test to simulate another loading and unloading cycle.'
    };
    let notice = messages[r.status];
    if (!collapsed && r.peakLoad / cap.collapseLoad > 0.95) notice += ' Near the hinge limit, refine the layers and span intervals to resolve the shrinking elastic core.';
    if (r.w && Math.max(...r.w) > current.p.L * 0.05) notice += ' Deflection exceeds 5% of span; the small-deflection assumption is questionable.';
    $('plastic-notice').textContent = notice;
    $('plastic-notice').className = `plastic-notice${collapsed ? ' warning' : ''}`;
    $('plastic-phase').textContent = phaseNames[r.status];
    $('plastic-peak-load').textContent = `${fmt(r.peakLoad / 1000)} kN`;
    $('plastic-current').textContent = r.w ? `${fmt(r.atLoad * 1000, 3)} mm` : 'Unavailable';
    $('plastic-residual').textContent = r.w ? `${fmt(r.permanentAtLoad * 1000, 3)} mm` : 'Unavailable';
    $('plastic-fraction').textContent = r.w ? `${fmt(r.yieldedFraction * 100, 1)}%` : 'Unavailable';
    drawPlasticShape();
    const validHistory = experiment.records.filter(point => point.atLoad !== null);
    const maxDeflection = Math.max(0.001, ...plasticModel.backbone.map(point => point.deflection), ...validHistory.map(point => point.atLoad)) * 1000 * 1.1;
    chart('plastic-history-chart', [
      { color: '#53657b', dash: '6 5', values: plasticModel.backbone.map(point => [point.deflection * 1000, point.load / 1000]) },
      { color: '#ae3036', dash: '3 5', width: 1.8, values: [[0, cap.collapseLoad / 1000], [maxDeflection, cap.collapseLoad / 1000]] },
      { color: '#7952b5', values: validHistory.map(point => [point.atLoad * 1000, point.load / 1000]) }
    ], { xMax: maxDeflection, markerX: false, xLabel: 'Deflection at load (mm)', point: r.w ? [r.atLoad * 1000, r.load / 1000] : null });
    if (r.section) chart('plastic-stress-chart', [{ color: '#245fcc', values: r.section.map(f => [f.stress / 1e6, f.y * 1000]) }],
      { xMin: -current.material.yield / 1e6 * 1.1, xMax: current.material.yield / 1e6 * 1.1, markerX: false, zeroX: true, xLabel: 'Normal stress (MPa)' });
    else $('plastic-stress-chart').innerHTML = '<text x="50%" y="50%" text-anchor="middle" fill="#53657b" font-size="15">No static stress state after collapse</text>';
    $('plastic-details').innerHTML = [
      ['First-yield bending load', `${fmt(cap.yieldLoad / 1000, 3)} kN`],
      ['Ideal plastic-hinge load', `${fmt(cap.collapseLoad / 1000, 3)} kN`],
      ['Plastic / yield moment', `${fmt(cap.Mp / cap.My, 3)}`],
      ['Moment equilibrium error / Mp', r.w ? small(r.momentError) : 'Unavailable'],
      ['Peak section curvature', r.w ? `${fmt(r.peakCurvature, 5)} 1/m` : 'Unavailable']
    ].map(([term, value]) => `<div><dt>${term}</dt><dd>${value}</dd></div>`).join('');
    $('plastic-convergence').innerHTML = layerStudy.map(row => `<tr ${row.layers === plasticModel.layers ? 'class="selected"' : ''}><td>${row.layers}</td><td>${fmt(row.kappa, 6)}</td><td>${fmt(row.errorPercent, 6)}</td></tr>`).join('');
  }

  function update() {
    try {
      const L = $('span').valueAsNumber;
      const p = { L, b: $('width').valueAsNumber / 1000, h: $('depth').valueAsNumber / 1000,
        P: $('load').valueAsNumber * 1000, a: L * $('position').valueAsNumber / 100,
        intervals: Number($('samples').value) };
      const material = B.materials.find(m => m.id === $('material').value);
      current = B.analyze(p, material);
      syncPlastic();
      $('input-error').hidden = true;
      $('workspace').setAttribute('aria-busy', 'false');
      $('export').disabled = false;
      $('apply-limit').disabled = false;
      $('load-range').max = Math.max(100, Math.ceil(p.P / 10000) * 10);
      $('load-range').value = p.P / 1000;
      $('position-range').value = $('position').value;
      render();
    } catch (error) {
      $('input-error').textContent = `${error.message} Previous results remain displayed until the inputs are corrected.`;
      $('input-error').hidden = false;
      $('workspace').setAttribute('aria-busy', 'true');
      $('export').disabled = true;
      $('apply-limit').disabled = true;
      for (const id of ['plastic-demo', 'unload', 'show-hinge', 'new-test', 'export-history']) $(id).disabled = true;
      $('plastic-notice').textContent = 'Correct the beam inputs to update this experiment. Previous results remain displayed.';
    }
  }

  $('controls').addEventListener('submit', event => event.preventDefault());
  $('controls').addEventListener('input', event => {
    if (event.target.id === 'load-range') $('load').value = event.target.value;
    if (event.target.id === 'position-range') $('position').value = event.target.value;
    update();
  });
  $('reset').addEventListener('click', () => { $('controls').reset(); $('layer-count').value = '40'; plasticKey = ''; $('load-range').max = 100; update(); });
  $('apply-limit').addEventListener('click', () => { $('load').value = (current.limit.P / 1000).toPrecision(12); update(); });
  function downloadCSV(csv, filename) {
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  $('export').addEventListener('click', () => downloadCSV(P.spatialCSV(current, plasticResult), `beam-lab-${current.material.id}.csv`));
  $('export-history').addEventListener('click', () => downloadCSV(P.historyCSV(experiment.records, plasticModel), 'beam-lab-loading-history.csv'));
  $('layer-count').addEventListener('change', update);
  function setLoad(load) { $('load').value = (load / 1000).toPrecision(12); update(); }
  $('plastic-demo').addEventListener('click', () => setLoad(0.9 * plasticModel.capacities.collapseLoad));
  $('unload').addEventListener('click', () => setLoad(0));
  $('show-hinge').addEventListener('click', () => setLoad(plasticModel.capacities.collapseLoad));
  $('new-test').addEventListener('click', () => { plasticKey = ''; setLoad(0); });
  $('material-sources').innerHTML = B.materials.map(m => `<li><a href="${m.source}">${m.name}</a><br>${m.note}</li>`).join('');
  let resizeFrame;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => { if (current && $('input-error').hidden) render(); });
  });
  update();
})();
