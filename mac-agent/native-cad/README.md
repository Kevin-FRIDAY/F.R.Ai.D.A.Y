# Native CAD Kernel – Open CASCADE

This directory contains:
- `friday_occt_smoke`: deterministic B-Rep creation, STEP write/read roundtrip, volume and bounding-box checks.
- `friday_cad_worker`: bounded JSONL worker for primitive validation, placed multi-part compounds and STEP AP242 export.
- `examples/hydraulic-press-assembly.json`: sample machine frame with columns, table, ram, fasteners and connection metadata.

Latest local results and remaining work are recorded in [MACOS-TESTBERICHT.md](MACOS-TESTBERICHT.md).

## Requirements and Mac build

- macOS with Xcode Command Line Tools
- CMake 3.20+
- Open CASCADE installed for the same CPU architecture as the compiler
- nlohmann-json 3.10+
- C++17 compiler

Check the Mac first:

```bash
uname -m
xcode-select -p
clang++ --version
cmake --version
brew info opencascade
```

If compatible Homebrew formulae are available:

```bash
brew install cmake opencascade nlohmann-json
```

Do not mix arm64 and x86_64 libraries. If Homebrew does not provide a compatible OCCT build, follow the official OCCT source/build instructions.

Build and smoke test from this directory:

```bash
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build --parallel
cd build
./friday_occt_smoke
```

The smoke test writes its STEP file inside the build directory. The native worker binary is `build/friday_cad_worker`.

## Worker protocol

The worker reads one JSON line from stdin and writes one JSON response line to stdout. Protocol: `friday.cad/1`, units: `mm`. Both STEP import and export units are explicitly set to millimetres and the STEP schema is set to AP242DIS before the STEP model is created. Run every STEP export in a private host-created job directory. The Node host adapter rejects STEP export unless `cwd` is a trusted absolute per-job directory. Never accept executable paths, working directories or output paths from a browser request.

Single-part operations:
- `validate_shape`
- `export_step_ap242`

Supported primitives:
- `box`: widthMm, depthMm, heightMm.
- `cylinder`: radiusMm, heightMm.
- `plate_with_hole`: widthMm, depthMm, heightMm, holeRadiusMm.
- `hex_bolt`: acrossFlatsMm, headHeightMm, shaftDiameterMm, shaftLengthMm.
- `hex_nut`: acrossFlatsMm, heightMm, boreDiameterMm.
- `washer`: outerDiameterMm, innerDiameterMm, thicknessMm.

Fastener geometry is simplified: bolt shanks have no helical thread, nuts have a smooth bore, and no thread engagement, preload, grade, torque or strength calculation is made.

Assembly operations:
- `validate_assembly`
- `export_assembly_step_ap242`

An assembly contains 1–100 parts. Each part has a unique safe ID, primitive model, required `positionMm: [x,y,z]`, and optional `rotationDeg: [x,y,z]`. Rotations are about the part origin in X/Y/Z order; translation follows. Values are finite and bounded. Each B-Rep is created, placed and validated before being added to an OCCT compound.

Optional `joints` is an array of up to 300 connection records. Supported types are `fixed`, `revolute` and `slider`. Each joint references two different existing part IDs and has an origin and non-zero axis. Revolute joints may include ordered `limitsDeg`; slider joints may include ordered `limitsMm`. These records are validated and reported as connection metadata only: they do not solve kinematics, move parts, impose constraints or create mating geometry.

Optional `collisionCheck: true` runs an OCCT solid-common intersection check after a bounding-box broad phase. It reports pairs with positive volumetric overlap. It is an interference *screen*, not a complete collision or clearance analysis: surface contact, tolerances, threads, motion envelopes and intended fastener penetrations are not classified. It can be computationally expensive; leave it off for large assemblies unless needed.

Example: `examples/hydraulic-press-assembly.json` contains a sample press frame, six simplified fastener components, fixed/slider joints and a request that leaves collision screening disabled.

## Validation status and limits

The host adapter tests use mocked child processes. They are not native geometry tests. The current host-side suite has 28 tests and has passed with Node.js 22 in the development container. The C++ worker must still be built and exercised on the target Mac; until then, OCCT API/build compatibility, boolean operations, collision screening and STEP output remain unverified.

Assemblies are compounds of placed primitive solids, not full parametric CAD assemblies. There is no feature history, constraint solver, true thread geometry, named STEP component metadata, PMI, drawings, FEM/CFD solver, material strength calculation, fatigue analysis or safety certification. This does not produce construction-ready or manufacturing-approved designs. `worker-service.js` now provides private per-job workspace creation, restrictive directory permissions, STEP artifact path/type/size validation, cleanup and an in-process concurrency cap. It is not yet called by a Friday server endpoint. Authentication/authorization, project ownership, rate limits, production sandboxing and process isolation remain unimplemented.


