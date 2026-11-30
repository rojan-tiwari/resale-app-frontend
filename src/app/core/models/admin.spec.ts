import { AUDIT_ACTIONS, AUDIT_TARGETS, auditActionLabel, auditTargetLabel } from './admin';

describe('the audit trail wording', () => {
  it('has words for every action the server can record, each once', () => {
    const values = AUDIT_ACTIONS.map((entry) => entry.value);

    expect(new Set(values).size).toBe(values.length);
    expect(values).toEqual(
      expect.arrayContaining([
        'ADMIN_BOOTSTRAPPED',
        'USER_SUSPENDED',
        'USER_REACTIVATED',
        'LISTING_APPROVED',
        'LISTING_REJECTED',
        'LISTING_TAKEN_DOWN',
        'CATEGORY_CREATED',
        'CATEGORY_UPDATED',
        'CATEGORY_ACTIVATED',
        'CATEGORY_DEACTIVATED',
        'REPORT_REVIEW_STARTED',
        'REPORT_RESOLVED',
        'REPORT_DISMISSED',
      ]),
    );
  });

  it('says an action in words', () => {
    expect(auditActionLabel('USER_SUSPENDED')).toBe('Account suspended');
    expect(auditActionLabel('CATEGORY_DEACTIVATED')).toBe('Category hidden');
  });

  it('shows an action it does not know as it came, rather than nothing', () => {
    expect(auditActionLabel('SOMETHING_NEW' as never)).toBe('SOMETHING_NEW');
  });

  it('names what an action was done to in the singular', () => {
    expect(AUDIT_TARGETS.map((target) => target.value).sort()).toEqual([
      'CATEGORY',
      'LISTING',
      'REPORT',
      'USER',
    ]);
    expect(auditTargetLabel('USER')).toBe('Account');
    expect(auditTargetLabel('CATEGORY')).toBe('Category');
    expect(auditTargetLabel('NOPE' as never)).toBe('NOPE');
  });
});
