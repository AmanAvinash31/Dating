import { Pool } from 'pg';
import { MediaService } from '../profiles/media.service';
import { DiscoveryService } from './discovery.service';

describe('DiscoveryService age assurance', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  let query: jest.Mock;
  let media: Pick<MediaService, 'createApprovedPhotoUrls'>;
  let service: DiscoveryService;
  const trustRisk = { recordActivity: jest.fn().mockResolvedValue({ flagged: false, score: 0 }) };

  beforeEach(() => {
    query = jest.fn();
    media = { createApprovedPhotoUrls: jest.fn() };
    service = new DiscoveryService(
      { query } as unknown as Pool,
      media as MediaService,
      trustRisk as any,
    );
  });

  it('fails closed when the account has not completed age assurance', async () => {
    query.mockResolvedValueOnce({
      rows: [{
        status: 'active',
        email_verified_at: new Date(),
        age_assurance_status: 'not_started',
      }],
    });

    await expect(service.getCandidates(userId, { limit: '20' }))
      .rejects.toThrow('Complete age verification before using discovery');
    expect(query).toHaveBeenCalledTimes(1);
    expect(media.createApprovedPhotoUrls).not.toHaveBeenCalled();
  });

  it('fails closed when the account is not active and email verified', async () => {
    query.mockResolvedValueOnce({
      rows: [{
        status: 'pending',
        email_verified_at: null,
        age_assurance_status: 'verified',
      }],
    });

    await expect(service.getCandidates(userId, { limit: '20' }))
      .rejects.toThrow('An active, email-verified account is required');
    expect(query).toHaveBeenCalledTimes(1);
  });
});
