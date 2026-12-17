import { Pool } from 'pg';
import { ConfigService } from '@nestjs/config';
import { TrustRiskService } from './trust-risk.service';

describe('TrustRiskService', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  let query: jest.Mock;
  let service: TrustRiskService;

  beforeEach(() => {
    query = jest.fn();
    service = new TrustRiskService(
      { query } as unknown as Pool,
      { get: () => 'test-hmac-key', getOrThrow: () => 'test-jwt-key' } as unknown as ConfigService,
    );
  });

  it('records normal activity without creating a risk case', async () => {
    query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ last_minute: 12, last_five_minutes: 12, hashed_events: 0, distinct_hashes: 0 }] });
    const result = await service.recordActivity(userId, 'swipe');
    expect(result).toEqual({ flagged: false, score: 0 });
    expect(query).toHaveBeenCalledTimes(2);
  });

  it('opens a human-review case for unusually rapid swipe behavior', async () => {
    query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ last_minute: 61, last_five_minutes: 130, hashed_events: 0, distinct_hashes: 0 }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });
    const result = await service.recordActivity(userId, 'swipe');
    expect(result).toEqual({ flagged: true, score: 35 });
    expect(query).toHaveBeenCalledTimes(4);
    expect(query.mock.calls[2][0]).toContain('INSERT INTO trust_risk_cases');
    expect(query.mock.calls[3][0]).toContain("trust_review_status = 'review_required'");
  });

  it('uses a keyed HMAC fingerprint and never stores raw message text', async () => {
    query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ last_minute: 2, last_five_minutes: 2, hashed_events: 1, distinct_hashes: 1 }] });
    await service.recordActivity(userId, 'message', 'hello there');
    const insertedValues = query.mock.calls[0][1] as unknown[];
    expect(insertedValues[2]).toMatch(/^[a-f0-9]{64}$/);
    expect(insertedValues).not.toContain('hello there');
  });

  it('does not flag an ordinary external link on its own', async () => {
    query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ last_minute: 1, last_five_minutes: 1, hashed_events: 1, distinct_hashes: 1 }] });
    const result = await service.recordActivity(userId, 'message', 'Here is the event page https://example.com/info');
    expect(result.flagged).toBe(false);
    expect(query).toHaveBeenCalledTimes(2);
  });

  it('opens a human-review case when a link is paired with a money request', async () => {
    query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ last_minute: 1, last_five_minutes: 1, hashed_events: 1, distinct_hashes: 1 }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });
    const result = await service.recordActivity(
      userId,
      'message',
      'Please send money to me using this link https://example.com/pay',
    );
    expect(result).toEqual({
      flagged: true,
      score: 55,
      signals: { external_link_shared: 1, payment_or_money_solicitation: 1 },
    });
    expect(query.mock.calls[2][0]).toContain('INSERT INTO trust_risk_cases');
  });

});
