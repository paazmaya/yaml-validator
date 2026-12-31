import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const runtime = process.argv[2];

if (!['node', 'bun', 'deno'].includes(runtime)) {
  throw new Error('Pass node, bun, or deno as the runtime to probe');
}

const binary = runtime === 'deno'
  ? process.env.DENO_BINARY || 'deno'
  : runtime;

const execute = (mode, args) => {
  const runtimeArgs = runtime === 'deno'
    ? mode === 'eval'
      ? ['eval', '--allow-read', ...args]
      : ['run', '--allow-read', ...args]
    : mode === 'eval'
      ? ['--eval', ...args]
      : args;
  const result = spawnSync(binary, runtimeArgs, {
    cwd: root,
    encoding: 'utf8'
  });

  if (result.status !== 0) {
    process.stderr.write(result.stderr);
    process.stdout.write(result.stdout);
    throw new Error(`${runtime} exited with status ${result.status}`);
  }

  return result.stdout.trim();
};

execute('eval', [
  'import YamlValidator from "./dist/index.js"; const validator = new YamlValidator(); validator.validate(["tests/fixtures/valid-structure.yml"]); if (validator.report() !== 0) process.exit(1);'
]);
const version = execute('run', ['dist/cli.js', '--version']);

if (version !== '5.1.0') {
  throw new Error(`${runtime} CLI returned unexpected version ${version}`);
}

console.log(`${runtime} package API and CLI probe passed`);
