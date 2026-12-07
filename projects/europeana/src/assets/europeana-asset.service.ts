import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { JsonValue } from '@angular-devkit/core';
import { firstValueFrom, timeout } from 'rxjs';
import { compact, EDC_VOCAB } from '../jsonld/compact-node';
import {
  Asset as DspAsset,
  AssetInput as DspAssetInput,
  IdResponse
} from '@europeana/dsp-connector-client';
import { DashboardStateService, EdcConfig } from '@eclipse-edc/dashboard-core';

/**
 * Canonical schema namespaces.
 * Note: DCMI Terms officially uses `http://purl.org` (HTTP).
 */
const SCHEMA_NAMESPACES: Readonly<Record<string, string>> = {
  dcat: 'https://www.w3.org/ns/dcat/',
  dc: 'http://purl.org/dc/elements/1.1/',
  dct: 'http://purl.org/dc/terms/',
  dcterms: 'http://purl.org/dc/terms/',
  odrl: 'http://www.w3.org/ns/odrl/2/',
  dspace: 'https://w3id.org/dspace/v0.8/',
  xsd: 'http://www.w3.org/2001/XMLSchema#',
  edc: EDC_VOCAB,
  edm: 'http://www.europeana.eu/schemas/edm/',
};

/**
 * Full catalog (EDC vocab + every known schema).
 */
export const ASSET_JSON_LD_CONTEXT = {
  '@vocab': EDC_VOCAB,
  ...SCHEMA_NAMESPACES,
} as const;

/**
 * Mapping for Known 'IRI prefixes → short CURIE' prefixes for form display.
 * Includes common alternate spellings of DCAT (`#` vs `/`, http vs https).
 */
const DISPLAY_NAMESPACE_PREFIXES: readonly (readonly [string, string])[] = [
  ['dcat:', 'https://www.w3.org/ns/dcat/'],
  ['dcat:', 'http://www.w3.org/ns/dcat/'],
  ['dcat:', 'https://www.w3.org/ns/dcat#'],
  ['dcat:', 'http://www.w3.org/ns/dcat#'],
  ['dcterms:', 'https://purl.org/dc/terms/'],
  ['dcterms:', 'http://purl.org/dc/terms/'],
  ['dct:', 'https://purl.org/dc/terms/'],
  ['dct:', 'http://purl.org/dc/terms/'],
  ['odrl:', 'http://www.w3.org/ns/odrl/2/'],
  ['odrl:', 'https://www.w3.org/ns/odrl/2/'],
  ['dspace:', 'https://w3id.org/dspace/v0.8/'],
  ['dspace:', 'https://w3id.org/dspace/2025/1/'],
];

const JSON_LD_META_KEYS = new Set(['@context', '@id', '@type']);

@Injectable()
export class EuropeanaAssetService {
  private readonly state = inject(DashboardStateService);
  private readonly http = inject(HttpClient);

  public async createAsset(assetInput: DspAssetInput): Promise<IdResponse> {
    const config = await this.requireCurrentConfig();
    try {
      return await firstValueFrom(
        this.http
          .post<IdResponse>(`${this.managementBase(config)}/v3/assets`, this.withContext(assetInput), {
            headers: this.headers(config),
          })
          .pipe(timeout(15000)),
      );
    } catch (err: unknown) {
      throw this.toError(err);
    }
  }

  public async updateAsset(assetInput: DspAssetInput): Promise<void> {
    const config = await this.requireCurrentConfig();
    try {
      await firstValueFrom(
        this.http
          .put(`${this.managementBase(config)}/v3/assets`, this.withContext(assetInput), {
            headers: this.headers(config),
          })
          .pipe(timeout(15000)),
      );
    } catch (err: unknown) {
      throw this.toError(err);
    }
  }

  /**
   * Rewrites full namespace IRIs to CURIE-style keys using
   * {@link DISPLAY_NAMESPACE_PREFIXES}. Plain / unprefixed keys are untouched.
   */
  public toPrefixedKeys(object: Record<string, JsonValue>): Record<string, JsonValue> {
    return Object.fromEntries(
      Object.entries(object)
        .filter(([key]) => !JSON_LD_META_KEYS.has(key))
        .map(([key, val]): [string, JsonValue] => [this.toPrefixedKey(key), val]),
    );
  }

  private toPrefixedKey(key: string): string {
    for (const [prefix, namespace] of DISPLAY_NAMESPACE_PREFIXES) {
      if (key.startsWith(namespace)) {
        return `${prefix}${key.slice(namespace.length)}`;
      }
    }
    return key;
  }

  /**
   * Attaches the scoped `@context` and ensures a valid `dataAddress` is present
   * on the root Asset so standard EDC v3 `AssetValidator` checks succeed.
   */
  private withContext(
   assetInput: DspAssetInput,
  ): DspAssetInput & { '@context': Record<string, unknown> } {
    const dataAddress =
      assetInput.dataAddress && assetInput.dataAddress.type
        ? { '@type': 'DataAddress', ...assetInput.dataAddress }
        : undefined;

    return {
      ...assetInput,
      ...(dataAddress ? { dataAddress } : {}),
      '@context': this.buildContext(assetInput),
    };
  }

