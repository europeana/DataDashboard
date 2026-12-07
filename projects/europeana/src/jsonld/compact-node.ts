/// <reference path="../types/jsonld.d.ts" />
import { JsonValue } from '@angular-devkit/core';
import { compact as jsonldCompact } from 'jsonld';

export const EDC_VOCAB = 'https://w3id.org/edc/v0.0.1/ns/';

export async function compact<T = Record<string, JsonValue>>(value: unknown): Promise<T> {
  if (!value || typeof value !== 'object') {
    return {} as T;
  }
  const compacted = (await jsonldCompact(value as object, {
    '@vocab': EDC_VOCAB,
  })) as Record<string, unknown>;
  delete compacted['@context'];
  return compacted as T;
}
