import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import Validator from '../src/index.ts';
import type { Structure, WarningHandler } from '../src/index.ts';

test('exports the default class with its original shape', () => {
  assert.equal(typeof Validator, 'function');
  assert.equal(Validator.length, 1);

  const validator = new Validator();

  for (const method of [
    'errored',
    'validateStructure',
    'loadFile',
    'checkFile',
    'validate',
    'report'
  ] as const) {
    assert.equal(typeof validator[method], 'function');
  }
});

test('uses the documented default options', () => {
  const validator = new Validator();

  validator.validate([]);

  assert.equal(validator.inValidFilesCount, 0);
  assert.deepEqual(validator.logs, []);
  assert.deepEqual(validator.nonValidPaths, []);
  assert.deepEqual(validator.options, {
    log: false,
    structure: false,
    onWarning: null,
    writeJson: false
  });
});

test('rejects empty and missing files', () => {
  const empty = new Validator();

  empty.validate(['tests/fixtures/empty.yml']);
  assert.equal(empty.logs.length, 1);
  assert.equal(empty.inValidFilesCount, 1);
  assert.equal(empty.checkFile('tests/fixtures/empty.yml'), 1);

  const missing = new Validator();

  missing.validate([
    'appveyur.yml',
    './appveyur.yml',
    '/var/www/sample.yml'
  ]);
  assert.equal(missing.logs.length, 3);
  assert.equal(missing.inValidFilesCount, 3);
});

test('rejects YAML parser errors and reports their line', () => {
  const warnings: Array<[Error | string, string]> = [];
  const onWarning: WarningHandler = (warning, filepath) => {
    warnings.push([warning, filepath]);
  };
  const validator = new Validator({ onWarning });

  validator.validate(['tests/fixtures/invalid.yml']);

  assert.equal(validator.inValidFilesCount, 1);
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0]?.[1], 'tests/fixtures/invalid.yml');
  assert.match(String(warnings[0]?.[0]), /invalid\.yml:4/);
  assert.match(String(warnings[0]?.[0]), /bad indentation/);
});

test('handles parser failures without a line marker', () => {
  const warnings: Array<[Error | string, string]> = [];
  class ThrowingValidator extends Validator {
    protected override parseData(): unknown {
      throw new Error('parser failed');
    }
  }

  const validator = new ThrowingValidator({
    onWarning: (warning, filepath) => {
      warnings.push([warning, filepath]);
    }
  });

  assert.equal(validator.loadData('fixture.yml', 'data'), null);
  assert.deepEqual(warnings, [[
    'Failed to load the Yaml file "fixture.yml:unknown"\nparser failed',
    'fixture.yml'
  ]]);
});

test('handles warnings from valid YAML and empty YAML', () => {
  const warnings: Array<[Error | string, string]> = [];
  class UndefinedValidator extends Validator {
    protected override parseData(): unknown {
      return undefined;
    }
  }

  const validator = new Validator({
    onWarning: (warning, filepath) => {
      warnings.push([warning, filepath]);
    }
  });
  const emptyDocumentValidator = new UndefinedValidator({
    onWarning: (warning, filepath) => {
      warnings.push([warning, filepath]);
    }
  });

  assert.equal(validator.loadData('warning.yml', '---\nfalse'), false);
  assert.equal(validator.loadData('empty.yml', ''), null);
  assert.equal(emptyDocumentValidator.loadData('comment.yml', 'document'), null);
  assert.deepEqual(warnings, [
    ['File is empty', 'empty.yml'],
    ['File is empty', 'comment.yml']
  ]);
});

test('reports read errors other than missing files', () => {
  const originalRead = fs.readFileSync;
  const validator = new Validator();

  fs.readFileSync = (() => {
    throw new Error('read failed');
  }) as typeof fs.readFileSync;

  try {
    assert.equal(validator.loadFile('fixture.yml'), null);
    assert.deepEqual(validator.logs, ['fixture.yml > read failed']);
  }
  finally {
    fs.readFileSync = originalRead;
  }
});

test('reports validation and file counts', () => {
  const valid = new Validator();

  valid.validate(['tests/fixtures/valid-structure.yml']);
  assert.equal(valid.report(), 0);
  assert.deepEqual(valid.logs, ['Total of 0 structure validation error(s)']);

  const invalid = new Validator();

  invalid.validate(['appveyur.yml']);
  assert.equal(invalid.report(), 1);
  assert.deepEqual(invalid.logs, [
    'appveyur.yml > No such file or directory',
    'Yaml format related errors in 1 files',
    'Total of 0 structure validation error(s)'
  ]);
});

const validStructure: Structure = {
  environment: {
    matrix: [{ nodejs_version: 'string' }]
  },
  version: 'string',
  init: ['string'],
  clone_depth: 'number',
  matrix: {
    fast_finish: 'boolean'
  },
  cache: ['string'],
  install: [
    { ps: 'string' },
    'string'
  ],
  test_script: ['string'],
  build: 'string'
};

test('validates complete and invalid structures', () => {
  const valid = new Validator({ structure: validStructure });

  valid.validate(['tests/fixtures/valid-structure.yml']);
  assert.equal(valid.inValidFilesCount, 0);

  const invalid = new Validator({
    structure: {
      ...validStructure,
      matrix: {
        fast_finish: 'number'
      },
      notUsedKey: []
    }
  });

  invalid.validate(['tests/fixtures/valid-structure.yml']);
  assert.equal(invalid.inValidFilesCount, 1);
  assert.deepEqual(invalid.nonValidPaths, ['matrix.fast_finish', 'notUsedKey']);
});

