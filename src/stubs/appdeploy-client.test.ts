import { describe, expect, it } from 'vitest';
import { api, auth } from './appdeploy-client';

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

  it('notifies auth listeners on signOut and signInWithRedirect', async () => {
    const events: Array<string | null> = [];
    const unsubscribe = auth.onAuthStateChanged(user => {
      events.push(user ? user.userId : null);
    });

    await auth.signOut();
    expect(await auth.getUser()).toBeNull();

    await auth.signInWithRedirect({
      userId: 'user-test',
      email: 'test@bidph.ph',
      name: 'Test Bidder',
    });
    const signedInUser = await auth.getUser();
    expect(signedInUser).toMatchObject({
      userId: 'user-test',
      email: 'test@bidph.ph',
      name: 'Test Bidder',
    });
    expect(events).toContain(null);
    expect(events).toContain('user-test');
    unsubscribe();
  });

  it('updates auction currentBid, bidCount, and bid history on bid', async () => {
    await auth.signInWithRedirect({
      userId: 'user-cj',
      email: 'cj.reyes@example.com',
      name: 'CJ Reyes',
    });

    const detailBefore = await api.get('/api/auctions/auc-2');
    const current = detailBefore.data.auction.currentBid;
    const minInc = detailBefore.data.auction.minIncrement;
    const nextBid = current + minInc;

    const bidRes = await api.post('/api/auctions/auc-2/bid', {
      amount: nextBid,
      requestId: 'test-bid-' + Date.now(),
    });
    expect(bidRes.data.ok).toBe(true);
    expect(bidRes.data.auction.currentBid).toBe(nextBid);

    const historyRes = await api.get('/api/auctions/auc-2/bids');
    expect(historyRes.data[0]).toMatchObject({
      auctionId: 'auc-2',
      amount: nextBid,
      bidderId: 'user-cj',
    });
  });

  it('adds and removes items from watchlist', async () => {
    await api.post('/api/watchlist/auc-4', {});
    const afterAdd = await api.get('/api/me/watchlist');
    expect(afterAdd.data.some((a: { id: string }) => a.id === 'auc-4')).toBe(true);

    await api.delete('/api/watchlist/auc-4');
    const afterRemove = await api.get('/api/me/watchlist');
    expect(afterRemove.data.some((a: { id: string }) => a.id === 'auc-4')).toBe(false);
  });

  it('allows seller to view winner contact and exchange handover messages', async () => {
    await auth.signInWithRedirect({
      userId: 'user-cj',
      email: 'cj.reyes@example.com',
      name: 'CJ Reyes',
    });

    const contact = await api.get('/api/auctions/auc-15/contact');
    expect(contact.data).toMatchObject({
      role: 'winner',
      name: 'Ana Villanueva',
    });
    expect(contact.data.email).toContain('@');

    const sent = await api.post('/api/auctions/auc-15/messages', {
      text: 'Hi Ana! Saturday at 2pm works great.',
    });
    expect(sent.data.text).toBe('Hi Ana! Saturday at 2pm works great.');

    const thread = await api.get('/api/auctions/auc-15/messages');
    expect(
      thread.data.some(
        (m: { text: string }) => m.text === 'Hi Ana! Saturday at 2pm works great.'
      )
    ).toBe(true);
  });
});
