#!/usr/bin/env node

/**
 * yaml-validator
 * https://github.com/paazmaya/yaml-validator
 *
 * Copyright (c) Juga Paazmaya <paazmaya@yahoo.com> (https://paazmaya.fi)
 * Licensed under the MIT license.
 */

import fs from 'node:fs';
import path from 'node:path';

import optionator from 'optionator';

import YamlValidator from './index.js';
import type { YamlValidatorOptions } from './index.js';

interface PackageMetadata {
  name: string;
  version: string;
}

const packageFile = new URL('../package.json', import.meta.url);
const packageContents = JSON.parse(fs.readFileSync(packageFile, 'utf8')) as unknown;

if (!isPackageMetadata(packageContents)) {
  throw new TypeError('Invalid package metadata');
}

const pkg = packageContents;
const optsParser = optionator({
  prepend: `${pkg.name} [options] <files>`,
  append: `Version ${pkg.version}`,
  options: [
    {
      option: 'help',
      alias: 'h',
      type: 'Boolean',
      description: 'Help and usage instructions'
    },
    {
      option: 'version',
      alias: 'V',
      type: 'Boolean',
      description: 'Version number',
      example: '-V'
    },
    {
      option: 'write-json',
      alias: 'w',
      type: 'Boolean',
      description: 'Write the contents of the Yaml file to a JSON file next to it'
    },
    {
      option: 'log-file',
      alias: 'l',
      type: 'String',
      description: 'Log file where errors are written'
    }
  ]
});

let opts;

try {
  opts = optsParser.parse(process.argv);
}
catch (error: unknown) {
  console.error(error instanceof Error ? error.message : String(error));
  console.log(optsParser.generateHelp());
  process.exit(1);
}

if (opts.version) {
  console.log(pkg.version);
  process.exit(0);
}

if (opts.help) {
  console.log(optsParser.generateHelp());
  process.exit(0);
}

if (opts._.length === 0) {
  console.error('File(s) not specified');
  console.log(optsParser.generateHelp());
  process.exit(1);
}

const resolveFilepath = (input: string): string => {
  const output = path.resolve(input);

  try {
    if (!fs.statSync(output).isFile()) {
      throw new Error('The input is not a file');
    }
  }
  catch {
    console.error(`The file "${output}" does not exist`);
    process.exit(1);
  }

  return output;
};

const files = opts._.map(resolveFilepath);
const options: YamlValidatorOptions = {
  writeJson: typeof opts.writeJson === 'boolean' ? opts.writeJson : false,
  log: typeof opts.logFile === 'string' ? opts.logFile : false
};
const validator = new YamlValidator(options);

validator.validate(files);
process.exitCode = validator.report();

function isPackageMetadata(value: unknown): value is PackageMetadata {
  return typeof value === 'object' &&
    value !== null &&
    'name' in value &&
    typeof value.name === 'string' &&
    'version' in value &&
    typeof value.version === 'string';
}
