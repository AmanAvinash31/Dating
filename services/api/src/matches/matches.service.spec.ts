import { Pool } from 'pg';
import { MatchesService } from './matches.service';

describe('MatchesService', () => {
  const matchId = '11111111-1111-4111-8111-111111111111';
  const userId = '22222222-2222-4222-8222-222222222222';
  let query: jest.Mock;
  let service: MatchesService;

  beforeEach(() => {
    query = jest.fn();
    service = new MatchesService({ query } as unknown as Pool);
  });

  it('uses a composite timestamp and ID cursor and returns the oldest row as the next cursor', async () => {
    const newest = {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      senderUserId: userId,
      body: 'newer',
      createdAt: '2026-12-18T10:00:00.000Z',
    };
    const oldest = {
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      senderUserId: userId,
      body: 'older',
      createdAt: '2026-12-18T10:00:00.000Z',
    };
    query
      .mockResolvedValueOnce({ rows: [{ id: matchId }] })
      .mockResolvedValueOnce({ rows: [oldest, newest] });

    const result = await service.getMessages(matchId, userId, { limit: '2' });

    expect(result.items).toEqual([newest, oldest]);
    expect(result.nextCursor).toEqual({
      before: newest.createdAt,
      beforeId: newest.id,
    });
    const pageQuery = query.mock.calls[1][0] as string;
    expect(pageQuery).toContain('(created_at, id) < ($2::timestamptz, $3::uuid)');
    expect(query.mock.calls[1][1]).toEqual([matchId, null, null, 2]);
  });

  it('rejects access when the requester is not an active match member', async () => {
    query.mockResolvedValueOnce({ rows: [] });
    await expect(service.getMessages(matchId, userId, { limit: '30' }))
      .rejects.toThrow('Active match not found');
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('trims message bodies before persistence', async () => {
    query.mockResolvedValueOnce({
      rows: [{
        id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        senderUserId: userId,
        body: 'Hello',
        createdAt: '2026-12-18T10:00:00.000Z',
      }],
    });
    const result = await service.sendMessage(matchId, userId, { body: '  Hello  ' });
    expect(result.body).toBe('Hello');
    expect(query.mock.calls[0][1]).toEqual([matchId, userId, 'Hello']);
  });

  it('rejects whitespace-only messages', async () => {
    await expect(service.sendMessage(matchId, userId, { body: '   ' }))
      .rejects.toThrow('Message cannot be empty');
    expect(query).not.toHaveBeenCalled();
  });
});
