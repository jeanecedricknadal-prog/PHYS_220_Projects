# Beam Lab

A browser-based computational mechanics project for PHYS 220. Generate shear-force and bending-moment data from a point load, calculate beam stresses and deflection, and compare material strength limits.

## Run the project

Open `index.html` in a modern browser. No package installation, build step, account, or API key is needed. All calculations run on the visitor's device; the app does not make AI calls.

For a local HTTP preview, run this in the project folder and visit the printed address:

```powershell
python -m http.server 8765 --bind 127.0.0.1
```

Open <http://127.0.0.1:8765/>. Press Ctrl+C in the terminal to stop the server.

## What is implemented

- A solid rectangular, simply supported beam with one movable downward point load.
- Real reference materials: ASTM A36 steel, 6061-T6 aluminum, and Class 30 gray cast iron.
- Interactive shear, moment, bending/shear stress, and deflection plots.
- Double trapezoidal integration of sampled moment data, enforcing zero deflection at both supports.
- An eight-element Euler–Bernoulli stiffness-matrix solution, with the point load at a node.
- Analytical deflection as an independent benchmark; integration-error analysis at five sampling resolutions.
- Material comparison, predicted strength-limit load, and CSV export of the inputs and numerical results.
- Steel elastic–perfectly plastic bending, loading history, unloading/reloading, permanent deflection, and residual section stress.
- Layer-by-layer section visualization, a load–deflection history plot, and an ideal plastic-hinge limit that stops the static experiment.

This first version models beams. It does not yet implement a multi-member frame. The assignment rubric still needs to establish whether frames or experimental data are required.

## Numerical model

Internal units are meters, newtons, and pascals. Let the span be L, width b, depth h, downward point load P, and load coordinate a from the left support. Write d = L − a.

The support reactions are R_A = Pd/L and R_B = Pa/L, upward. Internal positive shear is upward on the left cut, and positive moment is sagging:

- Before the load: V = R_A and M = R_A x.
- After the load: V = −R_B and M = R_B(L − x).

The second moment of area is I = bh³/12. At cross-section depth y relative to the neutral axis:

```text
normal stress:      sigma = -M y / I
shear stress:       tau = (3 V / (2 b h)) [1 - (2y/h)^2]
downward curvature: w'' = -M / (E I)
```

Two cumulative trapezoidal integrations yield slope and displacement. An integration constant is determined from w(0) = w(L) = 0. The load location is inserted into the uniform sampling grid to capture the kink in moment. CSV output contains two rows at the load, labeled `left` and `right`, to preserve the shear jump.

The analytical downward deflection is:

```text
x <= a: w = P d x [L² - d² - x²] / (6 L E I)
x >= a: w = P a (L-x) [L² - a² - (L-x)²] / (6 L E I)
```

The finite element model assembles cubic Hermite beam elements with deflection and rotation at each node. It constrains support deflections, solves the reduced system K u = f by Gaussian elimination with partial pivoting, and recovers support reactions. The mesh is split at the point load to avoid tiny elements near otherwise uniform nodes. For this particular load case, the FE shape agrees with the analytical solution to numerical precision; the convergence study concerns trapezoidal integration, not FE mesh convergence.

## Defining the strength limit

For steel and aluminum, first yield occurs when the maximum pointwise von Mises stress reaches the reference yield strength. In this beam plane-stress approximation, sigma_vm = sqrt(sigma² + 3 tau²). For a rectangular section its maximum occurs at the outer surface or neutral axis. The implementation does not combine bending and shear maxima from different points.

For gray cast iron, the two principal stresses are sigma/2 ± sqrt((sigma/2)² + tau²). Their tensile and compressive magnitudes are compared with separate reference strengths at 201 section depths. This maximum-principal-stress criterion is an approximate brittle strength estimate. Its depth resolution and assumed constant elastic modulus are additional modeling approximations.

The critical load follows by scaling a unit-load stress solution. Both sides of the point load are checked. A shear-controlled result identifies an entire segment rather than claiming a unique break point. Utilization is applied load divided by the predicted limit load.