## Export from the workshop UI

The hydraulic press CAD panel adds **NATIVER OCCT-AUFTRAG JSON**. It converts the current 16 named mesh records (23 placed instances) into a `friday.cad/1` assembly request using only simple boxes and smooth cylinders. It is an envelope approximation: holes, detailed contours, welds, guards and exact mesh surfaces are not reconstructed. The button downloads a request file; it does not start the native worker or connect to Friday's server.

The host test suite includes a test that loads this example JSON and validates it against the host request contract. The Node test suite is executed with `node --test *.test.js`; the current 28 tests passed with Node.js 22 in the development container. This does not substitute for the native OCCT build or browser-to-worker integration.


The UI request conversion is isolated in `press-mesh-converter.js` and covered by `press-mesh-converter.test.js`. It expands the current mesh part records into bounded box/cylinder primitives and verifies the 23-instance hydraulic press conversion. Run all native-CAD host-side tests with `node --test *.test.js` from this directory.


## STEP export isolation
- `runCadWorker()` requires an absolute `workerPath` for every operation.
- Both `export_step_ap242` and `export_assembly_step_ap242` additionally require an absolute per-job `cwd`; this prevents the native worker from writing STEP output into the Friday server's general working directory.
- The service that calls this adapter must create a unique private directory, set restrictive permissions, enforce quotas/timeouts, and clean it up after the caller has collected the output. The current contribution does not yet provide the Friday HTTP/service endpoint or that lifecycle manager.


## Host-side job service
`worker-service.js` wraps the worker adapter for a trusted Node.js server:
- creates a unique private job directory below a configured absolute workspace root (rejects a symlink root);
- passes only the server-configured absolute worker path and generated job directory to the process adapter;
- validates STEP artifact basename, regular-file status, resolved path and size before exposing file bytes to the caller;
- passes artifact bytes to a callback and removes the private job directory in a `finally` block;
- enforces a configurable in-process concurrency cap (1–8 jobs).

Example integration pattern (the caller must still authenticate/authorize the user and project):

```js
const { createCadJobService } = require('./worker-service');
const cadJobs = createCadJobService({
  workerPath: '/trusted/bin/friday_cad_worker',
  workspaceRoot: '/private/friday-cad-jobs',
  maxConcurrent: 1
});

const result = await cadJobs.withJob(validatedRequest, async ({ response, artifacts }) => {
  // Persist/stream the returned Buffer before this callback finishes.
  return { response, fileName: artifacts[0]?.fileName ?? null };
});
```


## CAD-Job-Service-Erweiterung
- `native-cad/worker-service.js` erstellt private pro-Job-Verzeichnisse mit Modus 0700, prüft den konfigurierten Workspace gegen Symlinks und begrenzt die Parallelität auf maximal acht Jobs.
- STEP-Ausgaben werden nur als reguläre Dateien mit sicherem Dateinamen und innerhalb des jeweiligen Job-Verzeichnisses akzeptiert; die Größe ist konfigurierbar begrenzt. Die Datei-Bytes werden dem Callback übergeben; das temporäre Verzeichnis wird anschließend auch bei Fehlern aufgeräumt.
- `worker-service.test.js`: sieben Tests für Verzeichnisrechte, Export-Bytes, Path-Traversal, fehlende/zu große Artefakte, Symlink-Ablehnung, Concurrency und Fehlerpfade.
- Gesamt-Node-Testlauf über drei Testdateien: **28/28 bestanden** mit Node.js 22.
- Noch keine Friday-HTTP-Route, Benutzer-/Projekt-Autorisierung, Rate-Limits, dauerhafte Artefaktablage oder OS-Sandbox. Diese Integration bleibt Aufgabe des Friday-Servers.


## Reproducible macOS verification

From this directory, run:

```bash
chmod +x verify-macos.sh
./verify-macos.sh
```

The script does not install or modify Homebrew packages automatically. If dependencies are missing, install them once with:

```bash
brew install cmake opencascade nlohmann-json
```

It configures and compiles both C++ targets, runs the CTest STEP write/read roundtrip smoke test, runs the host-side Node.js tests, and then runs `native-worker.integration.test.js` against the compiled executable. The integration test validates all six supported primitives, a placed multi-part assembly with joint metadata, and a real STEP AP242 artifact produced inside a private per-job workspace. A successful script run on the target Mac is the acceptance evidence required before calling the native CAD worker ready.

The script checks the Mac's active architecture and uses Homebrew's installed OCCT and nlohmann-json prefixes. Keep Homebrew, compiler and libraries on the same architecture (arm64 or x86_64). It does not configure Friday's production server and does not install the module into Friday.
