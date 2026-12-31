declare module 'js-yaml' {
  interface LoadOptions {
    onWarning?: (warning: Error | string) => void;
  }

  interface YamlModule {
    load(input: string, options?: LoadOptions): unknown;
  }

  const yaml: YamlModule;

  export default yaml;
}

declare module 'optionator' {
  interface OptionDefinition {
    option: string;
    alias?: string;
    type: 'Boolean' | 'String';
    description: string;
    example?: string;
  }

  interface OptionatorConfiguration {
    prepend: string;
    append: string;
    options: OptionDefinition[];
  }

  interface ParsedOptions {
    _: string[];
    help?: boolean;
    version?: boolean;
    writeJson?: boolean;
    logFile?: string;
  }

  interface OptionParser {
    parse(argv: string[]): ParsedOptions;
    generateHelp(): string;
  }

  export default function optionator(configuration: OptionatorConfiguration): OptionParser;
}
