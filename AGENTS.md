# Project guidance

## Context and scope

- This is an undergraduate computational methods project for physics and engineering.
- The student knows some Python and is new to Codex, Git, and web development. Explain important choices plainly so the student can understand and present the work.
- The project concerns shear force (V), bending moment (M), numerical integration, stress and deflection, beam/frame matrix or finite element methods, and data analysis. The specific problem and required subset are still being discussed; do not assume every topic needs a full implementation.
- The proposed application predicts beam stresses and a clearly defined strength limit from applied loads. Generate the shear/moment data; the student has no existing dataset. Label generated results as simulations.
- Include real engineering materials such as steel and iron. Use specific grades with cited properties, distinguish ductile yielding from brittle failure, and do not present a simple strength threshold as a complete fracture simulation.
- Deliverables include reproducible numerical results, a public GitHub repository, and a short demonstration video. The deadline is roughly mid-December 2026; confirm the exact date before scheduling work.
- The student chose HTML, CSS, and JavaScript for a browser-based assignment portfolio. Implement the solver in JavaScript and keep calculation functions separate from the interface. JavaScript, not Java, is confirmed.
- Use the existing local GitHub repository and target static GitHub Pages hosting. Prefer buildless files without a server backend, paid services, or runtime AI calls. Do not register a separate hosted Site.
- The steel extension models elastic–perfectly plastic bending, elastic unloading/reloading from a fixed load pattern, permanent deformation, and the ideal hinge limit. Keep it separate from elastic benchmarks. Do not fabricate a finite post-collapse shape or reset loading history silently when only the load changes.

## Use credits efficiently

- The student has a limited $100 OpenAI credit grant. Keep tasks focused and responses concise, with enough explanation to support learning.
- Implement the agreed milestone without adding speculative features, frameworks, broad refactors, or extra documents.
- Read relevant files and return only useful tool output. Reuse verified information instead of repeatedly exploring the same material.
- Use one agent by default. Do not delegate or launch background work unless the student requests it.
- Run checks appropriate to the change. Repeat or broaden them when changes, failures, or unresolved concerns justify it.
- Prefer local numerical computations and ordinary plotting libraries. The finished project should run without paid AI calls unless the student explicitly chooses otherwise.
- State uncertainty about account usage; do not invent a remaining balance or dollar estimate. These instructions guide efficiency and do not enforce a billing cap.

## Numerical work and data

- Document units, sign conventions, assumptions, material/section properties, loading, and boundary conditions before implementing a solver.
- Keep calculation functions separate from plots and interface code. Favor readable functions and few dependencies.
- Distinguish measured, externally sourced, and simulated data. Record provenance and label synthetic data clearly; never present it as experimental evidence.
- Validate numerical methods against an appropriate known solution and check convergence as sampling or mesh resolution changes.
- Make the data analysis explicit: report meaningful errors, trends, sensitivity, or uncertainty, with labeled plots and tables.
- Save reproducible inputs and representative results. Use a fixed random seed where randomness is involved, and explain limitations.

## Git and public sharing

- Inspect Git status before changing history. Preserve the student's edits and stage only files belonging to the milestone.
- Make small, descriptive commits after completed, checked milestones and push them to the configured GitHub remote when authentication is ready, following the student's standing request.
- Do not invent a commit author name or email. Obtain missing identity information from the student before the first commit.
- Do not force-push or rewrite published history unless explicitly requested. Keep credentials, local environments, and private student information out of the public repository.
- Report whether changes were committed and pushed, and clearly identify any blocker. Verify public accessibility before claiming the repository is ready to share.

## Completion and presentation

- Once code exists, maintain a concise README with setup/run commands, methods, data sources, results, and limitations. Record the chosen project scope there.
- Test the numerical behavior that matters, including an analytical benchmark and boundary conditions; avoid tests that merely repeat implementation details.
- Finish each milestone with a short account of what changed, how it was checked, and what remains.
- Reserve time near the deadline for a clean run, figures, repository documentation, and a video outline explaining the question, method, results, and limitations.
