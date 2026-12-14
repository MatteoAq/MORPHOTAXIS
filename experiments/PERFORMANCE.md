# Multiscale tissue prototype: measured performance

## Scope and reproducibility

Experimental branch only. Stable main remains at efb54e09e105f4689191a70882008ae9c1f63b5b (0.9.8). No release or merge. Measurements below concern a prototype, not an assertion of biological or visual equivalence.

### Paired cell/tissue benchmark

Source: commit c6c42f3b94d5fd40e087c9e11a8db3270a18fa1f; [Actions run 49130613953](https://github.com/MatteoAq/MORPHOTAXIS/actions/runs/49130613953).
Run `python experiments/architecture-compare.browser.py --age 49 --seed 43 --seconds 6` and repeat with age 169. Chromium viewport 1440 × 900, zoom 0.53, actual full game render calls, two samples per architecture in cell/tissue/tissue/cell order on each runner. The same cellular checkpoint is replayed before each sample; the tissue variant imports the actual living world. Mass and energy equality asserted at the initial checkpoint, not after divergent simulation.

| Cell age (s) | Initial cells / tissues | Initial world mass | Cell FPS | Tissue FPS | Change |
|---:|---:|---:|---:|---:|---:|
| 49 | 136 / 67 | 5718.009646765172 | 59.9382 | 56.2323 | -6.18% |
| 169 | 268 / 100 | 15895.437251899759 | 33.3072 | 53.8620 | +61.71% |

- Initial energy 11229.587520317547 and 27077.39250659702 respectively; conservation within 1e-6.
- Individual FPS at age 169: cells 32.9780, 33.6364; tissues 53.5925, 54.1315. Both simulated approximately 1 second per wall second; no page errors.
- At age 49 the cell renderer is faster, near the display refresh ceiling; tissue representation is not universally faster. Different runners prevent comparing absolute rates between ages as a controlled scaling curve.
- Checkpoints include the whole ecosystem, not a single player colony (5 and 6 player cells respectively before import). Images show deliberately different representations; not a pixel-equivalence comparison across architectures.
- Artifacts: [age 49](https://github.com/MatteoAq/MORPHOTAXIS/actions/runs/49130613953/artifacts/16682744047), [age 169](https://github.com/MatteoAq/MORPHOTAXIS/actions/runs/49130613953/artifacts/16683590200). These contain original screenshots, per-run JSON and raw logs; Actions artifacts have limited retention.

### Cumulative renderer comparison

Source: [Actions run 49129291121](https://github.com/MatteoAq/MORPHOTAXIS/actions/runs/49129291121), original experimental renderer d1a39ee169444dc8d53b381fa5a839b6694815d7 versus final renderer on d92d12d9f36d5b410030da383bf09781970fc37e. Natural world grown after transition; not the paired cellular experiment above.

| Active tissues | Scenario | Before FPS | After FPS | Change |
|---:|---|---:|---:|---:|
| 125 | natural, 120 s | 46.9285 | 47.0595 | +0.28% |
| 191 | natural, 240 s | 36.7738 | 38.5188 | +4.75% |
| 305 | natural, 480 s | 30.7364 | 31.6178 | +2.87% |
| 191 | pan, zoom .53 | 37.9619 | 39.4126 | +3.82% |
| 191 | pan, zoom .9 | 29.3029 | 29.1845 | -0.40% |

Real-time simulation maintained in every measured scenario. P95 frame interval around 33.4 ms for early/medium overview, 50 ms for mature overview and closer camera. The 480-second world contained 33 player tissues and 305 living tissues overall. The shared geometry change reduced measured geometry calls from 9359 to 3056; exact 16-frame browser parity verified independently of the cache-policy change. Singleton contour bounds verified in 1200 cases. Four-frame adaptive burst retained, with no established standalone FPS gain. Rejected experiments (secondary anatomy reduction, ImageBitmap, separate layer, cropped composite, opaque canvas, flow-aware retention, sparse row scan) were not integrated into the renderer.

[Full playable build and cumulative audit](https://github.com/MatteoAq/MORPHOTAXIS/actions/runs/49129291121/artifacts/16682791763). JavaScript regression suite passed, including natural transition, growth, ecology, conservation, organ differentiation, predation, contour and transport tests.

## Conclusion

The experimental multi-scale approach provides a measured full-frame advantage at the larger matched checkpoint while retaining procedural vector representation and conserving initial mass/energy. Cumulative rendering improvements are modest. It is not a guaranteed 60-FPS solution, a proof of equivalent long-term ecological trajectories, a guarantee on target hardware, or a full-game release. Keep experimental branch separate from stable 0.9.8.

### Current living ecology and rejected raster backends

- [Continuous playthrough, corrected handoff](https://github.com/MatteoAq/MORPHOTAXIS/actions/runs/49249181794): baseline policy, natural 600-second tissue progression, 22 player tissues, mass 1540.4899747516022, energy 1838.8710412584624, 600 active tissues overall. 18.29 FPS at this checkpoint on this runner. The three policies all completed, with no page errors. Numerical trajectory agreement between Node and Chromium was verified through the first tissue minute, not the whole ten minutes ([130-checkpoint replay](https://github.com/MatteoAq/MORPHOTAXIS/actions/runs/49249151737)).
- [Direct versus adaptive retained layer](https://github.com/MatteoAq/MORPHOTAXIS/actions/runs/49191221285), paired ABBA on an earlier rupture-enabled ecology: 15.9735 versus 16.0341 FPS, +0.3793%, identical starting state hashes. No demonstrated advantage; keep adaptive retention.
- Local Chromium 1440 × 900, verified fixture from [run 49250503742](https://github.com/MatteoAq/MORPHOTAXIS/actions/runs/49250503742), 387 active tissues: resolution ratio 1 versus 0.8, ABBA, 8 frames/trial, discard first two. Each frame advances 3 simulation steps and forces raster completion with one pixel read. Render only: 30.6167 versus 31.5083 ms. No basis to sacrifice image resolution.
- Same local fixture, tissue rendering only, normal and inspection modes: transfer from an OffscreenCanvas worker to an ordinary Canvas 2D context produces exactly identical 1,296,000 pixels in each of two initial comparisons. ABBA, 14 frames per trial, first two discarded, three simulation steps per frame, force readback in both paths. Main thread draws before advancing; worker receives a structured-cloned snapshot and draws while main advances. Mean combined frame and simulation cost 30.9958 ms main versus 32.7708 ms worker. Final mass, energy, represented count and active count identical. This is a synchronous diagnostic, not full-game displayed FPS or an assessment of input latency. Do not adopt worker transport on this evidence.
- Local API timing on 12 frames confirms the cost is not primarily JavaScript gradient creation (2525 calls, 3.3 ms total) or immediate fill submission (4631 calls, 13.8 ms total); drawImage consumed 128.6 ms and forced readback 169.5 ms. Deferred raster work means API times cannot be treated as isolated cost of the named call.

All production graphics remain unchanged by the last two experiments. The verified game artifact is from 0726741dd70017b57f209bfcacd84db1dda0ba5a. The baseline viability issue on seed 43 is substantially improved, but full-run trajectories remain sensitive to numerical perturbations and different strategies. No demonstrated stable 60 FPS at mature density.

- Local Chromium 1440 × 900 on the same verified 387-tissue fixture: splitting nonintersecting contour bounding boxes into independent paths was tested in ABBA order, 18 frames/trial, first three discarded, three simulation steps/frame, forced raster readback. Mean render cost 35.0233 ms original versus 36.5167 ms split (+4.26%). State totals identical; 888–2353 changed pixels out of 1,296,000 across two zoom levels (.53 and .9) and both inspection modes, maximum channel difference 11. Reject the split-path candidate; production Canvas paths remain unchanged.
- Paused rendering already skips repeated frames when the camera and state have not changed. No redundant-pause-render change is needed.
- Optional WebGL backend now accepts the same ownership outline width as Canvas (2.25 CSS pixels for player, 1.5 for other populations) and includes width in mesh cache identity. 640 stroke geometry comparisons across four zoom levels and two DPR values passed; fill geometry unchanged. Actual WebGL2 context creation was unavailable in the local headless Chromium, including a software backend attempt, so no GPU FPS or raster-parity claim. Canvas remains the default.

### Exact contact support reuse

Commit 35cd926fa188e09f957033e1d103b54fe2470a44 reuses support sums computed for feeding when resolving collision on the same pair of fixed contact shapes. No changes to axis order, collision thresholds, resources, or rendering. Local Node 22.16.0:
- Verified natural fixture from run 49255686203 (387 living tissues): exact JSON state for 180 ticks at 15-tick checkpoints, including patches, edges, food, ledgers, combat, ecology and nutrient RNG. Two ABBA timing repetitions, 60 warm-up steps and 300 timed steps per trial. Old 2.1364, 1.9512, 2.2189, 1.8905 ms/step; new 2.0154, 1.5582, 2.0066, 1.5768 ms/step. Mean reduction 12.69%.
- Synthetic 600-tissue, nine-population contact scene: exact state each tick for 120 steps in each of cached and uncached broad phases; 3657 and 3671 bites respectively. Both versions identical within each configuration, not across the two broad-phase configurations. ABBA, same warm-up and measurement lengths: old 3.6078, 2.7146 ms/step; new 2.2927, 2.3153 ms/step. Mean reduction 27.1% on this scene. Reproduce using experiments/contact-support-compare.js with the tissue-world.js from 36f4b691b3357aeda0ca6f8846521ad0408b00ae.
- This is simulation CPU time, not measured displayed frame rate. Full browser ABBA benchmark at age 480 (run 49257370310) and complete regression (run 49257313484) were started; results not yet available at recording. Raster bottleneck remains.

- Server follow-up: [paired mature browser comparison](https://github.com/MatteoAq/MORPHOTAXIS/actions/runs/49257370310) completed successfully. Exact starting state SHA-256 6aed488bebe2882f83b5649c4c53bef21136b9b22d311fee21c7c4550a133146 for all four trials. Mean 17.4685 → 17.9237 FPS (+2.6057%); simulation time per wall second .9985–1.0000. Full [regression](https://github.com/MatteoAq/MORPHOTAXIS/actions/runs/49257313484), [runtime parity](https://github.com/MatteoAq/MORPHOTAXIS/actions/runs/49257313493) and [600-second gameplay](https://github.com/MatteoAq/MORPHOTAXIS/actions/runs/49257313482) passed. The latter retains exactly the earlier baseline endpoint (22 player tissues, biomass 1540.4899747516022, energy 1838.8710412584624). Profile at age 480: simulation 2.9141 ms/step, contacts 1.3255 ms/step, tissue rendering 21.2084 ms/frame, total render 22.3084 ms/frame. CPU timings are inclusive; do not sum nested timings. The gain is modest and does not resolve mature raster cost.
