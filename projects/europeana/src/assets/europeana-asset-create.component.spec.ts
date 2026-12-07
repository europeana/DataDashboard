import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { Asset as DspAsset, AssetInput, DataAddress } from '@europeana/dsp-connector-client';
import { EuropeanaAssetCreateComponent } from './europeana-asset-create.component';
import { EuropeanaAssetService } from './europeana-asset.service';

describe('EuropeanaAssetCreateComponent', () => {
  let component: EuropeanaAssetCreateComponent;
  let fixture: ComponentFixture<EuropeanaAssetCreateComponent>;

  const mockEuropeanaAssetService = {
    compactForForm: vi.fn().mockResolvedValue({}),
    compactNode: vi.fn().mockResolvedValue(undefined),
    getDspAsset: vi.fn().mockResolvedValue({}),
    createAsset: vi.fn().mockResolvedValue({ '@id': 'created-id' }),
    updateAsset: vi.fn().mockResolvedValue(undefined),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    mockEuropeanaAssetService.compactForForm.mockResolvedValue({});
    mockEuropeanaAssetService.compactNode.mockResolvedValue(undefined);
    mockEuropeanaAssetService.getDspAsset.mockResolvedValue({});
    mockEuropeanaAssetService.createAsset.mockResolvedValue({ '@id': 'created-id' });
    mockEuropeanaAssetService.updateAsset.mockResolvedValue(undefined);

    await TestBed.configureTestingModule({
      imports: [EuropeanaAssetCreateComponent],
      providers: [
        { provide: EuropeanaAssetService, useValue: mockEuropeanaAssetService },
      ],
    })
      .overrideComponent(EuropeanaAssetCreateComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(EuropeanaAssetCreateComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should return "Asset" as default formTitle when no asset is loaded', () => {
    expect(component.formTitle).toBe('Asset');
  });

  it('should switch to update mode, compact properties, and populate form including issued/modified on ngOnChanges', async () => {
    const asset = {
      '@id': 'asset-123',
      issued: '2014-03-03',
      modified: '2026-06-20',
      properties: { 'dcterms:title': 'Sample Title', name: 'Sample Name', contenttype: 'application/json' },
      privateProperties: { secret: 'value' },
      dataAddress: { type: 'HttpData', baseUrl: 'https://example.org' },
    } as unknown as DspAsset;

    mockEuropeanaAssetService.compactForForm
      .mockResolvedValueOnce({ title: 'Sample Title', name: 'Sample Name', contenttype: 'application/json' })
      .mockResolvedValueOnce({ secret: 'value' });
    mockEuropeanaAssetService.compactNode.mockResolvedValueOnce({
      type: 'HttpData',
      baseUrl: 'https://example.org',
    });

    component.asset = asset;
    await component.ngOnChanges();

    expect(component.mode).toBe('update');
    expect(component.formTitle).toBe('Sample Name');
    expect(component.initialProperties).toEqual({
      title: 'Sample Title',
      name: 'Sample Name',
      contenttype: 'application/json',
    });
    expect(component.initialPrivateProperties).toEqual({ secret: 'value' });
    expect(component.dataAddress).toEqual({ type: 'HttpData', baseUrl: 'https://example.org' });
    expect(component.assetForm.value).toEqual({
      id: 'asset-123',
      name: 'Sample Name',
      contenttype: 'application/json',
      issued: '2014-03-03',
      modified: '2026-06-20',
    });
  });

  it('should preserve DCAT-owned resource keys when free-form JSON properties change', () => {
    component.onResourcePropertiesChange({
      title: 'DCAT Title',
      description: 'DCAT Description',
    });
    component.onJsonObjectPropertiesChange({
      customKey: 'newValue',
    });
    component.onDataAddressChange({ type: 'HttpData' } as DataAddress);

    const input = (component as unknown as { createAssetInput: () => AssetInput }).createAssetInput();

    expect(input.properties).toEqual({
      title: 'DCAT Title',
      description: 'DCAT Description',
      customKey: 'newValue',
    });
  });

  it('should build AssetInput with root issued/modified, optional dataAddress, and distributions on createAsset', async () => {
    const createdSpy = vi.spyOn(component.created, 'emit');

    component.assetForm.patchValue({
      id: 'asset-123',
      name: 'Test Asset',
      contenttype: 'application/json',
      issued: '2014-03-03',
      modified: '2026-06-20',
    });
    component.onDataAddressChange({ type: 'HttpData', baseUrl: 'https://example.org' } as DataAddress);
    component.onPrivatePropertiesChange({ apiKey: '12345' });
    component.distributions = [
      {
        '@type': 'Distribution',
        '@id': 'dist-1',
        properties: { format: 'application/json' },
      },
    ];

    component.createAsset();
    await fixture.whenStable();

    expect(mockEuropeanaAssetService.createAsset).toHaveBeenCalledWith({
      '@type': 'Asset',
      '@id': 'asset-123',
      issued: '2014-03-03',
      modified: '2026-06-20',
      dataAddress: { '@type': 'DataAddress', type: 'HttpData', baseUrl: 'https://example.org' },
      properties: {
        name: 'Test Asset',
        contenttype: 'application/json',
      },
      privateProperties: { apiKey: '12345' },
      distribution: [
        {
          '@type': 'Distribution',
          '@id': 'dist-1',
          properties: { format: 'application/json' },
        },
      ],
    });
    expect(createdSpy).toHaveBeenCalledWith({ '@id': 'created-id' });
  });

  it('should omit root dataAddress when unset on AssetInput', () => {
    component.assetForm.patchValue({
      id: 'asset-no-addr',
      issued: '2014-03-03',
    });
    component.distributions = [
      {
        '@type': 'Distribution',
        '@id': 'xml',
        properties: { title: 'RDF/XML ZIP distribution' },
        dataAddress: { type: 'HttpData', baseUrl: 'https://example.org' },
      },
    ];

    const input = (component as unknown as { createAssetInput: () => Record<string, unknown> }).createAssetInput();

    expect(input['dataAddress']).toBeUndefined();
    expect('dataAddress' in input).toBe(false);
    expect(input['issued']).toBe('2014-03-03');
    expect(input['modified']).toBeUndefined();
  });

  it('should fetch and compact distributions via getDspAsset when missing inline during update', async () => {
    const asset = {
      '@id': 'asset-456',
      properties: {},
      privateProperties: {},
      dataAddress: { type: 'HttpData' },
    } as unknown as DspAsset;

    mockEuropeanaAssetService.getDspAsset.mockResolvedValueOnce({
      '@id': 'asset-456',
      distribution: [
        {
          '@id': 'dist-remote',
          properties: { 'dcterms:title': 'Remote Dist' },
          dataAddress: { type: 'HttpData', baseUrl: 'https://example.org' },
        },
      ],
    });

    mockEuropeanaAssetService.compactForForm
      .mockResolvedValueOnce({}) // asset.properties
      .mockResolvedValueOnce({}) // asset.privateProperties
      .mockResolvedValueOnce({ title: 'Remote Dist' }); // dist.properties

    mockEuropeanaAssetService.compactNode
      .mockResolvedValueOnce({ type: 'HttpData' }) // asset.dataAddress
      .mockResolvedValueOnce({ type: 'HttpData', baseUrl: 'https://example.org' }); // dist.dataAddress

    component.asset = asset;
    await component.ngOnChanges();

    expect(mockEuropeanaAssetService.getDspAsset).toHaveBeenCalledWith('asset-456');
    expect(component.distributions).toEqual([
      {
        '@type': 'Distribution',
        '@id': 'dist-remote',
        properties: { title: 'Remote Dist' },
        dataAddress: { '@type': 'DataAddress', type: 'HttpData', baseUrl: 'https://example.org' },
      },
    ]);
  });

  it('should call updateAsset and emit updated when in update mode', async () => {
    const updatedSpy = vi.spyOn(component.updated, 'emit');

    component.asset = {
      '@id': 'asset-789',
      properties: {},
      privateProperties: {},
      dataAddress: { type: 'HttpData' },
    } as unknown as DspAsset;
    await component.ngOnChanges();

    component.createAsset();
    await fixture.whenStable();

    expect(mockEuropeanaAssetService.updateAsset).toHaveBeenCalled();
    expect(updatedSpy).toHaveBeenCalled();
  });
});
