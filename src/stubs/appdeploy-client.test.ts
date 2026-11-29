import { describe, expect, it } from 'vitest';
import { api } from './appdeploy-client';

describe('local profile API stub', () => {
  it('returns and persists the completed profile in the backend response shape', async () => {
    const response = await api.put('/api/profile', {
      name: 'Preview User',
      phone: '09171234567',
      city: 'Quezon City',
      accountType: 'buyer',
      onboardingComplete: true,
    });

    expect(response.data.profile).toMatchObject({
      name: 'Preview User',
      phone: '09171234567',
      city: 'Quezon City',
      accountType: 'buyer',
      onboardingComplete: true,
    });

    const session = await api.get('/api/session');
    expect(session.data.profile).toMatchObject(response.data.profile);
  });
});
