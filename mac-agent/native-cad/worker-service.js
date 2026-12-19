'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { runCadWorker, assertRequest } = require('./worker-host');

const STEP_OPERATIONS = new Set(['export_step_ap242', 'export_assembly_step_ap242']);
const DEFAULT_MAX_ARTIFACT_BYTES = 64 * 1024 * 1024;

function isInside(parent, candidate) {
  return candidate.startsWith(parent + path.sep);
}

function createCadJobService(options = {}) {
  const workerPath = options.workerPath;
  const workspaceRoot = options.workspaceRoot;
  const maxConcurrent = options.maxConcurrent ?? 1;
  const maxArtifactBytes = options.maxArtifactBytes ?? DEFAULT_MAX_ARTIFACT_BYTES;
  const timeoutMs = options.timeoutMs ?? 30000;
  const runWorker = options.runWorker ?? runCadWorker;
  let activeJobs = 0;

  if (typeof workerPath !== 'string' || !path.isAbsolute(workerPath)) {
    throw new Error('workerPath must be an absolute trusted server configuration path');
  }
  if (typeof workspaceRoot !== 'string' || !path.isAbsolute(workspaceRoot)) {
    throw new Error('workspaceRoot must be an absolute trusted server configuration path');
  }
  if (!Number.isSafeInteger(maxConcurrent) || maxConcurrent < 1 || maxConcurrent > 8) {
    throw new Error('maxConcurrent must be an integer between 1 and 8');
  }
  if (!Number.isSafeInteger(maxArtifactBytes) || maxArtifactBytes < 1024 || maxArtifactBytes > 512 * 1024 * 1024) {
    throw new Error('maxArtifactBytes must be between 1024 bytes and 512 MiB');
  }
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 300000) {
    throw new Error('timeoutMs must be between 1000 and 300000');
  }

  async function ensureWorkspace() {
    await fs.mkdir(workspaceRoot, { recursive: true, mode: 0o700 });
    const stat = await fs.lstat(workspaceRoot);
    if (!stat.isDirectory() || stat.isSymbolicLink()) {
      throw new Error('workspaceRoot must be a real directory, not a symlink');
    }
    await fs.chmod(workspaceRoot, 0o700);
    const realRoot = await fs.realpath(workspaceRoot);
    return realRoot;
  }

  async function readStepArtifacts(response, jobDir) {
    if (!Array.isArray(response.artifacts) || response.artifacts.length !== 1) {
      throw new Error('STEP export must return exactly one artifact descriptor');
    }
    const descriptor = response.artifacts[0];
    if (!descriptor || descriptor.kind !== 'step-ap242' ||
        typeof descriptor.fileName !== 'string' ||
        !/^friday_[A-Za-z0-9._-]{1,128}\.step$/i.test(descriptor.fileName)) {
      throw new Error('Native worker returned an unsafe STEP artifact descriptor');
    }

    const candidate = path.join(jobDir, descriptor.fileName);
    const stat = await fs.lstat(candidate);
    if (!stat.isFile() || stat.isSymbolicLink()) {
      throw new Error('STEP artifact must be a regular file inside its private job directory');
    }
    const realCandidate = await fs.realpath(candidate);
    if (!isInside(jobDir, realCandidate)) {
      throw new Error('STEP artifact escaped its private job directory');
    }
    if (stat.size < 1 || stat.size > maxArtifactBytes) {
      throw new Error('STEP artifact size is outside configured limits');
    }
    const bytes = await fs.readFile(realCandidate);
    return [{ kind: 'step-ap242', fileName: descriptor.fileName, bytes }];
  }

  async function withJob(request, consume) {
    if (typeof consume !== 'function') {
      throw new TypeError('withJob requires a result callback');
    }
    assertRequest(request);
    if (activeJobs >= maxConcurrent) {
      throw new Error('Native CAD worker concurrency limit reached');
    }
    activeJobs += 1;
    let jobDir;
    try {
      const realRoot = await ensureWorkspace();
      jobDir = await fs.mkdtemp(path.join(realRoot, 'friday-cad-job-'));
      await fs.chmod(jobDir, 0o700);
      const realJobDir = await fs.realpath(jobDir);
      if (!isInside(realRoot, realJobDir)) {
        throw new Error('Private CAD job directory is outside configured workspace root');
      }

      const response = await runWorker(request, {
        workerPath,
        cwd: realJobDir,
        timeoutMs,
        maxRequestBytes: options.maxRequestBytes,
        maxResponseBytes: options.maxResponseBytes,
        env: options.env
      });

      let artifacts = [];
      if (STEP_OPERATIONS.has(request.operation) && response.status === 'passed') {
        artifacts = await readStepArtifacts(response, realJobDir);
      }
      return await consume({ response, artifacts, jobId: path.basename(realJobDir) });
    } finally {
      try {
        if (jobDir) await fs.rm(jobDir, { recursive: true, force: true });
      } finally {
        activeJobs -= 1;
      }
    }
  }

  return Object.freeze({ withJob });
}

module.exports = { createCadJobService };
