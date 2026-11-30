/** Why a listing was reported — mirrors the backend `ReportReason`. */
export type ReportReason =
  'SCAM_FRAUD' | 'MISLEADING_DESCRIPTION' | 'PROHIBITED_ITEM' | 'DUPLICATE' | 'SPAM' | 'OTHER';

/** Where a report is in its life — mirrors the backend `ReportStatus`. A resolved or dismissed report is final. */
export type ReportStatus = 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED' | 'DISMISSED';

/** The reasons a person can pick from, in the order of the specification, with the words they see. */
export const REPORT_REASONS: readonly { readonly value: ReportReason; readonly label: string }[] = [
  { value: 'SCAM_FRAUD', label: 'Scam or fraud' },
  { value: 'MISLEADING_DESCRIPTION', label: 'Misleading description' },
  { value: 'PROHIBITED_ITEM', label: 'Prohibited item' },
  { value: 'DUPLICATE', label: 'Duplicate advertisement' },
  { value: 'SPAM', label: 'Spam' },
  { value: 'OTHER', label: 'Something else' },
];

export function reportReasonLabel(reason: ReportReason): string {
  return REPORT_REASONS.find((entry) => entry.value === reason)?.label ?? reason;
}

const STATUS_LABELS: Readonly<Record<ReportStatus, string>> = {
  OPEN: 'New',
  UNDER_REVIEW: 'Under review',
  RESOLVED: 'Resolved',
  DISMISSED: 'Dismissed',
};

export const REPORT_STATUSES: readonly ReportStatus[] = [
  'OPEN',
  'UNDER_REVIEW',
  'RESOLVED',
  'DISMISSED',
];

export function reportStatusLabel(status: ReportStatus): string {
  return STATUS_LABELS[status];
}

/** The badge class of a report status (see `styles.css`). The words always say the status too: colour is never the only signal. */
export function reportStatusBadgeClass(status: ReportStatus): string {
  switch (status) {
    case 'OPEN':
      return 'badge-danger';
    case 'UNDER_REVIEW':
      return 'badge-brand';
    case 'RESOLVED':
      return 'badge-success';
    default:
      return 'badge-neutral';
  }
}

/** The longest explanation the server accepts. */
export const REPORT_DESCRIPTION_MAX = 1000;

/** Body of `POST /api/v1/reports` — mirrors the backend `ReportRequest`. */
export interface ReportRequest {
  readonly listingId: string;
  readonly reason: ReportReason;
  /** Required for `OTHER`; at most 1000 characters. */
  readonly description: string | null;
}

/** A report the person filed — mirrors the backend `ReportResponse`. */
export interface Report {
  readonly id: string;
  readonly listingId: string;
  readonly reason: ReportReason;
  readonly status: ReportStatus;
  /** ISO-8601 instant in UTC. */
  readonly createdAt: string;
}
