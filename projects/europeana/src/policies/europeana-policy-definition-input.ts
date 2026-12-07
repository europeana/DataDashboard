import { PolicyDefinitionInput } from '@europeana/dsp-connector-client';
import { JsonValue } from '@angular-devkit/core';
import { CorePolicy } from '../dashboard-core-types';

/**
 * Extend 'PolicyDefinitionInput' to add public / private property maps.
 * Name / description are sent inside `properties`, not as top-level fields.
 */
export interface EuropeanaPolicyDefinitionInput extends Omit<PolicyDefinitionInput, 'policy'> {
  policy: CorePolicy;
  properties?: Record<string, JsonValue>;
  privateProperties?: Record<string, JsonValue>;
}
