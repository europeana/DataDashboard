declare module 'jsonld' {
  export function compact(
    input: object,
    ctx: object,
    options?: Record<string, unknown>,
  ): Promise<Record<string, unknown>>;
}
