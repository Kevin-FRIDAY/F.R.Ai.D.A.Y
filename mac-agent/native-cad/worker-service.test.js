'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createCadJobService } = require('./worker-service');

function request(operation = 'validate_shape') {
  return {
    protocol: 'friday.cad/1',
    requestId: 'service-test-01',
    projectId: 'press-demo',
    revision: 1,
    operation,
    units: 'mm',
    model: operation.includes('assembly')
      ? { parts: [{ id: 'base', model: { shape: 'box', widthMm: 10, depthMm: 20, heightMm: 5 }, positionMm: [0, 0, 0] }] }
      : { shape: 'box', widthMm: 10, depthMm: 20, heightMm: 5 }
  };
}
async function tempRoot() {
  return fs.mkdtemp(path.join(os.tmpdir(), 'friday-cad-service-test-'));
}
function service(workspaceRoot, runWorker, extra = {}) {
  return createCadJobService({
    workerPath: '/trusted/friday_cad_worker',
    workspaceRoot,
    runWorker,
    ...extra
  });
}

test('creates a private per-job workspace and removes it after callback', async () => {
  const parent = await tempRoot();
  const root = path.join(parent, 'jobs');
  const svc = service(root, async () => ({ status: 'passed', protocol: 'friday.cad/1', requestId: 'service-test-01' }));
  let jobPath;
  const result = await svc.withJob(request(), async ({ jobId, artifacts }) => {
    jobPath = path.join(root, jobId);
    const stat = await fs.stat(jobPath);
    assert.equal(stat.isDirectory(), true);
    assert.equal(stat.mode & 0o777, 0o700);
    assert.deepEqual(artifacts, []);
    return 'consumed';
  });
  assert.equal(result, 'consumed');
  await assert.rejects(fs.stat(jobPath), { code: 'ENOENT' });
  await fs.rm(parent, { recursive: true, force: true });
});

test('passes STEP bytes to callback and cleans the private job directory', async () => {
  const parent = await tempRoot();
  const root = path.join(parent, 'jobs');
  const svc = service(root, async (_request, options) => {
    const fileName = 'friday_service-test-01.step';
    await fs.writeFile(path.join(options.cwd, fileName), 'ISO-10303-21;\\nEND-ISO-10303-21;');
    return { status: 'passed', protocol: 'friday.cad/1', requestId: 'service-test-01',
      artifacts: [{ kind: 'step-ap242', fileName }] };
  });
  let jobPath;
  const result = await svc.withJob(request('export_step_ap242'), async ({ artifacts, jobId }) => {
    jobPath = path.join(root, jobId);
    assert.equal(artifacts.length, 1);
    assert.equal(artifacts[0].kind, 'step-ap242');
    assert.equal(artifacts[0].fileName, 'friday_service-test-01.step');
    assert.match(artifacts[0].bytes.toString('utf8'), /ISO-10303-21/);
    return artifacts[0].bytes.length;
  });
  assert.ok(result > 0);
  await assert.rejects(fs.stat(jobPath), { code: 'ENOENT' });
  await fs.rm(parent, { recursive: true, force: true });
});

test('rejects unsafe artifact names and still cleans the workspace', async () => {
  const parent = await tempRoot();
  const root = path.join(parent, 'jobs');
  const svc = service(root, async () => ({
    status: 'passed', protocol: 'friday.cad/1', requestId: 'service-test-01',
    artifacts: [{ kind: 'step-ap242', fileName: '../../outside.step' }]
  }));
  let jobPath;
  await assert.rejects(svc.withJob(request('export_step_ap242'), async ({ jobId }) => {
    jobPath = path.join(root, jobId);
  }), /unsafe STEP artifact descriptor/);
  const items = await fs.readdir(root);
  assert.deepEqual(items, []);
  await fs.rm(parent, { recursive: true, force: true });
});

test('rejects missing and oversized STEP artifacts', async () => {
  const parent = await tempRoot();
  const root = path.join(parent, 'jobs');
  const missing = service(root, async () => ({
    status: 'passed', protocol: 'friday.cad/1', requestId: 'service-test-01',
    artifacts: [{ kind: 'step-ap242', fileName: 'friday_missing.step' }]
  }));
  await assert.rejects(missing.withJob(request('export_step_ap242'), async () => {}), /ENOENT/);

  const oversized = service(root, async (_request, options) => {
    const fileName = 'friday_service-test-01.step';
    await fs.writeFile(path.join(options.cwd, fileName), Buffer.alloc(2048, 65));
    return { status: 'passed', protocol: 'friday.cad/1', requestId: 'service-test-01',
      artifacts: [{ kind: 'step-ap242', fileName }] };
  }, { maxArtifactBytes: 1024 });
  await assert.rejects(oversized.withJob(request('export_step_ap242'), async () => {}), /size is outside/);
  assert.deepEqual(await fs.readdir(root), []);
  await fs.rm(parent, { recursive: true, force: true });
});

test('rejects a symlink workspace root', async () => {
  const parent = await tempRoot();
  const real = path.join(parent, 'real');
  const link = path.join(parent, 'link');
  await fs.mkdir(real);
  await fs.symlink(real, link, 'dir');
  const svc = service(link, async () => ({ status: 'passed' }));
  await assert.rejects(svc.withJob(request(), async () => {}), /not a symlink/);
  await fs.rm(parent, { recursive: true, force: true });
});

test('enforces configured concurrency and releases the slot', async () => {
  const parent = await tempRoot();
  const root = path.join(parent, 'jobs');
  const svc = service(root, async () => ({ status: 'passed', protocol: 'friday.cad/1', requestId: 'service-test-01' }), { maxConcurrent: 1 });
  let release;
  let enteredResolve;
  const gate = new Promise(resolve => { release = resolve; });
  const entered = new Promise(resolve => { enteredResolve = resolve; });
  const first = svc.withJob(request(), async () => { enteredResolve(); await gate; return 'first'; });
  await entered;
  await assert.rejects(svc.withJob(request(), async () => 'second'), /concurrency limit/);
  release();
  assert.equal(await first, 'first');
  assert.equal(await svc.withJob(request(), async () => 'third'), 'third');
  await fs.rm(parent, { recursive: true, force: true });
});

test('rejects invalid service paths and request callback', async () => {
  assert.throws(() => createCadJobService({ workerPath: 'relative', workspaceRoot: '/tmp/jobs' }), /absolute/);
  assert.throws(() => createCadJobService({ workerPath: '/worker', workspaceRoot: 'relative' }), /absolute/);
  const parent = await tempRoot();
  const svc = service(path.join(parent, 'jobs'), async () => ({ status: 'passed' }));
  await assert.rejects(svc.withJob(request(), null), /result callback/);
  await fs.rm(parent, { recursive: true, force: true });
});
