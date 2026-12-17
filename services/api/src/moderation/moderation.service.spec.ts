import { Pool } from 'pg';
import { ConfigService } from '@nestjs/config';
import { ModerationService } from './moderation.service';

describe('ModerationService trust risk review', () => {
  const staffId = '11111111-1111-4111-8111-111111111111';
  const caseId = '22222222-2222-4222-8222-222222222222';
  let query: jest.Mock;
  let clientQuery: jest.Mock;
  let release: jest.Mock;
  let service: ModerationService;

  beforeEach(() => {
    query = jest.fn();
    clientQuery = jest.fn();
    release = jest.fn();
    const client = { query: clientQuery, release };
    service = new ModerationService(
      { query, connect: jest.fn().mockResolvedValue(client) } as unknown as Pool,
      { get: () => undefined } as unknown as ConfigService,
    );
  });

  it('prevents a staff member from reviewing their own risk case', async () => {
    clientQuery
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });
    await expect(service.reviewTrustRiskCase(staffId, {
      caseId, action: 'cleared', note: 'Reviewed evidence',
    })).rejects.toThrow('Open risk case not found');
    expect(clientQuery.mock.calls[1][1]).toEqual([caseId, staffId]);
    expect(clientQuery.mock.calls.some(([sql]) => String(sql).includes('UPDATE trust_risk_cases'))).toBe(false);
    expect(release).toHaveBeenCalled();
  });

  it('audits a human decision without applying automated enforcement', async () => {
    clientQuery
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: caseId, user_id: '33333333-3333-4333-8333-333333333333' }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });
    const result = await service.reviewTrustRiskCase(staffId, {
      caseId, action: 'cleared', note: 'Reviewed and cleared after manual verification',
    });
    expect(result).toEqual({ caseId, status: 'cleared', automatedEnforcement: false });
    expect(clientQuery.mock.calls.some(([sql]) => String(sql).includes('INSERT INTO trust_risk_audit'))).toBe(true);
    expect(clientQuery.mock.calls.some(([sql]) => String(sql).includes('trust_review_status'))).toBe(true);
    expect(clientQuery).toHaveBeenLastCalledWith('COMMIT');
    expect(release).toHaveBeenCalled();
  });
});
