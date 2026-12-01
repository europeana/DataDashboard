import { Component, inject } from '@angular/core';
import { JsonValue } from '@angular-devkit/core';
import { ReactiveFormsModule } from '@angular/forms';
import { AlertComponent, DataAddressFormComponent, JsonObjectInputComponent } from '@eclipse-edc/dashboard-core';
import { NgClass } from '@angular/common';

import { AssetCreateComponent } from '@eclipse-edc/dashboard-core/assets';
import { AssetInput, compact, DataAddress } from '@think-it-labs/edc-connector-client';
import {
  Asset as DspAsset,
  AssetDistribution,
  AssetInput as DspAssetInput,
} from '@europeana/dsp-connector-client';
import { dcatFormFields, dcatOwnedKeys, EuropeanaDcatResourcePropertiesComponent, EuropeanaDcatDistributionsComponent } from '../dcat';
import { optionalLocalValue } from '../jsonld/optional-local-value';
import { EuropeanaAssetService } from './europeana-asset.service';

type DataAddressWithProperties = DataAddress & {
  properties?: Record<string, JsonValue>;
};

@Component({
  selector: 'europeana-asset-create',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    AlertComponent,
    NgClass,
    JsonObjectInputComponent,
    DataAddressFormComponent,
    EuropeanaDcatDistributionsComponent,
    EuropeanaDcatResourcePropertiesComponent,
  ],
  templateUrl: './europeana-asset-create.component.html',
  styleUrl: '../../../dashboard-core/assets/src/asset-create/asset-create.component.css',
})
export class EuropeanaAssetCreateComponent extends AssetCreateComponent {
  private readonly europeanaAssetService = inject(EuropeanaAssetService);

  /** Keys for Resource common fields — resolved from DCAT_FORM_FIELDS catalog in the template. */
  readonly resourceFieldKeys = ['title', 'description', 'publisher'] as const;

  /** Prepended to free-form Distribution keys (e.g. `1.title` → `distribution.1.title`). */
  readonly distributionKeyPrefix = 'distribution.';

  /** dataAddress.properties — same free-form UX as Properties. */
  dataAddressProperties: Record<string, JsonValue> = {};

  /** DCAT distribution array from asset.distribution */
  distributions: AssetDistribution[] = [];

  readonly propertiesExcludeKeys: string[] = [
    '@context',
    'id',
    'name',
    'contenttype',
    'distribution',
    ...dcatOwnedKeys(dcatFormFields(...this.resourceFieldKeys)),
  ];

  readonly privateExcludeKeys = ['@context'];
  private latestFormDataAddress?: DataAddress;

  onResourcePropertiesChange(updated: Record<string, JsonValue>): void {
    if (JSON.stringify(updated) !== JSON.stringify(this.properties)) {
      this.properties = updated;
    }
  }

  onJsonObjectPropertiesChange(updated: Record<string, JsonValue>): void {
    const owned = new Set(this.propertiesExcludeKeys.map(k => k.toLowerCase()));
    const preservedOwned = Object.fromEntries(
      Object.entries(this.properties ?? {}).filter(([k]) => owned.has(k.toLowerCase())),
    );
    const merged = { ...preservedOwned, ...updated };
    if (JSON.stringify(merged) !== JSON.stringify(this.properties)) {
      this.properties = merged;
    }
  }

  onPrivatePropertiesChange(updated: Record<string, JsonValue>): void {
    if (JSON.stringify(updated) !== JSON.stringify(this.privateProperties)) {
      this.privateProperties = updated;
    }
  }

  override get formTitle(): string {
    if (!this.asset) {
      return 'Asset';
    }
    return this.readTitleProp('name') ?? this.readTitleProp('title') ?? this.asset.id;
  }

  private readTitleProp(key: string): string | undefined {
    const fromProperties = this.asset?.properties?.optionalValue<string>('edc', key);
    if (typeof fromProperties === 'string' && fromProperties.trim()) {
      return fromProperties.trim();
    }
    const fromCompact = this.properties[key];
    if (typeof fromCompact === 'string' && fromCompact.trim()) {
      return fromCompact.trim();
    }
    return optionalLocalValue(this.asset?.properties as Record<string, unknown> | undefined, key);
  }

  protected override async updateAssetAndSyncForm() {
    this.properties = await this.europeanaAssetService.compactForForm(this.asset!.properties);
    this.privateProperties = await this.europeanaAssetService.compactForForm(this.asset!.privateProperties);
    const compactedAddress = (await compact(this.asset!.dataAddress)) as unknown as DataAddressWithProperties;

    // Load legacy flat distribution.N.* keys before wiring dataAddress (type form may re-emit and clear them).
    this.dataAddressProperties = this.ensureDistributionKeys(await this.loadDataAddressProperties(compactedAddress));

    // Only set `this.dataAddress` ONCE here so [dataAddress] input never re-triggers!
    this.dataAddress = this.withDataAddressProperties(compactedAddress, {});
    this.latestFormDataAddress = this.dataAddress;

    // Load real asset.distribution (normalize single JSON-LD object or array)
    const assetId = this.asset?.id ?? (this.asset as unknown as DspAsset)?.['@id'];
    const inlineDistributions = (this.asset as unknown as DspAsset | undefined)?.distribution;
    if (inlineDistributions) {
      this.distributions = Array.isArray(inlineDistributions) ? [...inlineDistributions] : [inlineDistributions];
    } else if (assetId) {
      try {
        const dspAsset = await this.europeanaAssetService.getDspAsset(assetId);
        const raw = dspAsset.distribution;
        this.distributions = Array.isArray(raw) ? [...raw] : raw ? [raw] : [];
      } catch {
        this.distributions = [];
      }
    } else {
      this.distributions = [];
    }

    this.assetForm.get('id')?.setValue(this.asset!.id);
    this.assetForm.get('name')?.setValue(this.properties['name']);
    this.assetForm.get('contenttype')?.setValue(this.properties['contenttype']);
  }

