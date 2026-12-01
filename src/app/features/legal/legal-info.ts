import { Signal, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';
import { LegalInfo } from '../../core/models/legal';
import { SystemApi } from '../../core/services/system-api';

/** What the legal pages show until the server has answered, or when it cannot: the pages must always be readable. */
export const FALLBACK_LEGAL: LegalInfo = {
  operatorName: 'ResaleMarket',
  contactEmail: '',
  termsVersion: '',
};

/** The operator's name, contact address and the version of the texts, as a signal that never fails. Call it in an injection context. */
export function injectLegalInfo(): Signal<LegalInfo> {
  return toSignal(
    inject(SystemApi)
      .legal()
      .pipe(catchError(() => of(FALLBACK_LEGAL))),
    { initialValue: FALLBACK_LEGAL },
  );
}
