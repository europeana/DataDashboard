import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { JsonValue } from '@angular-devkit/core';
import { AssetDistribution } from '@europeana/dsp-connector-client';

const IANA_MEDIA_TYPE_BASE = 'https://www.iana.org/assignments/media-types/';

/**
 * Pluggable DCAT distributions editor for `asset.distribution`.
 * Renders existing distributions with delete actions and an inline form to append new entries.
 */
@Component({
  selector: 'europeana-dcat-distributions',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './dcat-distributions.component.html',
})
export class EuropeanaDcatDistributionsComponent {
  @Input() distributions: AssetDistribution[] = [];
  @Input() title = 'Asset Distributions (DCAT)';
  @Output() distributionsChange = new EventEmitter<AssetDistribution[]>();

  addForm = new FormGroup({
    id: new FormControl('', Validators.required),
    title: new FormControl('', Validators.required),
    description: new FormControl(''),
    mediaType: new FormControl(''),
    packagingFormat: new FormControl(''),
    compressionFormat: new FormControl(''),
    byteSize: new FormControl<number | null>(null),
    license: new FormControl(''),
    conformsTo: new FormControl(''),
    modified: new FormControl(''),
    baseUrl: new FormControl('', Validators.required),
  });

  /** True when the add-form `@id` already exists in `distributions` (case-insensitive). */
  get duplicateId(): boolean {
    const id = this.addForm.value.id?.trim().toLowerCase();
    return !!id && (this.distributions ?? []).some(d => d['@id']?.toLowerCase() === id);
  }

  /** Display label for a distribution card: `properties.title` / `edc:title` -> `@id` -> `Distribution N`. */
  distributionLabel(dist: AssetDistribution, index: number): string {
    const title = dist.properties?.['title'] ?? dist.properties?.['edc:title'];
    if (typeof title === 'string' && title.trim()) {
      return title.trim();
    }
    return dist['@id'] || `Distribution ${index + 1}`;
  }

  /** Normalizes shorthand MIME types (e.g. `application/zip`) to full IANA URIs for `@type: "@id"`. */
  normalizeMediaTypeUri(value: string): string {
    const trimmed = value.trim();
    if (/^https?:\/\//i.test(trimmed)) {
      return trimmed;
    }
    return `${IANA_MEDIA_TYPE_BASE}${trimmed.replace(/^\/+/, '')}`;
  }

  /** Appends a new `Distribution` entry and resets the inline form. */
  addDistribution(): void {
    if (!this.addForm.valid || this.duplicateId) {
      return;
    }

    const {
      id,
      title,
      description,
      mediaType,
      packagingFormat,
      compressionFormat,
      byteSize,
      license,
      conformsTo,
      modified,
      baseUrl,
    } = this.addForm.value;

    const properties: Record<string, JsonValue> = {
      title: title!.trim(),
    };
    if (description?.trim()) {
      properties['description'] = description.trim();
    }
    if (mediaType?.trim()) {
      properties['mediaType'] = this.normalizeMediaTypeUri(mediaType);
    }
    if (packagingFormat?.trim()) {
      properties['packagingFormat'] = this.normalizeMediaTypeUri(packagingFormat);
    }
    if (compressionFormat?.trim()) {
      properties['compressionFormat'] = this.normalizeMediaTypeUri(compressionFormat);
    }
    if (byteSize !== null && byteSize !== undefined && !Number.isNaN(Number(byteSize))) {
      properties['byteSize'] = Number(byteSize);
    }
    if (license?.trim()) {
      properties['license'] = license.trim();
    }
    if (conformsTo?.trim()) {
      properties['conformsTo'] = conformsTo.trim();
    }
    if (modified?.trim()) {
      properties['modified'] = modified.trim();
    }

    const entry: AssetDistribution = {
      '@type': 'Distribution',
      '@id': id!.trim(),
      properties,
      dataAddress: {
        '@type': 'DataAddress',
        type: 'HttpData',
        method: 'GET',
        baseUrl: baseUrl!.trim(),
      },
    };

    this.distributionsChange.emit([...(this.distributions ?? []), entry]);
    this.addForm.reset();
  }

  /** Removes a distribution by index and emits the updated array. */
  removeDistribution(index: number): void {
    this.distributionsChange.emit((this.distributions ?? []).filter((_, i) => i !== index));
  }
}
