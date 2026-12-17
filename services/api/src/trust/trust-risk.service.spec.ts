import { createHash } from 'node:crypto';
import { Pool } from 'pg';
import { TrustRiskService } from './trust-risk.service';

describe('TrustRiskService', () => {
  let query: jest.Mock;
  let service: TrustRiskService;

  beforeEach(() => {
    query = jest.fn();
    service = new TrustRiskService({ query } as unknown as Pool);
  });

  it('stores a one-way message hash rather than message content', async () => {
    query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [{
          last_minute: 1,
          last_five_minutes: 1,
          hashed_events: 1,
          distinct_hashes: 1,
        }],
      });

    await service.recordActivity(
      '11111111-1111-4111-8111-111111111111',
      'message',
      'hello private message',
    );

    expect(query.mock.calls[0][1][2]).toBe(
      createHash('sha256').update('hello private message').digest('hex'),
    );
    expect(query.mock.calls[0][1][2]).not.toContain('hello private message');
    expect(query).toHaveBeenCalledTimes(2);
  });

  it('opens a review case for high swipe velocity without auto-banning the account', async () => {
    query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [{
          last_minute: 55,
          last_five_minutes: 180,
          hashed_events: 0,
          distinct_hashes: 0,
        }],
      })
      .mockResolvedValueOnce({ rows: [{ id: 'case-id' }] })
      .mockResolvedValueOnce({ rows: [] });

    const result = await service.recordActivity(
      '22222222-2222-4222-8222-222222222222',
      'swipe',
    );

    expect(result).toEqual({ flagged: true, score: 60 });
    expect(query.mock.calls[2][0]).toContain('INSERT INTO trust_risk_cases');
    expect(query.mock.calls[3][0]).toContain("trust_review_status = 'review_required'");
    expect(query.mock.calls[3][0]).not.toContain("status = 'suspended'");
  });
});