test('validates optional fields only when they are present', () => {
  const structure: Structure = {
    environment: validStructure.environment!,
    init: ['string'],
    'version?': 'string',
    clone_depth: 'number',
    matrix: {
      fast_finish: 'boolean',
      'option field?': 'string'
    },
    'cache?': ['string'],
    'install?': [
      { ps: 'string', 'ps2?': 'string' },
      'string'
    ],
    test_script: ['string'],
    'build?': 'string',
    'optionalKey?': ['string'],
    'optionalField?': 'string',
    'optionalProperty?': {
      'field1?': 'string'
    }
  };
  const validator = new Validator({ structure });

  validator.validate(['tests/fixtures/valid-structure.yml']);
  assert.equal(validator.inValidFilesCount, 0);

  const optionalPresent = new Validator({
    structure: {
      'optionalProperty?': {
        field: 'string'
      }
    }
  });
  assert.deepEqual(optionalPresent.validateStructure(
    { optionalProperty: {} },
    optionalPresent.options.structure as Structure
  ), ['optionalProperty.field']);
});

test('reports the structure failure from the API fixture', () => {
  const structure: Structure = {
    globals: {
      consumer: [{ event: 'string' }],
      producer: [{ event: 'string' }]
    },
    apps: [{
      name: 'string',
      consumer: [{ event: 'string' }],
      producer: [{ event: 'string' }]
    }],
    definitions: [{
      event: 'string',
      name: 'string',
      description: 'string',
      'payload?': [{ name: 'string', type: 'string' }]
    }]
  };
  const validator = new Validator({ structure });

  validator.validate(['tests/fixtures/api.yml']);
  assert.equal(validator.inValidFilesCount, 1);
  assert.deepEqual(validator.nonValidPaths, ['apps[0].producer']);
});

test('supports the type names formerly supplied by check-type', () => {
  const validator = new Validator();
  const values: Array<[string, unknown]> = [
    ['arguments', (function argumentsObject() {
      return arguments;
    })()],
    ['array', []],
    ['boolean', true],
    ['date', new Date()],
    ['element', { nodeType: 1 }],
    ['empty', []],
    ['finite', 1],
    ['function', () => undefined],
    ['nan', Number.NaN],
    ['null', null],
    ['number', 2],
    ['object', {}],
    ['regexp', /yaml/u],
    ['string', 'yaml']
  ];

  for (const [type, value] of values) {
    assert.deepEqual(validator.validateStructure({ value }, { value: type }), [], type);
  }

  assert.deepEqual(
    validator.validateStructure([undefined], ['undefined']),
    []
  );
  assert.deepEqual(
    validator.validateStructure(
      { nullish: null, numeric: 1 },
      { nullish: 'empty', numeric: 'empty' }
    ),
    []
  );
  assert.deepEqual(
    validator.validateStructure({ values: [1] }, { values: [] }),
    []
  );
  assert.deepEqual(
    validator.validateStructure([undefined], ['empty']),
    []
  );
  assert.deepEqual(validator.validateStructure(
    { nested: { value: '' }, nullish: 2 },
    { nested: 'empty', nullish: 'empty' }
  ), ['nested']);
  assert.throws(
    () => validator.validateStructure({ value: 'x' }, { value: 'unsupported' }),
    /Unsupported type/
  );
});

test('guards malformed public inputs', () => {
  const validator = new Validator();

  assert.throws(() => validator.validate(null as unknown as string[]), /array of strings/);
  assert.throws(() => validator.validate([42] as unknown as string[]), /array of strings/);
  assert.throws(
    () => validator.validateStructure({}, null as unknown as Structure),
    /Structure must/
  );
  assert.throws(
    () => validator.validateStructure(
      { values: ['one', 'two', 'three'] },
      { values: ['string', 'string'] }
    ),
    /Missing structure definition/
  );
  assert.throws(
    () => validator.validateStructure({}, [undefined] as unknown as Structure),
    /Missing structure definition/
  );
  assert.throws(() => validator.loadData(null as unknown as string, 'data'), /File path/);
  assert.throws(() => validator.loadData('fixture.yml', null as unknown as string), /YAML data/);
  assert.throws(() => validator.loadFile(null as unknown as string), /File path/);
});

test('writes converted JSON and reports to a log file', () => {
  const jsonFile = 'tests/fixtures/valid-structure.json';
  const logFile = 'yaml_validator.log';

  fs.rmSync(jsonFile, { force: true });
  fs.rmSync(logFile, { force: true });

  try {
    const validator = new Validator({
      writeJson: true,
      log: logFile
    });

    validator.validate(['tests/fixtures/valid-structure.yml']);
    validator.report();
    assert.equal(fs.existsSync(jsonFile), true);
    assert.equal(fs.existsSync(logFile), true);
  }
  finally {
    fs.rmSync(jsonFile, { force: true });
    fs.rmSync(logFile, { force: true });
  }
});

test('does not silently write unrepresentable JSON values', () => {
  const validator = new Validator({ writeJson: true });

  validator.loadFile = () => undefined;
  assert.throws(
    () => validator.checkFile('fixture.yml'),
    /cannot be written as JSON/
  );
});
