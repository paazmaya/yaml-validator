import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

interface CommandResult {
  code: number | null;
  stdout: string;
  stderr: string;
}

const root = process.cwd();
const cli = path.join(root, 'dist', 'cli.js');
const packageJson = JSON.parse(
  fs.readFileSync(path.join(root, 'package.json'), 'utf8')
) as { version: string; name: string };

function runCli(arguments_: string[]): Promise<CommandResult> {
  return new Promise((resolve) => {
    execFile(process.execPath, [cli, ...arguments_], (error, stdout, stderr) => {
      resolve({
        code: error && 'code' in error ? Number(error.code) : 0,
        stdout,
        stderr
      });
    });
  });
}

test('prints the package version', async () => {
  const result = await runCli(['-V']);

  assert.equal(result.code, 0);
  assert.equal(result.stdout.trim(), packageJson.version);
});

test('prints help when requested and when no files are supplied', async () => {
  const requested = await runCli(['--help']);
  const implicit = await runCli([]);

  assert.equal(requested.code, 0);
  assert.match(requested.stdout, /yaml-validator \[options\] <files>/);
  assert.equal(implicit.code, 1);
  assert.match(implicit.stderr, /File\(s\) not specified/);
  assert.match(implicit.stdout, /yaml-validator \[options\] <files>/);
});

test('rejects unknown options', async () => {
  const result = await runCli(['-g']);

  assert.equal(result.code, 1);
  assert.match(result.stderr, /Invalid option/);
  assert.match(result.stdout, /yaml-validator \[options\] <files>/);
});

test('rejects a missing file before processing later inputs', async () => {
  const result = await runCli(['not-here-1', 'appveyor.yml']);

  assert.equal(result.code, 1);
  assert.match(result.stderr, /not-here-1" does not exist/);
});

test('executes successfully for a valid file without output', async () => {
  const result = await runCli(['appveyor.yml']);

  assert.equal(result.code, 0);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr, '');
});

test('writes JSON when requested', async () => {
  const jsonFile = path.join(root, 'appveyor.json');

  fs.rmSync(jsonFile, { force: true });

  try {
    const result = await runCli(['appveyor.yml', '-w']);

    assert.equal(result.code, 0);
    assert.equal(result.stdout, '');
    assert.equal(fs.existsSync(jsonFile), true);
  }
  finally {
    fs.rmSync(jsonFile, { force: true });
  }
});

test('writes a log file when requested', async () => {
  const logFile = path.join(root, 'hoplaa.log');

  fs.rmSync(logFile, { force: true });

  try {
    const result = await runCli(['appveyor.yml', '-l', logFile]);

    assert.equal(result.code, 0);
    assert.equal(result.stdout, '');
    assert.equal(fs.existsSync(logFile), true);
  }
  finally {
    fs.rmSync(logFile, { force: true });
  }
});
