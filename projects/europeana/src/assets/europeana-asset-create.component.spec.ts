import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { AssetService } from '@eclipse-edc/dashboard-core/assets';
import { ModalAndAlertService } from '@eclipse-edc/dashboard-core';
import { EuropeanaAssetCreateComponent } from './europeana-asset-create.component';
import { EuropeanaAssetService } from './europeana-asset.service';

describe('EuropeanaAssetCreateComponent', () => {
  let component: EuropeanaAssetCreateComponent;
  let fixture: ComponentFixture<EuropeanaAssetCreateComponent>;

  const mockEuropeanaAssetService = {
    compactForForm: vi.fn().mockResolvedValue({}),
  };

  const mockAssetService = {
    createAsset: vi.fn(),
    updateAsset: vi.fn(),
  };

  const mockModalAndAlertService = {
    showAlert: vi.fn(),
    closeModal: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();

    await TestBed.configureTestingModule({
      imports: [EuropeanaAssetCreateComponent],
      providers: [
        { provide: EuropeanaAssetService, useValue: mockEuropeanaAssetService },
        { provide: AssetService, useValue: mockAssetService },
        { provide: ModalAndAlertService, useValue: mockModalAndAlertService },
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

  it('should prefix distribution keys with "distribution." except "format"', () => {
    component.onDataAddressPropertiesChange({
      '1.title': 'Europeana Distribution',
      'distribution.2.title': 'Already Prefixed',
      format: 'application/json',
    });

    expect(component.dataAddressProperties).toEqual({
      'distribution.1.title': 'Europeana Distribution',
      'distribution.2.title': 'Already Prefixed',
      format: 'application/json',
    });
  });

  it('should preserve DCAT-owned keys when free-form JSON properties change', () => {
    component.properties = {
      title: 'DCAT Title',
      customKey: 'oldValue',
    };

    component.onJsonObjectPropertiesChange({
      customKey: 'newValue',
    });

    expect(component.properties).toEqual({
      title: 'DCAT Title',
      customKey: 'newValue',
    });
  });

  it('should attach ensured dataAddressProperties when building AssetInput', () => {
    component.assetForm.patchValue({
      id: 'asset-123',
      name: 'Test Asset',
      contenttype: 'application/json',
    });
    component.onDataAddressChange({ type: 'HttpData' });
    component.onDataAddressPropertiesChange({
      '1.accessURL': 'https://example.org',
    });

    const input = (component as unknown as { createAssetInput: () => Record<string, unknown> }).createAssetInput();

    expect(input['dataAddress']).toEqual({
      type: 'HttpData',
      properties: {
        'distribution.1.accessURL': 'https://example.org',
      },
    });
  });
});