  private buildContext(assetInput: DspAssetInput): Record<string, unknown> {
    const dynamicPrefixes: Record<string, string> = {};
    for (const prefix of this.collectAllPrefixes(assetInput)) {
      if (SCHEMA_NAMESPACES[prefix]) {
        dynamicPrefixes[prefix] = SCHEMA_NAMESPACES[prefix];
      }
    }

    return {
      '@vocab': EDC_VOCAB,
      xsd: SCHEMA_NAMESPACES['xsd'],
      edc: EDC_VOCAB,
      edm: SCHEMA_NAMESPACES['edm'],
      dcat: SCHEMA_NAMESPACES['dcat'],
      dc: SCHEMA_NAMESPACES['dc'],
      dct: SCHEMA_NAMESPACES['dct'],
      ...dynamicPrefixes,
      Asset: {
        '@id': 'edc:Asset',
        '@context': {
          issued: 'dct:issued',
          modified: 'dct:modified',
          distribution: 'edc:distribution',
          properties: {
            '@id': 'edc:properties',
            '@context': {
              title: 'dct:title',
              description: 'dct:description',
              publisher: 'dct:publisher',
              creator: 'dct:creator',
              identifier: 'dc:identifier',
              landingPage: { '@id': 'dcat:landingPage', '@type': '@id' },
              type: 'dct:type',
              contentCategory: 'edm:contentCategory',
              language: 'dct:language',
              license: { '@id': 'dct:license', '@type': '@id' },
            },
          },
        },
      },
      Distribution: {
        '@id': 'edc:Distribution',
        '@context': {
          issued: 'dct:issued',
          modified: 'dct:modified',
          dataAddress: 'edc:dataAddress',
          properties: {
            '@id': 'edc:properties',
            '@context': {
              title: 'dct:title',
              description: 'dct:description',
              license: { '@id': 'dct:license', '@type': '@id' },
              conformsTo: { '@id': 'dct:conformsTo', '@type': '@id' },
              mediaType: { '@id': 'dcat:mediaType', '@type': '@id' },
              byteSize: { '@id': 'dcat:byteSize', '@type': 'xsd:decimal' },
              packagingFormat: { '@id': 'dcat:packagingFormat', '@type': '@id' },
              compressionFormat: { '@id': 'dcat:compressionFormat', '@type': '@id' },
            },
          },
        },
      },
      DataAddress: {
        '@id': 'edc:DataAddress',
        '@context': {
          type: 'edc:type',
          method: 'edc:method',
          baseUrl: 'edc:baseUrl',
        },
      },
    };
  }

  /** Collect CURIE prefixes across root asset, properties, dataAddress, and distributions. */
  private collectAllPrefixes(assetInput: DspAssetInput): Set<string> {
    const found = new Set<string>();
    this.collectKeysFromRecord(assetInput as unknown as Record<string, unknown>, found);
    this.collectKeysFromRecord(assetInput.properties as Record<string, unknown> | undefined, found);
    this.collectKeysFromRecord(assetInput.privateProperties as Record<string, unknown> | undefined, found);
    this.collectKeysFromRecord(assetInput.dataAddress as Record<string, unknown> | undefined, found);

    if (Array.isArray(assetInput.distribution)) {
      for (const dist of assetInput.distribution) {
        this.collectKeysFromRecord(dist as unknown as Record<string, unknown>, found);
        this.collectKeysFromRecord(dist.properties as Record<string, unknown> | undefined, found);
        this.collectKeysFromRecord(dist.dataAddress as Record<string, unknown> | undefined, found);
      }
    }
    return found;
  }

  private collectKeysFromRecord(record: Record<string, unknown> | undefined, found: Set<string>): void {
    if (!record || typeof record !== 'object') {
      return;
    }
    for (const key of Object.keys(record)) {
      const colonIdx = key.indexOf(':');
      if (colonIdx > 0 && !key.startsWith('http://') && !key.startsWith('https://')) {
        found.add(key.slice(0, colonIdx));
      }
    }
  }

  private headers(config: EdcConfig): HttpHeaders {
    let headers = new HttpHeaders({ 'Content-Type': 'application/json' });
    if (config.apiToken) {
      headers = headers.set('X-Api-Key', config.apiToken);
    }
    return headers;
  }

  private managementBase(config: EdcConfig): string {
    return config.managementUrl.replace(/\/$/, '');
  }

  private async requireCurrentConfig(): Promise<EdcConfig> {
    const config = await firstValueFrom(this.state.currentEdcConfig$);
    if (!config?.managementUrl) {
      throw new Error('No connector is selected or managementUrl is missing.');
    }
    return config;
  }

  private toError(err: unknown): Error {
    return err instanceof Error ? err : new Error('Asset request failed.');
  }

  /*
  private async getDspClient(): Promise<DspConnectorClient> {
    const config = await this.requireCurrentConfig();
    const builder = new DspConnectorClient.Builder()
      .managementUrl(this.managementBase(config))
      .managementApiVersion('v3');

    const httpHeaders = this.headers(config);
    for (const key of httpHeaders.keys()) {
      const value = httpHeaders.get(key);
      if (value && key.toLowerCase() !== 'content-type') {
        builder.authorization(key, value);
      }
    }
    return builder.build();
  }
  */

  public compactNode<T = Record<string, JsonValue>>(value: unknown): Promise<T> {
    return compact<T>(value);
  }

  /**
   * Compacts JSON-LD for the asset form.
   * Full vocabulary IRIs become CURIEs (`dcat:mediaType`); plain keys
   * (`description`) are left unchanged — no schema conversion.
   */
  public async compactForForm(value: unknown): Promise<Record<string, JsonValue>> {
    const compacted = await compact<Record<string, JsonValue>>(value);
    return this.toPrefixedKeys(compacted);
  }

  public async getDspAsset(id: string): Promise<DspAsset> {
    const config = await this.requireCurrentConfig();
    return firstValueFrom(
      this.http
        .get<DspAsset>(`${this.managementBase(config)}/v3/assets/${encodeURIComponent(id)}`, {
          headers: this.headers(config),
        })
        .pipe(timeout(15000)),
    );
  }
}
