import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/**
 * Reusable form validators. They mirror the backend's Bean Validation rules so people get immediate feedback,
 * but they are a convenience only: the server validates everything again and its answer always wins.
 * Each validator ignores empty values, so combine it with `Validators.required` where a value is mandatory.
 */

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Nepali mobile number (96, 97 or 98 prefix), with or without +977. Same rule as the backend `NepalPhone`. */
export const NEPAL_MOBILE_PATTERN = /^(\+977)?9[678][0-9]{8}$/;

const utf8 = new TextEncoder();

function isEmpty(value: unknown): boolean {
  return value === null || value === undefined || value === '';
}

/** A plausible email address (`name@domain.tld`). Surrounding whitespace is ignored because it is trimmed on submit. */
export function emailAddress(control: AbstractControl): ValidationErrors | null {
  const value: unknown = control.value;
  if (isEmpty(value) || typeof value !== 'string') {
    return null;
  }
  return EMAIL_PATTERN.test(value.trim()) ? null : { email: true };
}

/**
 * Length limits measured after trimming, because that is what is sent to the server. Reports the same
 * `minlength` / `maxlength` errors as Angular's built-in validators.
 */
export function trimmedLength(min: number, max: number): ValidatorFn {
  return (control) => {
    const value: unknown = control.value;
    if (isEmpty(value) || typeof value !== 'string') {
      return null;
    }
    const actualLength = value.trim().length;
    if (actualLength < min) {
      return { minlength: { requiredLength: min, actualLength } };
    }
    return actualLength > max ? { maxlength: { requiredLength: max, actualLength } } : null;
  };
}

/**
 * At most `max` characters after trimming, where a character is what a person sees as one letter or emoji (a Unicode code point), the way the
 * backend counts a message. `trimmedLength` counts UTF-16 units, so it would count an emoji twice. Reports the same `maxlength` error.
 */
export function maxCharacters(max: number): ValidatorFn {
  return (control) => {
    const value: unknown = control.value;
    if (isEmpty(value) || typeof value !== 'string') {
      return null;
    }
    const actualLength = Array.from(value.trim()).length;
    return actualLength > max ? { maxlength: { requiredLength: max, actualLength } } : null;
  };
}

/**
 * At most `max` bytes in UTF-8. The backend limits passwords to 72 bytes (BCrypt's limit); a Nepali letter takes
 * 3 bytes, so counting characters would let a long Devanagari password through.
 */
export function maxUtf8Bytes(max: number): ValidatorFn {
  return (control) => {
    const value: unknown = control.value;
    if (isEmpty(value) || typeof value !== 'string') {
      return null;
    }
    const actual = utf8.encode(value).length;
    return actual > max ? { maxBytes: { max, actual } } : null;
  };
}

/** An optional Nepali mobile number such as `9812345678`. */
export function nepalMobile(control: AbstractControl): ValidationErrors | null {
  const value: unknown = control.value;
  if (isEmpty(value) || typeof value !== 'string') {
    return null;
  }
  return NEPAL_MOBILE_PATTERN.test(value.trim()) ? null : { nepalMobile: true };
}

/**
 * Form-group validator: two fields must hold the same value (e.g. password and its confirmation).
 * Sets `mismatch` on the group, and only once the second field has been filled in.
 */
export function fieldsMatch(field: string, confirmField: string): ValidatorFn {
  return (group) => {
    const confirmValue: unknown = group.get(confirmField)?.value;
    if (isEmpty(confirmValue)) {
      return null;
    }
    return group.get(field)?.value === confirmValue ? null : { mismatch: true };
  };
}

/**
 * A number with at most `places` decimals (a price: `1250.5` and `1250.50` pass, `1250.555` does not). Compares in whole
 * hundredths so that floating-point noise (`10.1 * 100`) cannot reject a value that was typed correctly.
 */
export function maxDecimals(places: number): ValidatorFn {
  return (control) => {
    const value: unknown = control.value;
    if (isEmpty(value) || typeof value !== 'number' || !Number.isFinite(value)) {
      return null;
    }
    const factor = 10 ** places;
    const scaled = Math.round(value * factor);
    return Math.abs(scaled / factor - value) < 1e-9 ? null : { decimals: { max: places } };
  };
}