## Reference material values

| Material | E (GPa) | Strength (MPa) | Source and interpretation |
| --- | ---: | ---: | --- |
| ASTM A36 steel | 200 | Yield: 250 | [MatWeb, A36 bar](https://www.matweb.com/search/datasheet_print.aspx?matguid=d1844977c5c8440cb9a3a967f8909c3a); reference properties, product-dependent |
| 6061-T6 aluminum | 68.9 | Yield: 276 | [Supplier-hosted material sheet](https://www.aerospacemetals.com/wp-content/uploads/2023/06/Aluminum-6061-T6-6061-T651.pdf); typical values |
| Class 30 gray cast iron | 101 | Tension: 214; compression: 752 | [Halsey Manufacturing](https://www.halseymfg.com/assets/properties_of_grey_cast_iron1.pdf); strengths rounded from typical 31/109 ksi; representative E within the listed 13–16.4 Mpsi range |

These values are educational reference inputs, not certified properties for a particular specimen. Grade, product dimensions, manufacturing, temperature, and defects can affect behavior. Class 30's designation is associated with a minimum test-bar tensile strength; this project uses the source's typical values and labels them accordingly.

Method references:

- [Boston University: bending normal stress](https://www.bu.edu/moss/mechanics-of-materials-bending-normal-stress/).
- [LibreTexts: beam deflection](https://eng.libretexts.org/Bookshelves/Mechanical_Engineering/Strength_of_Materials/11%3A_Beam_Deflection).
- [TU Delft: Euler–Bernoulli beam elements](https://teachbooks.tudelft.nl/computational-modelling/structural_linear/euler_bernouilli.html).
- [LibreTexts: yield and plastic flow](https://eng.libretexts.org/Bookshelves/Mechanical_Engineering/Mechanics_of_Materials_%28Roylance%29/06%3A_Yield_and_Fracture/6.01%3A_Yield_and_Plastic_Flow).

## Validation and default example

With L = 2 m, b = 50 mm, h = 100 mm, P = 10 kN at midspan, and ASTM A36 steel:

| Quantity | Expected result |
| --- | ---: |
| Each upward support reaction | 5 kN |
| Peak moment | 5 kN·m |
| Peak bending stress | 60 MPa |
| Peak shear stress | 1.5 MPa |
| Maximum downward deflection | 2 mm |
| Predicted first-yield load | 41.667 kN |

With Node.js installed, run:

```powershell
npm test
```

The 21 numerical tests cover the elastic benchmarks and FE checks, section quadrature and plastic capacity, nonlinear moment equilibrium, residual stress and springback, repeated loading history, off-center support conditions, collapse handling, layer refinement, invalid inputs, and CSV output.

## Try the plastic-bending experiment

Keep the default steel beam and select **Plastic bending** in the navigation. Click **Load past first yield** to apply 56.25 kN, then **Unload**. With 40 section layers and 80 span intervals, the load-point deflection is approximately 11.973 mm when loaded and 0.725 mm after unloading. Reloading below the previous peak follows the elastic stiffness and retains the permanent bend. Use **Start new test** to clear the history and set the applied load to zero.

**Show hinge limit** applies the ideal 62.5 kN collapse load for this default beam. The test then stops: finite post-collapse deformation is not defined by this force-controlled static model. Lowering the force does not undo a prior collapse; start a new test. Changing material, geometry, load position, or numerical resolution also starts a new test, as stated in the interface.

The existing plots and finite element solution are explicitly labeled elastic references. The plastic experiment has its own current/residual shape, actual section stress, permanent deflection, and exports.

### Nonlinear numerical method

The steel model assumes symmetric elastic–perfectly plastic normal stress, without hardening. Each section is divided into layers with two Gauss integration points per layer. Given curvature kappa, stress is clipped to ±yield strength and M = −integral(sigma y dA) is evaluated numerically. Bisection inverts this section relationship for the statically determined moment. Curvature is then integrated twice with the original support conditions.

For a fixed downward load pattern, the previous maximum load determines the plastic history. Unloading/reloading uses kappa = kappa_peak − (M_peak − M_current)/(EI), with residual curvature kappa_peak − M_peak/(EI). Section stress is unloaded consistently, leaving zero net force and moment at zero applied load. This restricted history model does not support load reversal or fatigue. [MIT: elastic–plastic bending and unloading](https://ocw.mit.edu/courses/2-002-mechanics-and-materials-ii-spring-2004/00cf4c30d2a4c4573f78f2950809e765_2002_lab_sheet.pdf).

The analytical section checks are My = yield b h²/6, Mp = yield b h²/4, and kappa = kappa_y / sqrt(3(1 − M/Mp)) between first yield and the ideal plastic moment. The layer-resolution table checks curvature at 0.9 Mp. Quadrature error need not decrease monotonically when a yield boundary moves between sampling points. Both span and layer resolution matter near collapse.

This extension is enabled for steel with L/h ≥ 10 and elastic-equivalent shear at the predicted bending-collapse load no more than 20% of yield strength. This explicit teaching-model screening rule limits a bending-only approximation; it is not a design-code criterion. Other configurations retain the original elastic reference and strength checks.

The main CSV adds current/residual plastic deflections and curvatures, history peak, and model status. The loading-history CSV includes the geometry, material properties, resolutions, applied load, previous peak, load-point deflection, and predicted permanent deflection. Post-collapse quantities are blank, never fabricated. The plotted loading envelope ends at 98% of the theoretical hinge load; the horizontal hinge-load line is a capacity reference, not a computed post-collapse response.

## Assumptions and limits

The elastic references and steel plastic extension both assume small deflection. Self-weight, shear deformation in deflection, axial loads, torsion, buckling, cracks, fatigue, hardening, and local load/support stress concentrations are excluded. Gray iron and aluminum retain their elastic references; gray iron's modulus is approximate. Post-yield steel behavior is restricted to the plastic-bending model described above. The visualizations exaggerate deflection. A predicted threshold does not simulate fracture or certify a real structure.

For fixed dimensions and external loads, this statically determinate beam has the same V and M diagrams across materials. Elastic deflection changes with E and strength utilization changes with the material strengths. All exported numerical results are generated simulations; the material property references are the external data.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page structure, controls, method explanations |
| `styles.css` | Responsive layout and visual design |
| `beam.js` | Pure statics, integration, stress, and FE functions |
| `plasticity.js` | Steel section quadrature, nonlinear bending, load history, and unloading |
| `app.js` | Browser events, SVG plotting, comparison tables, download |
| `tests/beam.test.cjs` | Numerical verification using Node's built-in runner |
| `tests/plasticity.test.cjs` | Plastic capacity, springback, history, and collapse checks |
| `AGENTS.md` | Project and credit-efficiency instructions for Codex |
| `results/default-steel.csv` | Reproducible default steel reference simulation |
| `results/steel-plastic-cycle.csv` | Reproducible default steel load/unload/reload example |

## Portfolio publication

This app is compatible with static GitHub Pages hosting from the repository root. After configuring Git author information, committing, and pushing to the public repository, select **Settings > Pages > Deploy from a branch**, then the `main` branch and `/ (root)`. Follow the current [GitHub Pages publishing instructions](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

Publication has not yet been configured or verified. A GitHub repository link shares the source; a Pages link opens the working application.

## Suggested video walkthrough

1. State the question: how do applied load, section dimensions, and material change beam response and the first strength limit?
2. Explain the default beam and the generated shear/moment diagrams.
3. Move the point load and compare material deflections and critical loads.
4. Show integration error decreasing with finer sampling and the independent FE benchmark.
5. Load the steel into its plastic range, unload it, and explain the remaining deformation and residual stresses.
6. Show the ideal hinge limit and explain why the static calculation stops before modeling collapse or fracture motion.
