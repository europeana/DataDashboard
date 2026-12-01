import { SimpleChange } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { JsonValue } from '@angular-devkit/core';
import { vi } from 'vitest';
import { DcatField } from './dcat-resource-fields';
import { EuropeanaDcatResourcePropertiesComponent } from '.';

describe('EuropeanaDcatResourcePropertiesComponent', () => {
  let component: EuropeanaDcatResourcePropertiesComponent;
  let fixture: ComponentFixture<EuropeanaDcatResourcePropertiesComponent>;

  const sampleFields: DcatField[] = [
    { key: 'title', label: 'Title', placeholder: 'Enter dataset title', aliases: ['dcterms:title'] },
    { key: 'keyword', label: 'Keywords', type: 'tags', placeholder: 'tag1, tag2' },
    { key: 'description', label: 'Description' },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EuropeanaDcatResourcePropertiesComponent],
    })
      .overrideComponent(EuropeanaDcatResourcePropertiesComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(EuropeanaDcatResourcePropertiesComponent);
    component = fixture.componentInstance;
    component.fields = sampleFields;
    fixture.detectChanges();
  });

  it('should create with default properties', () => {
    expect(component).toBeTruthy();
    expect(component.layout).toBe('properties');
    expect(component.hasProperties).toBe(false);
  });

  describe('Properties layout (free-form key/value mode)', () => {
    it('should report hasProperties accurately', () => {
      expect(component.hasProperties).toBe(false);
      component.properties = { title: 'Europeana Collection' };
      expect(component.hasProperties).toBe(true);
    });

    it('should return "1.title" as keyPlaceholder when keyPrefix is set, otherwise "Key"', () => {
      expect(component.keyPlaceholder).toBe('Key');
      component.keyPrefix = 'distribution.';
      expect(component.keyPlaceholder).toBe('1.title');
    });

    it('should resolve valuePlaceholder from the field catalog when key matches', () => {
      expect(component.valuePlaceholder).toBe('Value');

      component.addForm.patchValue({ key: 'dcterms:title' });
      expect(component.valuePlaceholder).toBe('Enter dataset title');

      component.addForm.patchValue({ key: 'unknownKey' });
      expect(component.valuePlaceholder).toBe('Value');
    });

    it('should detect duplicate keys case-insensitively and account for keyPrefix', () => {
      component.properties = {
        Title: 'Existing',
        'distribution.1.title': 'Existing Dist',
      };

      component.addForm.patchValue({ key: 'title' });
      expect(component.duplicateKey).toBe(true);

      component.keyPrefix = 'distribution.';
      component.addForm.patchValue({ key: '1.TITLE' });
      expect(component.duplicateKey).toBe(true);

      component.addForm.patchValue({ key: '2.title' });
      expect(component.duplicateKey).toBe(false);
    });

    it('should apply keyPrefix when adding a property unless already prefixed', () => {
      const emitSpy = vi.spyOn(component.propertiesChange, 'emit');
      component.keyPrefix = 'distribution.';

      component.addForm.setValue({ key: '1.title', value: 'First Dist' });
      component.addProperty();

      expect(emitSpy).toHaveBeenCalledWith({ 'distribution.1.title': 'First Dist' });
      expect(component.addForm.value).toEqual({ key: null, value: null });

      component.addForm.setValue({ key: 'distribution.2.title', value: 'Second Dist' });
      component.addProperty();

      expect(emitSpy).toHaveBeenLastCalledWith({ 'distribution.2.title': 'Second Dist' });
    });

    it('should coerce booleans, numbers, JSON objects/arrays, and plain strings', () => {
      const emitSpy = vi.spyOn(component.propertiesChange, 'emit');

      component.addForm.setValue({ key: 'flag', value: 'true' });
      component.addProperty();
      expect(emitSpy).toHaveBeenLastCalledWith({ flag: true });

      component.addForm.setValue({ key: 'count', value: '42' });
      component.addProperty();
      expect(emitSpy).toHaveBeenLastCalledWith({ count: 42 });

      component.addForm.setValue({ key: 'meta', value: '{"a":1}' });
      component.addProperty();
      expect(emitSpy).toHaveBeenLastCalledWith({ meta: { a: 1 } });

      component.addForm.setValue({ key: 'plain', value: 'hello world' });
      component.addProperty();
      expect(emitSpy).toHaveBeenLastCalledWith({ plain: 'hello world' });
    });

    it('should not emit when addForm is invalid or key is a duplicate', () => {
      const emitSpy = vi.spyOn(component.propertiesChange, 'emit');
      component.properties = { title: 'Taken' };

      component.addForm.setValue({ key: '', value: 'val' });
      component.addProperty();

      component.addForm.setValue({ key: 'TITLE', value: 'New' });
      component.addProperty();

      expect(emitSpy).not.toHaveBeenCalled();
    });

    it('should delete a property and emit the remaining map', () => {
      const emitSpy = vi.spyOn(component.propertiesChange, 'emit');
      component.properties = { a: '1', b: '2' };

      component.deleteProperty('a');

      expect(emitSpy).toHaveBeenCalledWith({ b: '2' });
    });
  });

  describe('Fields layout (labeled inputs mode)', () => {
    beforeEach(() => {
      component.layout = 'fields';
      component.properties = {
        'dcterms:title': 'Alias Title',
        keyword: ['art', 'history'],
        unmanagedKey: 'keep-me',
      };
      component.ngOnInit();
    });

    it('should hydrate form controls from existing properties and aliases', () => {
      expect(component.fieldsForm.get('title')?.value).toBe('Alias Title');
      expect(component.fieldsForm.get('keyword')?.value).toBe('art, history');
      expect(component.fieldsForm.get('description')?.value).toBe('');
    });

    it('should emit updated properties preserving existing alias spelling and unmanaged keys', () => {
      const emitSpy = vi.spyOn(component.propertiesChange, 'emit');

      component.fieldsForm.patchValue({
        title: 'Updated Alias Title',
        description: 'New description',
      });

      expect(emitSpy).toHaveBeenLastCalledWith({
        unmanagedKey: 'keep-me',
        'dcterms:title': 'Updated Alias Title',
        keyword: ['art', 'history'],
        description: 'New description',
      });
    });

    it('should parse single tag as string and multiple comma-separated tags as array', () => {
      const emitSpy = vi.spyOn(component.propertiesChange, 'emit');

      component.fieldsForm.patchValue({ keyword: 'singleTag' });
      expect(emitSpy).toHaveBeenLastCalledWith(expect.objectContaining({ keyword: 'singleTag' }));

      component.fieldsForm.patchValue({ keyword: 'tagOne, tagTwo, ' });
      expect(emitSpy).toHaveBeenLastCalledWith(expect.objectContaining({ keyword: ['tagOne', 'tagTwo'] }));
    });

    it('should sync form inputs without emitting when properties input changes via ngOnChanges', () => {
      const emitSpy = vi.spyOn(component.propertiesChange, 'emit');
      const nextProps: Record<string, JsonValue> = { title: 'External Update' };
      component.properties = nextProps;

      component.ngOnChanges({
        properties: new SimpleChange({}, nextProps, false),
      });

      expect(component.fieldsForm.get('title')?.value).toBe('External Update');
      expect(emitSpy).not.toHaveBeenCalled();
    });

    it('should rebuild fieldsForm when fieldKeys input changes via ngOnChanges', () => {
      component.fieldKeys = ['title'];
      component.ngOnChanges({
        fieldKeys: new SimpleChange(undefined, ['title'], false),
      });

      expect(Object.keys(component.fieldsForm.controls)).toEqual(['title']);
      expect(component.fieldsForm.get('title')?.value).toBe('Alias Title');
    });

    it('should return field placeholder or empty string from fieldPlaceholder()', () => {
      expect(component.fieldPlaceholder(sampleFields[0])).toBe('Enter dataset title');
      expect(component.fieldPlaceholder(sampleFields[2])).toBe('');
    });

    it('should format number and boolean values via toInputString and ignore non-primitives', () => {
      component.properties = {
        title: 42 as unknown as JsonValue,
        description: true as unknown as JsonValue,
      };
      component.ngOnInit();

      expect(component.fieldsForm.get('title')?.value).toBe('42');
      expect(component.fieldsForm.get('description')?.value).toBe('true');
    });

  });
});
