/**
 * yaml-validator
 * https://github.com/paazmaya/yaml-validator
 *
 * Copyright (c) Juga Paazmaya <paazmaya@yahoo.com> (https://paazmaya.fi)
 * Licensed under the MIT license.
 */

import fs from 'node:fs';

import { load } from 'js-yaml';

const FIND_LINENUMBER = /(\d+):\d+/u;
const own = Object.prototype.hasOwnProperty;

export type WarningHandler = (error: Error | string, filepath: string) => void;

export type StructureItem = string | Structure;

export interface Structure {
  [key: string]: StructureItem | StructureItem[];
}

export interface YamlValidatorOptions {
  log?: string | false;
  structure?: Structure | false;
  onWarning?: WarningHandler | null;
  writeJson?: boolean;
}

type ResolvedOptions = {
  log: string | false;
  structure: Structure | false;
  onWarning: WarningHandler | null;
  writeJson: boolean;
};

type TypeGuard = (value: unknown) => boolean;

const typeGuards: Record<string, TypeGuard> = {
  arguments: (value) => Object.prototype.toString.call(value) === '[object Arguments]',
  array: Array.isArray,
  boolean: (value) => typeof value === 'boolean',
  date: (value) => value instanceof Date,
  element: (value) => isRecord(value) && value.nodeType === 1,
  empty: (value) => {
    if (value === null || value === undefined) {
      return true;
    }

    if (Array.isArray(value) || typeof value === 'string') {
      return value.length === 0;
    }

    if (isRecord(value)) {
      return Object.keys(value).length === 0;
    }

    return true;
  },
  finite: (value) => typeof value === 'number' && Number.isFinite(value),
  function: (value) => typeof value === 'function',
  nan: (value) => typeof value === 'number' && Number.isNaN(value),
  null: (value) => value === null,
  number: (value) => typeof value === 'number',
  object: (value) => {
    const kind = typeof value;

    return value !== null && (kind === 'object' || kind === 'function');
  },
  regexp: (value) => value instanceof RegExp,
  string: (value) => typeof value === 'string',
  undefined: (value) => value === undefined
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isType(value: unknown, type: string): boolean {
  const guard = typeGuards[type.toLowerCase()];

  if (!guard) {
    throw new Error('Unsupported type');
  }

  return guard(value);
}

function isPresent(value: unknown, key: string): boolean {
  return isRecord(value) && own.call(value, key) && value[key] !== undefined;
}

function propertyValue(value: unknown, key: string): unknown {
  return isRecord(value) ? value[key] : undefined;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isErrnoException(error: unknown): error is NodeJS.ErrnoException {
  return isRecord(error) && typeof error.message === 'string';
}

class YamlValidatore {
  options: ResolvedOptions;
  logs: string[] = [];
  nonValidPaths: string[] = [];
  inValidFilesCount = 0;

  constructor();
  constructor(options: YamlValidatorOptions);
  constructor(options?: YamlValidatorOptions) {
    this.options = Object.assign({
      log: false,
      structure: false,
      onWarning: null,
      writeJson: false
    }, options);
  }

  /**
   * Store a log message for a later report or log file.
   */
  errored(message: string): void {
    this.logs.push(message);
  }

  /**
   * Check that the given structure is available.
   */
  validateStructure(
    doc: unknown,
    structure: Structure | StructureItem[],
    parent = ''
  ): string[] {
    if (!isRecord(structure) && !Array.isArray(structure)) {
      throw new TypeError('Structure must be an object or array');
    }

    const notFound: string[] = [];

    Object.keys(structure).forEach((originKey) => {
      const optional = originKey.endsWith('?');
      const key = originKey.replace(/\?$/u, '');
      const current = `${parent}${Array.isArray(structure) || parent.length === 0 ? '' : '.'}${Array.isArray(structure) ? '' : key}`;
      const item = Array.isArray(structure)
        ? structure[Number(originKey)]
        : structure[originKey];

      if (item === undefined) {
        throw new TypeError(`Missing structure definition at ${current}`);
      }

      const present = isPresent(doc, key);
      const value = propertyValue(doc, key);

      if (Array.isArray(item)) {
        if (present && Array.isArray(value)) {
          value.forEach((child, index) => {
            if (item.length === 0) {
              return;
            }

            const childStructure = item.length > 1 ? item[index] : item[0];

            if (childStructure === undefined) {
              throw new TypeError(`Missing structure definition at ${current}[${index}]`);
            }

            const nestedStructure: StructureItem[] = [childStructure];
            notFound.push(...this.validateStructure(
              [child],
              nestedStructure,
              `${current}[${index}]`
            ));
          });
        }
        else if (!optional) {
          notFound.push(current);
        }
      }
      else if (typeof item === 'string') {
        if (!present && optional) {
          return;
        }

        if (!((Array.isArray(structure) || present) && isType(value, item))) {
          notFound.push(current);
        }
      }
      else if (present || !optional) {
        notFound.push(...this.validateStructure(value, item, current));
      }
    });

    return notFound;
  }

  protected parseData(
    data: string,
    onWarning: (warning: Error | string) => void
  ): unknown {
    return load(data, { onWarning });
  }

  /**
   * Parse the given YAML data.
   */
  loadData(filepath: string, data: string): unknown | null {
    if (typeof filepath !== 'string') {
      throw new TypeError('File path must be a string');
    }
    if (typeof data !== 'string') {
      throw new TypeError('YAML data must be a string');
    }

    const onWarning = (warning: Error | string): void => {
      this.errored(`${filepath} > ${warning}`);
      if (typeof this.options.onWarning === 'function') {
        this.options.onWarning.call(this, warning, filepath);
      }
    };

    if (data.trim().length === 0) {
      onWarning('File is empty');
      return null;
    }

    let document: unknown;

    try {
      document = this.parseData(data, onWarning);
    }
    catch (error: unknown) {
      const message = errorMessage(error);
      const findNumber = message.match(FIND_LINENUMBER);
      const lineNumber = findNumber?.[1] ?? 'unknown';
      const report = `Failed to load the Yaml file "${filepath}:${lineNumber}"\n${message}`;

      console.error(`${filepath}:${lineNumber}\n${message}`);
      onWarning(report);

      return null;
    }

    if (document === undefined) {
      onWarning('File is empty');

      return null;
    }

    return document;
  }

  /**
   * Read and parse the given YAML file.
   */
  loadFile(filepath: string): unknown | null {
    if (typeof filepath !== 'string') {
      throw new TypeError('File path must be a string');
    }

    let data: string;

    try {
      data = fs.readFileSync(filepath, 'utf8');
    }
    catch (error: unknown) {
      if (isErrnoException(error) && error.code === 'ENOENT') {
        this.errored(`${filepath} > No such file or directory`);
      }
      else {
        this.errored(`${filepath} > ${errorMessage(error)}`);
      }

      return null;
    }

    return this.loadData(filepath, data);
  }

  /**
   * Read the given YAML file, load it and check its structure.
   */
  checkFile(filepath: string): number {
    const document = this.loadFile(filepath);

    if (document === null) {
      return 1;
    }

    if (this.options.writeJson) {
      const json = JSON.stringify(document, null, '  ');

      if (json === undefined) {
        throw new TypeError(`The parsed YAML in "${filepath}" cannot be written as JSON`);
      }

      fs.writeFileSync(filepath.replace(/\.y(a)?ml$/iu, '.json'), json, 'utf8');
    }

    if (this.options.structure) {
      const nonValidPaths = this.validateStructure(document, this.options.structure);

      if (nonValidPaths.length > 0) {
        this.errored(`${filepath} is not following the correct structure, missing:`);
        this.errored(nonValidPaths.join('\n'));
        this.nonValidPaths.push(...nonValidPaths);

        return 1;
      }
    }

    return 0;
  }

  /**
   * Validate a list of YAML files.
   */
  validate(files: string[]): void {
    if (!Array.isArray(files) || files.some((filepath) => typeof filepath !== 'string')) {
      throw new TypeError('Files must be an array of strings');
    }

    for (const filepath of files) {
      this.inValidFilesCount += this.checkFile(filepath);
    }
  }

  /**
   * Create a report and return the number of invalid files.
   */
  report(): number {
    if (this.inValidFilesCount > 0) {
      this.errored(`Yaml format related errors in ${this.inValidFilesCount} files`);
    }

    this.errored(`Total of ${this.nonValidPaths.length} structure validation error(s)`);

    if (typeof this.options.log === 'string') {
      fs.writeFileSync(this.options.log, this.logs.join('\n'), 'utf8');
    }

    return this.inValidFilesCount;
  }
}

export default YamlValidatore;
