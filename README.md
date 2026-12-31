# yaml-validator

> Validate Yaml files and enforce a given structure

[![Ubuntu Build Status](https://paazmaya.semaphoreci.com/badges/yaml-validator/branches/main.svg)](https://paazmaya.semaphoreci.com/projects/yaml-validator)
[![Windows build status](https://ci.appveyor.com/api/projects/status/rxt9kv7geq8vyny7/branch/main?svg=true)](https://ci.appveyor.com/project/paazmaya/yaml-validator)
[![code coverage](https://codecov.io/gh/paazmaya/yaml-validator/branch/main/graph/badge.svg)](https://codecov.io/gh/paazmaya/yaml-validator)
[![Code Smells](https://sonarcloud.io/api/project_badges/measure?project=paazmaya_yaml-validator&metric=code_smells)](https://sonarcloud.io/dashboard?id=paazmaya_yaml-validator)

[Yaml](https://yaml.org/) files are parsed via [`js-yaml`](https://github.com/nodeca/js-yaml)
and the structure defined in the configuration options is enforced with explicit
recursive type guards.

## Getting Started

Please note that the minimum supported version of [Node.js](https://nodejs.org/en/) is `24.12.0`, which is [the active Long Term Support (LTS) version](https://github.com/nodejs/Release#release-schedule).

This tool can be used in two ways, either via Node.js script, or as a command line tool.
Note that when used via command line, custom structure cannot be validated.

Installation when used via Node.js script:

```sh
npm install yaml-validator --save-dev
```

Installation when used as a command line tool:

```sh
npm install --global yaml-validator
```

Usage as a part of a Node.js script:

```js
import YamlValidator from "yaml-validator";

// Default options
const options = {
  log: false,
  structure: false,
  onWarning: null,
  writeJson: false,
};

const files = ["file paths", "that exists", "somewhere", "and are Yaml files"];

const validator = new YamlValidator(options);
validator.validate(files);
validator.report();
```

Using via command line tool, the only argument would be the Yaml file which should be validated:

```sh
yaml-validator random_file.yml
```

The available options for command line use, can be seen with the help command `yaml-validator -h`, which results in output similar to:

```sh
yaml-validator [options] <files>

  -h, --help             Help and usage instructions
  -V, --version          Version number
  -w, --write-json       Write the contents of the Yaml file to a JSON file next to it
  -l, --log-file String  Log file where errors are written

Version 5.1.0
```

When used from the command line, the process exits with the number of invalid files.

## Configuration options

All options are `false` by default which disables their use.

### options.log

Type: `string`

Default value: `false`

In case the value is not `false`, the given string will be used as log file where all the
task output is written.

### options.structure

Type: `object`

Default value: `false`

The most complex style of checking validity.

### options.onWarning

Type: `function`

Default value: `null`

One of the options passed to [`load` method of `js-yaml`](https://github.com/nodeca/js-yaml#load-string---options-).

Please note that the `onWarning` callback is being used by this library and any method written for it,
will be run after the one implemented in this library.
The callback get called with two parameters, of which the first is the error in question,
while the second is the file path of the given Yaml file.

### options.writeJson

Type: `boolean`

Default: `false`

Write the given Yaml file as pretty printed JSON in the same path, just by changing the file extension to `json`.

Please note that any existing JSON files will be cruelly overwritten.

## TypeScript support

`YamlValidator` is written in strict TypeScript and ships declarations and
source maps with the compiled ESM in `dist`. No separate `@types` package is
needed.

The package entry point and types target `dist/index.js` and `dist/index.d.ts`.
To verify the production output locally:

```sh
npm run typecheck
npm run build
node dist/cli.js --version
```

## Examples

### Structure validation options

In case an array is found, all its members are assumed to have the given structure.
This can be seen in the `classRooms` property, which according to the configuration below,
should be an array, for which all items are objects, which all should have a `name` and `id`
properties, with the given types.

The `teachers` array is made of strings, thus all items in that array must be a string.

```js
const options = {
  structure: {
    school: {
      "description?": "string", //Optional, won't show in invalid array
      code: "number",
      principal: {
        name: "string",
      },
      classRooms: [
        {
          name: "string",
          id: "number",
          "location?": {
            floor: "string",
            building: "string",
          },
        },
      ],
      teachers: ["string"],
    },
  },
};
```

### Warning callback in Yaml parsing options

Using the `options.onWarning` callback, the possible parsing errors can be retrieved.

```js
const options = {
  onWarning: function (error, filepath) {
    console.log(filepath + " has error: " + error);
  },
};
```

### Write a JSON file option

It is possible to use the `options.writeJson` to have all the files processed,
to be saved in JSON format, in the same file path as the original Yaml files.

```js
const options = {
  writeJson: true,
};
```

## Contributing

["A Beginner's Guide to Open Source: The Best Advice for Making your First Contribution"](https://www.erikaheidi.com/blog/a-beginners-guide-to-open-source-the-best-advice-for-making-your-first-contribution/).

[Also there is a blog post about "45 Github Issues Dos and Don’ts"](https://davidwalsh.name/45-github-issues-dos-donts).

The project source is strict TypeScript ESM. The following commands perform the
main checks without global tooling:

```sh
npm run typecheck
npm run build
npm run lint
npm test
npm run coverage
```

Unit and CLI tests are TypeScript tests using the Node.js `node:test` runner.
They execute the source through Node.js type stripping and the emitted CLI from
`dist`. Coverage uses Node's built-in coverage support and enforces at least 99%
line coverage. After `npm run build`, `npm pack --dry-run` can be used to inspect
the published package; production packages contain only the compiled `dist`
runtime files in addition to npm's standard package metadata and documentation.
The generated `dist` directory is ignored by source control and must be rebuilt
before an explicit package operation with `npm run build`. The npm allowlist
and `.npmignore` ensure that built files are included in the tarball while
source and test files remain excluded.

The emitted API and CLI are release-tested on Node.js 24.12+, Bun 1.4.5+,
and Deno 2.9.10+. Run the local matrix with `npm run probe:runtimes`.
Deno probes require read permission for package metadata and input YAML files.

## Releasing

The repository configuration uses `ignore-scripts=true`, so install and publish
lifecycle scripts are disabled. Before publishing:

1. Update the package version and this changelog.
2. Run `npm ci --ignore-scripts`, `npm run typecheck`, `npm run lint`,
   `npm test`, `npm run coverage`, and `npm run probe:runtimes`.
3. Run `npm run build` explicitly, then create a tarball with
   `npm pack --pack-destination <temporary-directory>`.
4. Inspect the tarball and verify that `dist/index.js`, `dist/index.d.ts`, and
   the executable `dist/cli.js` are present.
5. Publish from that verified state with `npm publish --ignore-scripts`.

`prepack` is available as a safeguard only when lifecycle scripts are explicitly
enabled. With this repository's npm configuration, do not rely on it to build
the release artifact.

## Version History

[Changes happening across different versions and upcoming changes are tracked in the `CHANGELOG.md` file.](CHANGELOG.md)

## License

Copyright (c) [Juga Paazmaya](https://paazmaya.fi) <paazmaya@yahoo.com>

Licensed under [the MIT license](LICENSE).
