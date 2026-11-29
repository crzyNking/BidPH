import { db, ws, requireAuth, json } from '@appdeploy/sdk';

type Subscription = {
  entity_type: string;
  entity_id: string;
  connection_id: string;
  user_id: string;
};

export async function removeSubscriptionsByConnection(connectionId: string) {
  const page = await db.list<Subscription>('entity_subscriptions', {
    limit: 1000,
    appdeploy_system_id: true,
  });
  const ids = page.items
    .filter(item => item.connection_id === connectionId)
    .map(item => item.__appdeploy_ddb_id);
  if (ids.length) await db.delete('entity_subscriptions', ids);
}

export async function notifySubscribers(
  entityType: string,
  entityId: string,
  payload: unknown,
  excludeConnectionId?: string
) {
  const page = await db.list<Subscription>('entity_subscriptions', {
    limit: 1000,
  });
  const targets = Array.from(
    new Set(
      page.items
        .filter(
          item => item.entity_type === entityType && item.entity_id === entityId
        )
        .map(item => item.connection_id)
        .filter(id => id !== excludeConnectionId)
    )
  );
  if (targets.length) {
    await ws.send(targets, {
      v: 1,
      type: 'entity.update',
      payload: {
        entity_type: entityType,
        entity_id: entityId,
        data: payload,
      },
    });
  }
}

export const realtimeSubscriptionRoutes = {
  'POST /api/subscriptions': [
    requireAuth(),
    async ({ body, user }) => {
      const data = (body || {}) as {
        entity_type?: string;
        entity_id?: string;
        connection_id?: string;
      };
      if (
        data.entity_type !== 'auction' ||
        !data.entity_id ||
        !data.connection_id
      ) {
        return json({ error: 'valid_auction_subscription_required' }, 400);
      }
      const [auction] = await db.get('auctions', [data.entity_id]);
      if (!auction) return json({ error: 'auction_not_found' }, 404);
      const [id] = await db.add('entity_subscriptions', [
        {
          entity_type: data.entity_type,
          entity_id: data.entity_id,
          connection_id: data.connection_id,
          user_id: user!.userId,
          created_at: Date.now(),
        },
      ]);
      return json({ ok: Boolean(id) });
    },
  ],
  'POST /api/subscriptions/remove': [
    requireAuth(),
    async ({ body, user }) => {
      const data = (body || {}) as {
        entity_type?: string;
        entity_id?: string;
        connection_id?: string;
      };
      if (!data.entity_type || !data.entity_id || !data.connection_id) {
        return json({ error: 'subscription_fields_required' }, 400);
      }
      const page = await db.list<Subscription>('entity_subscriptions', {
        limit: 1000,
        appdeploy_system_id: true,
      });
      const ids = page.items
        .filter(
          item =>
            item.entity_type === data.entity_type &&
            item.entity_id === data.entity_id &&
            item.connection_id === data.connection_id &&
            item.user_id === user!.userId
        )
        .map(item => item.__appdeploy_ddb_id);
      if (ids.length) await db.delete('entity_subscriptions', ids);
      return json({ ok: true });
    },
  ],
};
