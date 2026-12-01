/** Answer of `GET /api/v1/system/legal` — mirrors the backend `LegalResponse`. */
export interface LegalInfo {
  /** The person or company that runs the marketplace. */
  readonly operatorName: string;
  /** Where to write about data, the terms or a complaint; empty when the operator has not set it. */
  readonly contactEmail: string;
  /** Identifier of the current terms and privacy notice (the date of the last change). */
  readonly termsVersion: string;
}
