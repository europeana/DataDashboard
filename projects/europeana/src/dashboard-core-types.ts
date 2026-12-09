import { ContractDefinitionCreateComponent } from '@eclipse-edc/dashboard-core/contract-definitions';
import { PolicyCreateComponent } from '@eclipse-edc/dashboard-core/policies';
import { Observable } from 'rxjs';

type UnwrapObservableArray<T> = T extends Observable<(infer U)[]> ? U : never;

export type CorePolicyDefinition = UnwrapObservableArray<
  ContractDefinitionCreateComponent['policyDefinitions$']
>;
export type CorePolicy = NonNullable<PolicyCreateComponent['policyDefinition']>['policy'];
export type CoreContractDefinition = NonNullable<
  ContractDefinitionCreateComponent['contractDefinitionInput']
>;
export type CoreIdResponse =
  ContractDefinitionCreateComponent['createdEvent'] extends import('@angular/core').EventEmitter<
    infer T
  >
    ? T
    : never;
