import { Provider } from '@angular/core';
import { EuropeanaAssetService } from './assets/europeana-asset.service';

export function provideEuropeanaDashboard(): Provider[] {
  return [EuropeanaAssetService];
}
