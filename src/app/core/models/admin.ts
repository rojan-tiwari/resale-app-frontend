/** What an administrator did — mirrors the backend `AuditAction`. */
export type AuditAction =
  | 'ADMIN_BOOTSTRAPPED'
  | 'USER_SUSPENDED'
  | 'USER_REACTIVATED'
  | 'LISTING_APPROVED'
  | 'LISTING_REJECTED'
  | 'LISTING_TAKEN_DOWN'
  | 'CATEGORY_CREATED'
  | 'CATEGORY_UPDATED'
  | 'CATEGORY_ACTIVATED'
  | 'CATEGORY_DEACTIVATED'
  | 'REPORT_REVIEW_STARTED'
  | 'REPORT_RESOLVED'
  | 'REPORT_DISMISSED';

/** The kind of thing an audited action was done to — mirrors the backend `AuditTarget`. */
export type AuditTarget = 'USER' | 'LISTING' | 'CATEGORY' | 'REPORT';

/** The words for each audited action, in the order the filter offers them. */
export const AUDIT_ACTIONS: readonly { readonly value: AuditAction; readonly label: string }[] = [
  { value: 'USER_SUSPENDED', label: 'Account suspended' },
  { value: 'USER_REACTIVATED', label: 'Account reactivated' },
  { value: 'LISTING_APPROVED', label: 'Listing approved' },
  { value: 'LISTING_REJECTED', label: 'Listing rejected' },
  { value: 'LISTING_TAKEN_DOWN', label: 'Listing taken down' },
  { value: 'REPORT_REVIEW_STARTED', label: 'Report taken up' },
  { value: 'REPORT_RESOLVED', label: 'Report resolved' },
  { value: 'REPORT_DISMISSED', label: 'Report dismissed' },
  { value: 'CATEGORY_CREATED', label: 'Category added' },
  { value: 'CATEGORY_UPDATED', label: 'Category edited' },
  { value: 'CATEGORY_ACTIVATED', label: 'Category shown' },
  { value: 'CATEGORY_DEACTIVATED', label: 'Category hidden' },
  { value: 'ADMIN_BOOTSTRAPPED', label: 'First administrator created' },
];

/** `label` is the plural for the filter ("Accounts"), `singular` is what a row says ("Account"). */
export const AUDIT_TARGETS: readonly {
  readonly value: AuditTarget;
  readonly label: string;
  readonly singular: string;
}[] = [
  { value: 'USER', label: 'Accounts', singular: 'Account' },
  { value: 'LISTING', label: 'Listings', singular: 'Listing' },
  { value: 'REPORT', label: 'Reports', singular: 'Report' },
  { value: 'CATEGORY', label: 'Categories', singular: 'Category' },
];

export function auditActionLabel(action: AuditAction): string {
  return AUDIT_ACTIONS.find((entry) => entry.value === action)?.label ?? action;
}

export function auditTargetLabel(target: AuditTarget): string {
  return AUDIT_TARGETS.find((entry) => entry.value === target)?.singular ?? target;
}

/** One entry of the administrator audit trail — mirrors the backend `AuditLogResponse`. */
export interface AuditLogEntry {
  readonly id: number;
  /** The administrator; null when no person acted (start-up) or the account no longer exists. */
  readonly actorId: string | null;
  /** The administrator's address when the action was done: it stays readable after the account is gone. */
  readonly actorEmail: string | null;
  readonly action: AuditAction;
  readonly targetType: AuditTarget;
  readonly targetId: string | null;
  /** Facts of the action (a reason, the old and the new status), never a secret. */
  readonly details: Readonly<Record<string, unknown>>;
  readonly ipAddress: string | null;
  /** ISO-8601 instant in UTC. */
  readonly createdAt: string;
}

/** What the audit screen may narrow the trail by; every part is optional. */
export interface AuditLogQuery {
  readonly action?: AuditAction | null;
  readonly targetType?: AuditTarget | null;
  readonly targetId?: string | null;
  readonly actorId?: string | null;
}
