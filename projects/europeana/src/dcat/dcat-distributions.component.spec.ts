import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { AssetDistribution } from '@europeana/dsp-connector-client';
import { EuropeanaDcatDistributionsComponent } from './dcat-distributions.component';

describe('EuropeanaDcatDistributionsComponent', () => {
  let component: EuropeanaDcatDistributionsComponent;
  let fixture: ComponentFixture<EuropeanaDcatDistributionsComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EuropeanaDcatDistributionsComponent],
    })
      .overrideComponent(EuropeanaDcatDistributionsComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(EuropeanaDcatDistributionsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create with empty distributions by default', () => {
    expect(component).toBeTruthy();
    expect(component.distributions).toEqual([]);
  });

  it('should resolve distributionLabel from properties.title, then edc:title, then @id, then index fallback', () => {
    expect(component.distributionLabel({ '@id': 'xml', properties: { title: 'RDF/XML' } }, 0)).toBe('RDF/XML');
    expect(component.distributionLabel({ '@id': 'ttl', properties: { 'edc:title': 'Turtle' } }, 1)).toBe('Turtle');
    expect(component.distributionLabel({ '@id': 'ttl' }, 1)).toBe('ttl');
    expect(component.distributionLabel({}, 2)).toBe('Distribution 3');
  });

  it('should detect duplicate @id case-insensitively', () => {
    component.distributions = [{ '@id': 'xml' }];

    component.addForm.patchValue({ id: 'XML' });
    expect(component.duplicateId).toBe(true);

    component.addForm.patchValue({ id: 'ttl' });
    expect(component.duplicateId).toBe(false);
  });

  it('should normalize shorthand MIME types to IANA URIs while preserving full URLs', () => {
    expect(component.normalizeMediaTypeUri('application/rdf+xml')).toBe(
      'https://www.iana.org/assignments/media-types/application/rdf+xml'
    );
    expect(component.normalizeMediaTypeUri('/application/zip')).toBe(
      'https://www.iana.org/assignments/media-types/application/zip'
    );
    expect(component.normalizeMediaTypeUri('https://iana.org')).toBe(
      'https://iana.org',
    );
  });

  it('should emit updated array when adding a valid distribution and reset the form', () => {
    const emitSpy = vi.spyOn(component.distributionsChange, 'emit');

    component.addForm.setValue({
      id: 'xml',
      title: 'RDF/XML ZIP distribution',
      description: 'Metadata archive',
      mediaType: 'application/rdf+xml',
      packagingFormat: 'application/zip',
      compressionFormat: '',
      byteSize: 7707570,
      license: 'https://creativecommons.org',
      conformsTo: 'http://europeana.eu',
      modified: '2026-06-20T17:54:13.219Z',
      baseUrl: 'https://europeana.eu',
    });

    component.addDistribution();

    expect(emitSpy).toHaveBeenCalledWith([
      {
        '@type': 'Distribution',
        '@id': 'xml',
        properties: {
          title: 'RDF/XML ZIP distribution',
          description: 'Metadata archive',
          mediaType: 'https://www.iana.org/assignments/media-types/application/rdf+xml',
          packagingFormat: 'https://www.iana.org/assignments/media-types/application/zip',
          byteSize: 7707570,
          license: 'https://creativecommons.org',
          conformsTo: 'http://europeana.eu',
          modified: '2026-06-20T17:54:13.219Z',
        },
        dataAddress: {
          '@type': 'DataAddress',
          type: 'HttpData',
          method: 'GET',
          baseUrl: 'https://europeana.eu',
        },
      },
    ]);

    expect(component.addForm.value).toEqual({
      id: null,
      title: null,
      description: null,
      mediaType: null,
      packagingFormat: null,
      compressionFormat: null,
      byteSize: null,
      license: null,
      conformsTo: null,
      modified: null,
      baseUrl: null,
    });
  });

  it('should not emit when addForm is invalid or @id is a duplicate', () => {
    const emitSpy = vi.spyOn(component.distributionsChange, 'emit');
    component.distributions = [{ '@id': 'xml' }];

    component.addForm.patchValue({
      id: 'XML',
      title: 'Duplicate',
      baseUrl: 'https://example.org',
    });
    component.addDistribution();

    expect(emitSpy).not.toHaveBeenCalled();
  });

  it('should remove a distribution by index and emit the remaining items', () => {
    const emitSpy = vi.spyOn(component.distributionsChange, 'emit');
    const items: AssetDistribution[] = [{ '@id': 'xml' }, { '@id': 'ttl' }];
    component.distributions = items;

    component.removeDistribution(0);

    expect(emitSpy).toHaveBeenCalledWith([{ '@id': 'ttl' }]);
  });
});
