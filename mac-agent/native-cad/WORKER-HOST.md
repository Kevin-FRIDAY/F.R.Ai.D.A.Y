# Native CAD Worker Host Adapter

`worker-host.js` is a dependency-free Node.js host-side protocol adapter for the native OCCT JSONL worker.

## Security boundary
- Executable path comes only from trusted Friday server configuration and must be absolute.
- Browser requests cannot choose executables, arguments, working directories, environment variables or output paths.
- Process creation uses `spawn` with shell disabled and no arguments.
- Both STEP export operations require an absolute per-job `cwd`; the adapter refuses to export into an implicit/shared server working directory. The trusted server must create and clean up this private directory.
- Requests are allowlisted by protocol version, operation, identifiers, revision, explicit mm units, primitive type and primitive fields.
- Assembly requests are limited to 100 parts and 300 joints; IDs must be unique safe identifiers.
- Placement and joint vectors must contain exactly three finite values and be bounded to +/-100,000 mm.
- Request and response sizes are bounded; each invocation has a timeout.
- Exactly one JSON response line is accepted, with matching protocol and request ID.

The adapter exposes no network endpoint and must not be imported by browser code. Before calling it, the Friday server must perform authentication, authorization, project ownership checks and rate limits. `worker-service.js` provides private per-job workspace creation/cleanup, STEP artifact validation and an in-process concurrency cap, but it does not provide the server's authentication or project-authorization layer.

## Supported primitives
- `box`: widthMm, depthMm, heightMm.
- `cylinder`: radiusMm, heightMm.
- `plate_with_hole`: widthMm, depthMm, heightMm, holeRadiusMm.
- `hex_bolt`: acrossFlatsMm, headHeightMm, shaftDiameterMm, shaftLengthMm.
- `hex_nut`: acrossFlatsMm, heightMm, boreDiameterMm.
- `washer`: outerDiameterMm, innerDiameterMm, thicknessMm.

Bolt threads are not modelled; shanks are smooth. Nuts have a smooth bore. No thread engagement, torque, preload, material strength or fastener standard compliance is calculated.

## Multi-part assemblies and connection metadata
Use `validate_assembly` or `export_assembly_step_ap242`. Each part has a unique ID, primitive model, `positionMm: [x,y,z]` and optional `rotationDeg: [x,y,z]`. Rotation is around the part origin in X/Y/Z order, then translation.

Optional `joints` accepts up to 300 records:
- `fixed`: fixed connection metadata.
- `revolute`: rotational connection metadata; optional ordered `limitsDeg: [min,max]`.
- `slider`: linear connection metadata; optional ordered `limitsMm: [min,max]`.

Every joint requires a unique ID, two different existing part IDs, `originMm` and a non-zero `axis`. Joints are validated and returned in the response with status `connection_metadata_only_not_solved`. They do not reposition parts or solve a mechanism.

Optional `collisionCheck: true` performs a broad-phase bounding-box test followed by OCCT common-volume calculations on candidate pairs. It reports positive volumetric overlaps. It does not certify contact, clearance, tolerances, moving envelopes or whether an overlap is intentional. Use only as a preliminary interference screen.

See `examples/hydraulic-press-assembly.json` for a 16-part machine-frame sample with bolt/nut/washer geometry and joint records.

## Tests
Run with Node.js 20+: `node --test *.test.js`. The current suite has 28 tests across the host adapter, job service and mesh converter, and passed on Node.js 22 in the development container. Tests exercise host-side schema/protocol validation with a mocked child process; they do not prove native OCCT compilation, boolean-kernel behavior, collision screening or STEP output.

## Current limitations
- The native worker has not been compiled or run against OCCT on the target Mac.
- STEP AP242 export has not been verified by import/readback. It exports a geometric compound; component naming and assembly semantics are not yet preserved as named XDE components.
- There is no feature tree, parametric constraint solver, true thread geometry, thread engagement, tolerance/clearance calculation, kinematic solver or certified collision analysis.
- `worker-service.js` provides private job directories, artifact checks, cleanup and a bounded in-process concurrency cap. The Friday server endpoint, authentication/authorization, project ownership/rate limiting and production sandbox/process isolation remain unimplemented.
- No FEM/CFD, structural safety checks, standards assessment or engineering signoff is provided.


## Private job service
`worker-service.js` is the server-side wrapper around `worker-host.js`. It creates a private directory per request, enforces an absolute trusted worker path, limits concurrent jobs, validates exported STEP files, gives the caller file bytes inside a callback and removes the job directory after the callback returns. It must only be instantiated from trusted server configuration. The server still owns user authentication, authorization, project access checks, rate limiting, persistence and delivery.
