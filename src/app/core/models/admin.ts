import { ListingStatus, ListingSummary } from './listing';
import { ReportReason, ReportStatus } from './report';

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

/** The standing of an account — mirrors the backend `UserStatus`. */
export type AccountStatus = 'ACTIVE' | 'SUSPENDED' | 'DELETED';

/** Only administrators, or only accounts that are not — mirrors the backend `AdminRoleFilter`. */
export type AdminRoleFilter = 'ADMINISTRATORS' | 'MEMBERS_ONLY';

/** An account as an administrator sees it — mirrors the backend `AdminUserResponse`. It never contains a password or hash. */
export interface AdminUser {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
  readonly phone: string | null;
  readonly status: AccountStatus;
  /** Role names such as `ROLE_USER` and `ROLE_ADMIN`, sorted. */
  readonly roles: readonly string[];
  /** ISO-8601 instants in UTC. */
  readonly createdAt: string;
  readonly lastLoginAt: string | null;
  /** While the account is locked after wrong passwords. */
  readonly lockedUntil: string | null;
  readonly suspendedAt: string | null;
  readonly suspensionReason: string | null;
  /** Listings the public can see now. */
  readonly liveListings: number;
  /** All listings, whatever their status. */
  readonly totalListings: number;
  /** The account signs in with a code from an authenticator app. */
  readonly twoStepEnabled: boolean;
}

/** Who somebody is, as an administrator's lists name them — mirrors the backend `AdminUserSummary`. */
export interface AdminUserSummary {
  readonly id: string;
  readonly displayName: string;
  readonly email: string;
  readonly status: AccountStatus;
}

/** What the accounts screen may narrow the list by; every part is optional. */
export interface AdminUserQuery {
  /** Part of an e-mail address or a name, or a whole account id. */
  readonly query?: string | null;
  readonly status?: AccountStatus | null;
  readonly role?: AdminRoleFilter | null;
}

/** The statuses and roles the accounts screen can filter by. */
export const ACCOUNT_STATUS_OPTIONS: readonly {
  readonly value: AccountStatus;
  readonly label: string;
}[] = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'SUSPENDED', label: 'Suspended' },
  { value: 'DELETED', label: 'Deleted' },
];

export const ADMIN_ROLE_OPTIONS: readonly {
  readonly value: AdminRoleFilter;
  readonly label: string;
}[] = [
  { value: 'ADMINISTRATORS', label: 'Administrators' },
  { value: 'MEMBERS_ONLY', label: 'Members' },
];

export function accountStatusLabel(status: AccountStatus): string {
  return ACCOUNT_STATUS_OPTIONS.find((option) => option.value === status)?.label ?? status;
}

/** The badge class of an account status (see `styles.css`). The words always say the status too: colour is never the only signal. */
export function accountStatusBadgeClass(status: AccountStatus): string {
  return status === 'ACTIVE'
    ? 'badge-success'
    : status === 'SUSPENDED'
      ? 'badge-danger'
      : 'badge-neutral';
}

export function isAdministrator(user: Pick<AdminUser, 'roles'>): boolean {
  return user.roles.includes('ROLE_ADMIN');
}

/** A listing in the administrator's list — mirrors the backend `AdminListingResponse`. */
export interface AdminListing {
  readonly listing: ListingSummary;
  /** Who sells it, whatever the standing of their account; null when the account is unknown. */
  readonly seller: AdminUserSummary | null;
  /** Why a moderator rejected it; only while it is rejected. */
  readonly rejectionReason: string | null;
  /** Reports about it that still wait for a decision. */
  readonly unhandledReports: number;
}

/** What the listings screen may narrow the list by; every part is optional. */
export interface AdminListingQuery {
  readonly status?: ListingStatus | null;
  /** Part of a title, or a whole listing id. */
  readonly query?: string | null;
  readonly sellerId?: string | null;
}

/** A report in the administrator's queue — mirrors the backend `AdminReportResponse`. */
export interface AdminReport {
  readonly id: string;
  readonly reason: ReportReason;
  readonly description: string | null;
  readonly status: ReportStatus;
  /** ISO-8601 instants in UTC. */
  readonly createdAt: string;
  readonly reviewedAt: string | null;
  readonly resolutionNote: string | null;
  /** Who filed it; null when the account is unknown. */
  readonly reporter: AdminUserSummary | null;
  /** The administrator who last acted on it. */
  readonly reviewer: AdminUserSummary | null;
  /** The listing it is about, whatever its status now; null when it is unknown. */
  readonly listing: AdminListing | null;
}

/** What the queue may be narrowed by; every part is optional. */
export interface AdminReportQuery {
  readonly status?: ReportStatus | null;
  readonly reason?: ReportReason | null;
  readonly listingId?: string | null;
}

/** An administrator's decision on a report — mirrors the backend `ReportReviewRequest`. */
export interface ReportDecision {
  /** `UNDER_REVIEW` takes it up, `RESOLVED` closes it as upheld, `DISMISSED` as unfounded. */
  readonly status: Exclude<ReportStatus, 'OPEN'>;
  /** Kept on the report and the audit trail; the seller reads it as the reason when the listing is taken down. */
  readonly note: string | null;
  /** With `RESOLVED`: reject the reported listing and close every other unhandled report about it. */
  readonly removeListing: boolean;
}

/** The longest note the server accepts when the listing is taken down (it becomes the rejection reason the seller reads). */
export const TAKE_DOWN_NOTE_MAX = 500;
/** The longest note otherwise. */
export const REPORT_NOTE_MAX = 1000;

/** A category in the administrator's tree — mirrors the backend `AdminCategoryResponse`. Hidden categories are included. */
export interface AdminCategory {
  readonly id: number;
  /** The top-level category this is a subcategory of; null for a top-level category. */
  readonly parentId: number | null;
  readonly name: string;
  /** Its address (`mobiles-tablets`). */
  readonly slug: string;
  /** Icon key the web app maps to a drawing. */
  readonly icon: string | null;
  readonly description: string | null;
  /** Position among its siblings, lowest first. */
  readonly sortOrder: number;
  /** False when it is hidden from the pickers and the public pages. */
  readonly active: boolean;
  /** Live listings filed under it; a top-level category counts those of its subcategories too. */
  readonly liveListings: number;
  /** Its subcategories in display order; empty for a subcategory. */
  readonly children: readonly AdminCategory[];
}

/** Body of `POST /api/v1/admin/categories` and `PUT /api/v1/admin/categories/{id}` — mirrors the backend `CategoryRequest`. */
export interface CategoryDraft {
  /** The top-level category to add a subcategory to; null for a top-level one. Cannot be changed afterwards. */
  readonly parentId: number | null;
  readonly name: string;
  /** Lower-case letters, digits and single hyphens; null makes one from the name (create) or keeps the one it has (edit). */
  readonly slug: string | null;
  readonly icon: string | null;
  readonly description: string | null;
  /** Null puts it last (create) or leaves it where it is (edit). */
  readonly sortOrder: number | null;
}

/** What the category form allows; the server checks again and its answer wins. */
export const CATEGORY_NAME_MIN = 2;
export const CATEGORY_NAME_MAX = 100;
export const CATEGORY_SLUG_MAX = 120;
export const CATEGORY_ICON_MAX = 50;
export const CATEGORY_DESCRIPTION_MAX = 300;
export const CATEGORY_SORT_MAX = 100000;
/** The same pattern the server enforces. */
export const CATEGORY_SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
