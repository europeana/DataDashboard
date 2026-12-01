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

  it('should resolve distributionLabel from properties.title, then @id, then index fallback', () => {
    expect(component.distributionLabel({ '@id': 'xml', properties: { title: 'RDF/XML' } }, 0)).toBe('RDF/XML');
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

  it('should emit updated array when adding a valid distribution and reset the form', () => {
    const emitSpy = vi.spyOn(component.distributionsChange, 'emit');

    component.addForm.setValue({
      id: 'xml',
      title: 'RDF/XML ZIP distribution',
      description: 'Metadata archive',
      mediaType: 'application/rdf+xml',
      baseUrl: 'https://europeana.eu',
    });

    component.addDistribution();

    expect(emitSpy).toHaveBeenCalledWith([
      {
        '@type': 'dcat:Distribution',
        '@id': 'xml',
        properties: {
          title: 'RDF/XML ZIP distribution',
          description: 'Metadata archive',
          'dcat:mediaType': 'application/rdf+xml',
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
      baseUrl: null,
    });
  });

  it('should not emit when addForm is invalid or @id is a duplicate', () => {
    const emitSpy = vi.spyOn(component.distributionsChange, 'emit');
    component.distributions = [{ '@id': 'xml' }];

    component.addForm.setValue({
      id: 'XML',
      title: 'Duplicate',
      description: '',
      mediaType: '',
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
