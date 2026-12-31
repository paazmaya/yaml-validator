declare module 'js-yaml' {
  interface LoadOptions {
    onWarning?: (warning: Error | string) => void;
  }

  export function load(input: string, options?: LoadOptions): unknown;
}