  // Stores the emitted address WITHOUT mutating `[dataAddress]` input!
  onDataAddressChange(address: DataAddress): void {
    this.latestFormDataAddress = address;
  }

  onDataAddressPropertiesChange(properties: Record<string, JsonValue>): void {
    this.dataAddressProperties = this.ensureDistributionKeys(properties ?? {});
  }

  protected override createAssetInput(): AssetInput {
    // ensure parent sees the latest address from the form before building AssetInput
    if (this.latestFormDataAddress) {
      this.dataAddress = this.latestFormDataAddress;
    }
    const asset = super.createAssetInput();
    const properties = this.ensureDistributionKeys(this.dataAddressProperties);
    this.dataAddressProperties = properties;
    asset.dataAddress = this.withDataAddressProperties(asset.dataAddress, properties);

    const dspAsset = asset as unknown as DspAssetInput;
    if (this.distributions.length > 0 || this.mode === 'update') {
      dspAsset.distribution = this.distributions;
    }

    return asset;
  }

  /**
   * Ensures Distribution box keys use the `distribution.` prefix.
   * Leaves `format` and already-prefixed keys unchanged.
   */
  private ensureDistributionKeys(properties: Record<string, JsonValue>): Record<string, JsonValue> {
    const prefix = this.distributionKeyPrefix;

    return Object.fromEntries(
      Object.entries(properties).map(([key, value]) => {
        const lower = key.toLowerCase();
        if (lower === 'format' || lower.startsWith(prefix.toLowerCase())) {
          return [key, value];
        }
        return [`${prefix}${key}`, value];
      }),
    );
  }

  private withDataAddressProperties(
    address: DataAddress,
    properties: Record<string, JsonValue>,
  ): DataAddressWithProperties {
    // Drop flat distribution leftovers from the address so only nested `properties` carries them.
    const cleaned = { ...(address as Record<string, unknown>) };
    delete cleaned['properties'];
    for (const key of Object.keys(cleaned)) {
      if (this.isStoredAddressPropertyKey(this.toLocalAddressKey(key))) {
        delete cleaned[key];
      }
    }

    const ensured = this.ensureDistributionKeys(properties);
    const next: DataAddressWithProperties = {
      ...(cleaned as DataAddress),
      properties: ensured,
    };
    if (!ensured || Object.keys(ensured).length === 0) {
      delete next.properties;
    }
    return next;
  }

  /**
   * Collect dataAddress.properties for the Distributions box.
   * EDC may return them nested under `edc:properties`, nested after compact,
   * or flattened onto the address (e.g. `…/ns/distribution.1.title` or bare `3.title`).
   */
  private async loadDataAddressProperties(
    compactedAddress: DataAddressWithProperties,
  ): Promise<Record<string, JsonValue>> {
    const collected: Record<string, JsonValue> = {};

    // 1) Expanded asset: edc:properties
    const rawAddress = this.asset?.dataAddress;
    if (rawAddress) {
      try {
        const nested = rawAddress.nested('edc', 'properties');
        Object.assign(collected, await this.europeanaAssetService.compactForForm(nested));
      } catch {
        // no nested properties
      }
    }

    // 2) Compacted nested properties
    const nested = compactedAddress.properties;
    if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
      Object.assign(collected, await this.europeanaAssetService.compactForForm(nested as never));
    }

    // 3) Flat keys on the compacted address (distribution.* / N.* / format)
    for (const [key, value] of Object.entries(compactedAddress as Record<string, JsonValue>)) {
      const local = this.toLocalAddressKey(key);
      if (this.isStoredAddressPropertyKey(local) && value !== undefined && value !== null) {
        collected[local] = value;
      }
    }

    return Object.fromEntries(Object.entries(collected).map(([key, value]) => [this.toLocalAddressKey(key), value]));
  }

  private toLocalAddressKey(key: string): string {
    const edcVocab = 'https://w3id.org/edc/v0.0.1/ns/';
    if (key.startsWith(edcVocab)) {
      return key.slice(edcVocab.length);
    }
    if (key.startsWith('edc:')) {
      return key.slice(4);
    }
    return key;
  }

  /** Keys that belong in the Distributions free-form box (not type / JSON-LD meta). */
  private isStoredAddressPropertyKey(key: string): boolean {
    const lower = key.toLowerCase();
    if (['@context', '@id', '@type', 'type', 'properties'].includes(lower)) {
      return false;
    }
    // Prefixed, bare index keys from older saves (`3.title`), or format
    return lower.startsWith('distribution.') || lower === 'format' || /^\d+\./.test(key);
  }
}
