/** Answer of `GET /api/v1/users/me/two-step` — mirrors the backend `TwoStepStatusResponse`. */
export interface TwoStepStatus {
  /** A code from the authenticator app is asked for after the password. */
  readonly enabled: boolean;
  /** Unused recovery codes; 0 while it is off. */
  readonly recoveryCodesLeft: number;
  /** The account is an administrator and the operator requires two-step sign-in for administrators. */
  readonly required: boolean;
}

/** Answer of `POST /users/me/two-step/setup`: shown once, never again. */
export interface TwoStepSetup {
  /** The key in Base32, for typing into the app. */
  readonly secret: string;
  /** The same as an `otpauth://` link, which an app on the same phone opens directly. */
  readonly otpauthUri: string;
}

/** Answer of `enable` and `recovery-codes`: shown once, never again. */
export interface RecoveryCodes {
  readonly recoveryCodes: readonly string[];
}

/** Body of `disable` and `recovery-codes`: the password and a current code (or an unused recovery code). */
export interface TwoStepProtectedRequest {
  readonly currentPassword: string;
  readonly code: string;
}
