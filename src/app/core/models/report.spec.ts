import {
  REPORT_REASONS,
  REPORT_STATUSES,
  reportReasonLabel,
  reportStatusBadgeClass,
  reportStatusLabel,
} from './report';

describe('the report wording', () => {
  it('offers the six reasons of the specification, each once, in order', () => {
    expect(REPORT_REASONS.map((reason) => reason.value)).toEqual([
      'SCAM_FRAUD',
      'MISLEADING_DESCRIPTION',
      'PROHIBITED_ITEM',
      'DUPLICATE',
      'SPAM',
      'OTHER',
    ]);
  });

  it('says a reason in words, and shows an unknown one as it came', () => {
    expect(reportReasonLabel('PROHIBITED_ITEM')).toBe('Prohibited item');
    expect(reportReasonLabel('OTHER')).toBe('Something else');
    expect(reportReasonLabel('NEW_ONE' as never)).toBe('NEW_ONE');
  });

  it('has words and a badge for every status, and the badge never stands alone', () => {
    for (const status of REPORT_STATUSES) {
      expect(reportStatusLabel(status)).not.toBe('');
      expect(reportStatusBadgeClass(status)).toMatch(/^badge-/);
    }
    expect(reportStatusLabel('OPEN')).toBe('New');
    expect(reportStatusLabel('UNDER_REVIEW')).toBe('Under review');
  });
});
