'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const runFile = promisify(execFile);
const { createCadJobService } = require('./worker-service');

const workerPath = process.env.FRIDAY_CAD_WORKER;

test('native OCCT primitives, assembly and STEP artifact roundtrip path', {
  skip: !workerPath ? 'Set FRIDAY_CAD_WORKER to the compiled native worker' : false
}, async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'friday-cad-integration-'));
  t.after(async () => fs.rm(root, { recursive: true, force: true }));

  const jobs = createCadJobService({
    workerPath: path.resolve(workerPath),
    workspaceRoot: path.join(root, 'jobs'),
    timeoutMs: 60000,
    maxConcurrent: 1
  });

  const base = {
    protocol: 'friday.cad/1',
    projectId: 'native-integration',
    revision: 1,
    units: 'mm'
  };

  const primitives = [
    { shape: 'box', widthMm: 10, depthMm: 20, heightMm: 5 },
    { shape: 'cylinder', radiusMm: 5, heightMm: 12 },
    { shape: 'plate_with_hole', widthMm: 30, depthMm: 20, heightMm: 4, holeRadiusMm: 3 },
    { shape: 'hex_bolt', acrossFlatsMm: 10, headHeightMm: 4, shaftDiameterMm: 5, shaftLengthMm: 20 },
    { shape: 'hex_nut', acrossFlatsMm: 10, heightMm: 5, boreDiameterMm: 5 },
    { shape: 'washer', outerDiameterMm: 12, innerDiameterMm: 6, thicknessMm: 1 }
  ];

  for (let index = 0; index < primitives.length; index += 1) {
    const response = await jobs.withJob({
      ...base,
      requestId: 'primitive-' + index,
      operation: 'validate_shape',
      model: primitives[index]
    }, async ({ response: result }) => result);
    assert.equal(response.status, 'passed', JSON.stringify(response));
    assert.equal(response.validation.brepValid, true);
    assert.ok(response.validation.volumeMm3 > 0);
  }

  const assembly = {
    parts: [
      { id: 'base', model: { shape: 'box', widthMm: 100, depthMm: 80, heightMm: 10 }, positionMm: [0, 0, 0] },
      { id: 'column', model: { shape: 'box', widthMm: 10, depthMm: 10, heightMm: 80 }, positionMm: [20, 20, 10] },
      { id: 'bolt', model: { shape: 'hex_bolt', acrossFlatsMm: 8, headHeightMm: 3, shaftDiameterMm: 4, shaftLengthMm: 15 }, positionMm: [50, 20, 10] }
    ],
    joints: [
      { id: 'base-column', type: 'fixed', partA: 'base', partB: 'column', originMm: [20, 20, 10], axis: [0, 0, 1] }
    ],
    collisionCheck: false
  };

  const validation = await jobs.withJob({
    ...base,
    requestId: 'assembly-validation',
    operation: 'validate_assembly',
    model: assembly
  }, async ({ response }) => response);
  assert.equal(validation.status, 'passed', JSON.stringify(validation));
  assert.equal(validation.validation.partCount, 3);
  assert.equal(validation.validation.jointCount, 1);

  const exported = await jobs.withJob({
    ...base,
    requestId: 'assembly-export',
    operation: 'export_assembly_step_ap242',
    model: assembly
  }, async ({ response, artifacts }) => ({ response, artifacts }));
  assert.equal(exported.response.status, 'passed', JSON.stringify(exported.response));
  assert.equal(exported.artifacts.length, 1);
  assert.equal(exported.artifacts[0].kind, 'step-ap242');
  assert.ok(Buffer.isBuffer(exported.artifacts[0].bytes));
  assert.ok(exported.artifacts[0].bytes.length > 100);

  const box = await jobs.withJob({
    ...base,
    requestId: 'box-export',
    operation: 'export_step_ap242',
    model: primitives[0]
  }, async ({ response, artifacts }) => ({ response, artifacts }));
  assert.equal(box.response.status, 'passed', JSON.stringify(box.response));
  assert.equal(box.artifacts.length, 1);
  const bytes = box.artifacts[0].bytes;
  assert.match(bytes.toString('ascii', 0, 2048), /FILE_SCHEMA\(\(\s*'AP242_/);
  const stepFile = path.join(root, 'box.step');
  await fs.writeFile(stepFile, bytes);
  const smokePath = path.join(path.dirname(path.resolve(workerPath)), 'friday_occt_smoke');
  const { stdout } = await runFile(smokePath, [stepFile], { timeout: 60000 });
  assert.match(stdout, /status=passed/);
  assert.match(stdout, /solid_volume_mm3=1000\.000000/);
  assert.match(stdout, /bounding_box_mm=10x20x5/);
});
