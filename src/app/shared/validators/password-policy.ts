/**
 * The rules for a <em>new</em> password, the same numbers as the backend's `PasswordPolicy`. They only give people feedback while
 * they type; the server checks everything again (it also refuses well-known passwords, repeated or sequential characters, and
 * anything built from the person's own name or e-mail address, and says so as a field error).
 */

/** Counted in characters, not bytes. A long phrase of one's own beats a short password with a symbol in it. */
export const PASSWORD_MIN_LENGTH = 12;

/** BCrypt only looks at the first 72 bytes, so the backend refuses anything longer. */
export const PASSWORD_MAX_BYTES = 72;

/** Shown under every "new password" field. */
export const PASSWORD_HINT = `At least ${PASSWORD_MIN_LENGTH} characters. A few words of your own, such as a short sentence, make a strong and easy password.`;
