import {
  router,
  json,
  requireAuth,
  requireRole,
  db,
  storage,
  notifications,
  increment,
  isAppDatabaseError,
  roles,
} from '@appdeploy/sdk';
import {
  notifySubscribers,
  realtimeSubscriptionRoutes,
} from './realtime-subscribers';

type Profile = {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  accountType: 'buyer' | 'seller';
  phone?: string;
  city?: string;
  onboardingComplete?: boolean;
  isSuspended: boolean;
  ratingSum: number;
  ratingCount: number;
  createdAt: number;
};

type Category = {
  id: string;
  name: string;
  active: boolean;
};

type Auction = {
  id: string;
  title: string;
  description: string;
  categoryId: string;
  categoryName: string;
  condition?: string;
  imagePaths: string[];
  sellerId: string;
  sellerName: string;
  startingBid: number;
  minIncrement: number;
  currentBid: number;
  highestBidderId: string | null;
  highestBidderName: string | null;
  bidCount: number;
  durationDays: number;
  startsAt: number | null;
  endAt: number | null;
  status: 'pending' | 'active' | 'ended' | 'rejected' | 'removed';
  createdAt: number;
  updatedAt: number;
  approvedAt?: number;
  endedAt?: number;
  winnerId?: string | null;
  winnerName?: string | null;
};

type Bid = {
  id: string;
  auctionId: string;
  bidderId: string;
  bidderName: string;
  amount: number;
  createdAt: number;
};

type SellerFeedback = {
  id: string;
  auctionId: string;
  sellerId: string;
  buyerId: string;
  rating: number;
  comment: string;
  createdAt: number;
};

const DEFAULT_CATEGORIES: Category[] = [
  { id: 'electronics', name: 'Electronics', active: true },
  { id: 'fashion', name: 'Fashion & Accessories', active: true },
  { id: 'home-living', name: 'Home & Living', active: true },
  { id: 'collectibles', name: 'Collectibles', active: true },
  { id: 'hobbies', name: 'Hobbies & Sports', active: true },
  { id: 'beauty', name: 'Beauty & Personal Care', active: true },
  { id: 'vehicles', name: 'Vehicles & Parts', active: true },
  { id: 'other', name: 'Other', active: true },
];

const now = () => Date.now();
const newId = () => crypto.randomUUID();
const userKey = (value: string) =>
  value.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/__+/g, '_');
const sellerTable = (userId: string) => 'seller_auctions_' + userKey(userId);
const watchlistTable = (userId: string) => 'watchlist_' + userKey(userId);
const userBidsTable = (userId: string) => 'user_bids_' + userKey(userId);
const winsTable = (userId: string) => 'user_wins_' + userKey(userId);
const notificationsTable = (userId: string) =>
  'notifications_' + userKey(userId);
const auctionBidsTable = (auctionId: string) =>
  'auction_bids_' + userKey(auctionId);
const BID_COOLDOWN_MS = 2500;
const MAX_BID_PHP = 1_000_000_000;
const ANTI_SNIPE_WINDOW_MS = 60_000;
const ANTI_SNIPE_EXTENSION_MS = 60_000;

function isWholePeso(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1;
}

async function ensureProfile(user: {
  userId: string;
  email?: string;
  name?: string;
  picture?: string;
}): Promise<Profile> {
  const [existing] = await db.get<Profile>('users', [user.userId], {
    consistent: true,
  });
  if (existing) return existing;

  const initial: Profile = {
    id: user.userId,
    name: (user.name || user.email?.split('@')[0] || 'BidPH member').slice(
      0,
      60
    ),
    email: user.email || '',
    avatarUrl: user.picture || '',
    accountType: 'buyer',
    phone: '',
    city: '',
    onboardingComplete: false,
    isSuspended: false,
    ratingSum: 0,
    ratingCount: 0,
    createdAt: now(),
  };
  await db.tx.add('users', [initial]);
  const [created] = await db.get<Profile>('users', [user.userId], {
    consistent: true,
  });
  if (!created) throw new Error('Unable to initialize account profile');
  return created;
}

const activeUser = async (ctx: { user?: { userId: string } }) => {
  const userId = ctx.user!.userId;
  const [profile] = await db.get<Profile>('users', [userId]);
  if (profile?.isSuspended) return json({ error: 'account_suspended' }, 403);
};

async function ensureCategories() {
  try {
    await db.tx.add('categories', DEFAULT_CATEGORIES);
  } catch {
    // Another first visitor may have initialized the fixed category IDs.
  }
}

async function getAuction(id: string): Promise<Auction | null> {
  const [auction] = await db.get<Auction>('auctions', [id], {
    consistent: true,
  });
  return auction;
}

async function withImageUrls<T extends { imagePaths?: string[] }>(
  records: T[]
) {
  const allPaths = records.flatMap(record => record.imagePaths || []);
  const urls = allPaths.length ? await storage.url(allPaths) : [];
  const urlMap = new Map(urls.map(item => [item.path, item.url]));
  return records.map(record => ({
    ...record,
    images: (record.imagePaths || [])
      .map(path => urlMap.get(path))
      .filter(Boolean),
  }));
}

async function writeAudit(
  actorId: string,
  action: string,
  targetId: string,
  details: Record<string, unknown> = {}
) {
  const [id] = await db.tx.add('audit_logs', [
    {
      id: newId(),
      actorId,
      action,
      targetId,
      details,
      createdAt: now(),
    },
  ]);
  if (!id) throw new Error('Audit record could not be saved');
}

async function sendPush(
  userId: string,
  title: string,
  body: string,
  url: string
) {
  try {
    await notifications.send({
      userIds: [userId],
      notification: { title, body, url },
      data: { source: 'bidph' },
      ttlSeconds: 86400,
    });
  } catch {
    // Persistent in-app notifications remain available if a device has not enabled push.
  }
}

async function finalizeAuction(auction: Auction): Promise<boolean> {
  if (auction.status !== 'active' || !auction.endAt || auction.endAt > now())
    return false;

  const endedAt = now();
  const closeOperation = db.tx.update(
    'auctions',
    [
      {
        id: auction.id,
        if: { status: 'active', endAt: auction.endAt },
        record: {
          status: 'ended',
          endedAt,
          winnerId: auction.highestBidderId,
          winnerName: auction.highestBidderName,
          updatedAt: endedAt,
        },
      },
    ],
    { patch: true }
  );

  const winnerId = auction.highestBidderId;
  const winnerRecords = winnerId
    ? ([
        db.tx.add(winsTable(winnerId), [
          {
            id: auction.id,
            auctionId: auction.id,
            title: auction.title,
            sellerId: auction.sellerId,
            finalBid: auction.currentBid,
            endedAt,
          },
        ]),
        db.tx.add(notificationsTable(winnerId), [
          {
            id: newId(),
            userId: winnerId,
            type: 'auction_won',
            title: 'You won the auction',
            message:
              'You won ' +
              auction.title +
              ' with a final bid of ₱' +
              auction.currentBid.toLocaleString('en-PH') +
              '.',
            auctionId: auction.id,
            read: false,
            createdAt: endedAt,
          },
        ]),
      ] as const)
    : [];

  try {
    if (winnerId) {
      await db.transact([closeOperation, winnerRecords[0], winnerRecords[1]]);
    } else {
      await db.transact([closeOperation]);
    }
  } catch (err: unknown) {
    if (
      isAppDatabaseError(err) &&
      (err.code === 'AppDatabaseConflict' ||
        err.code === 'AppDatabaseConditionFailed')
    ) {
      return false;
    }
    if (isAppDatabaseError(err) && err.code === 'AppDatabaseDuplicateId') {
      const latest = await getAuction(auction.id);
      return latest?.status === 'ended';
    }
    throw err;
  }

  await notifySubscribers('auction', auction.id, {
    auctionId: auction.id,
    status: 'ended',
    winnerId: auction.highestBidderId,
    winnerName: auction.highestBidderName,
    currentBid: auction.currentBid,
    endedAt,
  });

  if (auction.highestBidderId) {
    await sendPush(
      auction.highestBidderId,
      'Auction won',
      'You won ' +
        auction.title +
        '. Contact the seller to coordinate the next steps.',
      '#/auction/' + auction.id
    );
  }
  return true;
}

async function loadIndexedAuctions(table: string) {
  const page = await db.list<{ id: string; auctionId?: string }>(table, {
    limit: 100,
  });
  const ids = page.items.map(item => item.auctionId || item.id).filter(Boolean);
  if (!ids.length) return [];
  const records = await db.get<Auction>('auctions', ids);
  const valid = records.filter((item): item is Auction => Boolean(item));
  return withImageUrls(valid);
}

const routes = {
  'GET /api/_healthcheck': [
    async () => json({ ok: true, service: 'BidPH API' }),
  ],

  'GET /api/session': [
    requireAuth(),
    async ctx => {
      const profile = await ensureProfile(ctx.user!);
      const staffRole = await roles.get();
      return json({
        user: {
          userId: ctx.user!.userId,
          email: ctx.user!.email || profile.email,
          name: profile.name,
          picture: profile.avatarUrl,
        },
        profile,
        staffRole,
        isAdmin: staffRole?.role === 'owner' || staffRole?.role === 'admin',
      });
    },
  ],

  'PUT /api/profile': [
    requireAuth(),
    activeUser,
    async ctx => {
      const body = (ctx.body || {}) as {
        name?: string;
        accountType?: string;
        phone?: string;
        city?: string;
        onboardingComplete?: boolean;
      };
      const updates: Record<string, unknown> = {};
      if (typeof body.name === 'string') {
        const name = body.name.trim();
        if (name.length < 2 || name.length > 60)
          return json({ error: 'name_must_be_2_to_60_characters' }, 400);
        updates.name = name;
      }
      if (body.accountType === 'buyer' || body.accountType === 'seller') {
        updates.accountType = body.accountType;
      }
      if (typeof body.phone === 'string') {
        const phone = body.phone.trim().replace(/[\s().()-]/g, '');
        if (!/^(09\d{9}|\+639\d{9})$/.test(phone))
          return json({ error: 'enter_a_valid_ph_mobile_number' }, 400);
        updates.phone = phone;
      }
      if (typeof body.city === 'string') {
        const city = body.city.trim();
        if (city.length < 2 || city.length > 80)
          return json({ error: 'city_must_be_2_to_80_characters' }, 400);
        updates.city = city;
      }
      if (body.onboardingComplete === true) {
        const [current] = await db.get<Profile>('users', [ctx.user!.userId]);
        const completedName =
          typeof body.name === 'string' ? body.name.trim() : current?.name || '';
        const completedPhone =
          typeof body.phone === 'string' ? body.phone.trim() : current?.phone || '';
        const completedCity =
          typeof body.city === 'string' ? body.city.trim() : current?.city || '';
        const completedAccountType =
          body.accountType === 'buyer' || body.accountType === 'seller'
            ? body.accountType
            : current?.accountType;
        if (
          completedName.length < 2 ||
          completedPhone.length === 0 ||
          completedCity.length < 2 ||
          !completedAccountType
        )
          return json({ error: 'complete_all_profile_information' }, 400);
        updates.onboardingComplete = true;
      }
      if (!Object.keys(updates).length)
        return json({ error: 'no_valid_profile_changes' }, 400);
      const [saved] = await db.tx.update(
        'users',
        [
          {
            id: ctx.user!.userId,
            record: { ...updates, updatedAt: now() },
          },
        ],
        { patch: true }
      );
      if (!saved) return json({ error: 'profile_not_found' }, 404);
      const [profile] = await db.get<Profile>('users', [ctx.user!.userId]);
      return json({ profile });
    },
  ],

  'GET /api/categories': [
    async () => {
      await ensureCategories();
      const page = await db.list<Category>('categories', { limit: 60 });
      return json(
        page.items
          .filter(category => category.active)
          .sort((a, b) => a.name.localeCompare(b.name))
      );
    },
  ],

  'GET /api/auctions': [
    async ({ query }) => {
      const page = await db.list<Auction>('auctions', { limit: 100 });
      const all = page.items;
      const expired = all.filter(
        item => item.status === 'active' && item.endAt && item.endAt <= now()
      );
      for (const auction of expired) await finalizeAuction(auction);

      const search = (query.q || '').trim().toLowerCase();
      const category = query.category || '';
      const status = query.status === 'ended' ? 'ended' : 'active';
      const minPrice = Number(query.minPrice || 0);
      const maxPrice = Number(query.maxPrice || 0);
      let items = all.filter(item => {
        const currentStatus =
          item.status === 'active' && item.endAt && item.endAt <= now()
            ? 'ended'
            : item.status;
        if (currentStatus !== status) return false;
        if (category && item.categoryId !== category) return false;
        if (minPrice > 0 && item.currentBid < minPrice) return false;
        if (maxPrice > 0 && item.currentBid > maxPrice) return false;
        if (
          search &&
          !(item.title + ' ' + item.description + ' ' + item.categoryName)
            .toLowerCase()
            .includes(search)
        )
          return false;
        return true;
      });

      const sort = query.sort || 'ending';
      if (sort === 'newest') items.sort((a, b) => b.createdAt - a.createdAt);
      else if (sort === 'popular')
        items.sort((a, b) => b.bidCount - a.bidCount);
      else if (sort === 'price-low')
        items.sort((a, b) => a.currentBid - b.currentBid);
      else if (sort === 'price-high')
        items.sort((a, b) => b.currentBid - a.currentBid);
      else
        items.sort(
          (a, b) =>
            (a.endAt || Number.MAX_SAFE_INTEGER) -
            (b.endAt || Number.MAX_SAFE_INTEGER)
        );

      return json(await withImageUrls(items.slice(0, 60)));
    },
  ],

  'GET /api/auctions/:id': [
    async ({ params }) => {
      let auction = await getAuction(params.id);
      if (!auction) return json({ error: 'auction_not_found' }, 404);
      if (
        auction.status === 'active' &&
        auction.endAt &&
        auction.endAt <= now()
      ) {
        await finalizeAuction(auction);
        auction = await getAuction(params.id);
        if (!auction) return json({ error: 'auction_not_found' }, 404);
      }
      const [withUrls] = await withImageUrls([auction]);
      const [seller] = await db.get<Profile>('users', [auction.sellerId]);
      return json({
        auction: withUrls,
        seller: seller
          ? {
              id: seller.id,
              name: seller.name,
              avatarUrl: seller.avatarUrl,
              ratingAverage: seller.ratingCount
                ? seller.ratingSum / seller.ratingCount
                : null,
              ratingCount: seller.ratingCount || 0,
              memberSince: seller.createdAt,
            }
          : null,
      });
    },
  ],

  'GET /api/auctions/:id/bids': [
    async ({ params }) => {
      const auction = await getAuction(params.id);
      if (!auction) return json({ error: 'auction_not_found' }, 404);
      const page = await db.list<Bid>(auctionBidsTable(params.id), {
        limit: 50,
      });
      return json(page.items.sort((a, b) => b.createdAt - a.createdAt));
    },
  ],

  'POST /api/uploads': [
    requireAuth(),
    activeUser,
    async ctx => {
      const body = (ctx.body || {}) as {
        base64?: string;
        contentType?: string;
      };
      if (
        !body.base64 ||
        !body.contentType ||
        !['image/jpeg', 'image/png', 'image/webp'].includes(body.contentType)
      ) {
        return json({ error: 'upload_a_jpg_png_or_webp_image' }, 400);
      }
      if (body.base64.length > 4_500_000)
        return json({ error: 'image_too_large_after_compression' }, 413);
      const extension =
        body.contentType === 'image/png'
          ? 'png'
          : body.contentType === 'image/webp'
            ? 'webp'
            : 'jpg';
      const path =
        'auctions/' + ctx.user!.userId + '/' + newId() + '.' + extension;
      const [saved] = await storage.write([
        { path, content: body.base64, contentType: body.contentType },
      ]);
      if (!saved) return json({ error: 'image_upload_failed' }, 500);
      const [url] = await storage.url([path]);
      return json({ path, previewUrl: url?.url || '' });
    },
  ],

  'POST /api/auctions': [
    requireAuth(),
    activeUser,
    async ctx => {
      const body = (ctx.body || {}) as {
        title?: string;
        description?: string;
        categoryId?: string;
        condition?: string;
        imagePaths?: string[];
        startingBid?: number;
        minIncrement?: number;
        durationDays?: number;
      };
      const title = (body.title || '').trim();
      const description = (body.description || '').trim();
      if (title.length < 4 || title.length > 100)
        return json({ error: 'title_must_be_4_to_100_characters' }, 400);
      if (description.length < 20 || description.length > 5000)
        return json(
          { error: 'description_must_be_20_to_5000_characters' },
          400
        );
      if (!isWholePeso(body.startingBid) || !isWholePeso(body.minIncrement))
        return json({ error: 'bid_values_must_be_whole_pesos' }, 400);
      if (
        !Number.isInteger(body.durationDays) ||
        body.durationDays! < 1 ||
        body.durationDays! > 30
      ) {
        return json({ error: 'duration_must_be_1_to_30_days' }, 400);
      }
      const imagePaths = Array.isArray(body.imagePaths) ? body.imagePaths : [];
      if (imagePaths.length > 8)
        return json({ error: 'maximum_8_images' }, 400);
      if (
        imagePaths.some(
          path =>
            typeof path !== 'string' ||
            !path.startsWith('auctions/' + ctx.user!.userId + '/')
        )
      ) {
        return json({ error: 'invalid_image_reference' }, 400);
      }

      await ensureCategories();
      const [category] = await db.get<Category>('categories', [
        body.categoryId || '',
      ]);
      if (!category || !category.active)
        return json({ error: 'choose_an_active_category' }, 400);

      const profile = await ensureProfile(ctx.user!);
      const id = newId();
      const createdAt = now();
      const auction: Auction = {
        id,
        title,
        description,
        condition:
          typeof body.condition === 'string' && body.condition.trim()
            ? body.condition.trim().slice(0, 40)
            : undefined,
        categoryId: category.id,
        categoryName: category.name,
        imagePaths,
        sellerId: ctx.user!.userId,
        sellerName: profile.name,
        startingBid: body.startingBid,
        minIncrement: body.minIncrement,
        currentBid: body.startingBid,
        highestBidderId: null,
        highestBidderName: null,
        bidCount: 0,
        durationDays: body.durationDays!,
        startsAt: null,
        endAt: null,
        status: 'pending',
        createdAt,
        updatedAt: createdAt,
      };
      const operations = [
        db.tx.add('auctions', [auction]),
        db.tx.add(sellerTable(ctx.user!.userId), [
          {
            id,
            auctionId: id,
            createdAt,
          },
        ]),
        db.tx.update(
          'users',
          [
            {
              id: ctx.user!.userId,
              record: { accountType: 'seller', updatedAt: createdAt },
            },
          ],
          { patch: true }
        ),
      ];
      await db.transact(operations);
      return json(
        { auction, message: 'Your listing is waiting for admin approval.' },
        201
      );
    },
  ],

  'PUT /api/auctions/:id': [
    requireAuth(),
    activeUser,
    async ctx => {
      const auction = await getAuction(ctx.params.id);
      if (!auction) return json({ error: 'auction_not_found' }, 404);
      if (auction.sellerId !== ctx.user!.userId)
        return json({ error: 'not_your_listing' }, 403);
      if (
        !['pending', 'active'].includes(auction.status) ||
        auction.bidCount > 0
      ) {
        return json({ error: 'listing_can_no_longer_be_edited' }, 409);
      }
      const body = (ctx.body || {}) as {
        title?: string;
        description?: string;
        condition?: string;
        imagePaths?: string[];
        minIncrement?: number;
      };
      const patch: Record<string, unknown> = { updatedAt: now() };
      if (body.title !== undefined) {
        const title = body.title.trim();
        if (title.length < 4 || title.length > 100)
          return json({ error: 'invalid_title' }, 400);
        patch.title = title;
      }
      if (body.description !== undefined) {
        const description = body.description.trim();
        if (description.length < 20 || description.length > 5000)
          return json({ error: 'invalid_description' }, 400);
        patch.description = description;
      }
      if (body.condition !== undefined) {
        const condition = body.condition.trim();
        patch.condition = condition ? condition.slice(0, 40) : null;
      }
      if (body.minIncrement !== undefined) {
        if (!isWholePeso(body.minIncrement))
          return json({ error: 'invalid_minimum_increment' }, 400);
        patch.minIncrement = body.minIncrement;
      }
      if (body.imagePaths !== undefined) {
        if (
          !Array.isArray(body.imagePaths) ||
          body.imagePaths.length > 8 ||
          body.imagePaths.some(
            path => !path.startsWith('auctions/' + ctx.user!.userId + '/')
          )
        ) {
          return json({ error: 'invalid_images' }, 400);
        }
        patch.imagePaths = body.imagePaths;
      }
      const [saved] = await db.tx.update(
        'auctions',
        [
          {
            id: auction.id,
            if: {
              sellerId: ctx.user!.userId,
              bidCount: 0,
              status: auction.status,
            },
            record: patch,
          },
        ],
        { patch: true }
      );
      if (!saved) return json({ error: 'listing_changed_try_again' }, 409);
      return json({ ok: true, auction: await getAuction(auction.id) });
    },
  ],

  'POST /api/auctions/:id/withdraw': [
    requireAuth(),
    activeUser,
    async ctx => {
      const auction = await getAuction(ctx.params.id);
      if (!auction) return json({ error: 'auction_not_found' }, 404);
      if (auction.sellerId !== ctx.user!.userId)
        return json({ error: 'not_your_listing' }, 403);
      if (
        auction.bidCount > 0 ||
        !['pending', 'active'].includes(auction.status)
      ) {
        return json(
          { error: 'listing_cannot_be_withdrawn_after_bidding' },
          409
        );
      }
      const [updated] = await db.tx.update(
        'auctions',
        [
          {
            id: auction.id,
            if: {
              sellerId: ctx.user!.userId,
              bidCount: 0,
              status: auction.status,
            },
            record: { status: 'removed', updatedAt: now() },
          },
        ],
        { patch: true }
      );
      if (!updated) return json({ error: 'listing_changed_try_again' }, 409);
      await writeAudit(ctx.user!.userId, 'seller_withdrew_listing', auction.id);
      return json({ ok: true });
    },
  ],

  'POST /api/auctions/:id/bid': [
    requireAuth(),
    activeUser,
    async ctx => {
      const body = (ctx.body || {}) as { amount?: number; requestId?: string };
      const requestId = body.requestId || '';
      if (!/^[a-zA-Z0-9_-]{16,80}$/.test(requestId))
        return json({ error: 'invalid_bid_request_id' }, 400);

      const auction = await getAuction(ctx.params.id);
      if (!auction) return json({ error: 'auction_not_found' }, 404);
      if (auction.sellerId === ctx.user!.userId)
        return json({ error: 'sellers_cannot_bid_on_own_listings' }, 403);
      if (
        auction.status !== 'active' ||
        !auction.endAt ||
        auction.endAt <= now()
      ) {
        if (
          auction.status === 'active' &&
          auction.endAt &&
          auction.endAt <= now()
        )
          await finalizeAuction(auction);
        return json({ error: 'auction_is_not_live' }, 409);
      }
      if (!isWholePeso(body.amount))
        return json({ error: 'bid_must_be_a_whole_peso_amount' }, 400);
      if (body.amount > MAX_BID_PHP)
        return json({ error: 'bid_amount_too_large', maximumBid: MAX_BID_PHP }, 400);
      const minimumBid =
        auction.bidCount === 0
          ? auction.startingBid
          : auction.currentBid + auction.minIncrement;
      if (body.amount < minimumBid) {
        return json({ error: 'bid_too_low', minimumBid }, 400);
      }
      if (auction.highestBidderId === ctx.user!.userId)
        return json({ error: 'already_leading_this_auction' }, 409);

      const recentBids = await db.list<Bid>(auctionBidsTable(auction.id), {
        limit: 100,
      });
      const latestOwnBid = recentBids.items
        .filter(bid => bid.bidderId === ctx.user!.userId)
        .sort((a, b) => b.createdAt - a.createdAt)[0];
      if (
        latestOwnBid &&
        now() - latestOwnBid.createdAt < BID_COOLDOWN_MS
      ) {
        return json(
          {
            error: 'bid_cooldown',
            retryAfterSeconds: Math.ceil(
              (BID_COOLDOWN_MS - (now() - latestOwnBid.createdAt)) / 1000
            ),
          },
          429
        );
      }

      const profile = await ensureProfile(ctx.user!);
      const createdAt = now();
      const endAt =
        auction.endAt - createdAt <= ANTI_SNIPE_WINDOW_MS
          ? createdAt + ANTI_SNIPE_EXTENSION_MS
          : auction.endAt;
      const bid: Bid = {
        id: requestId,
        auctionId: auction.id,
        bidderId: ctx.user!.userId,
        bidderName: profile.name,
        amount: body.amount,
        createdAt,
      };
      const operations = [
        db.tx.add('bids', [bid]),
        db.tx.add(auctionBidsTable(auction.id), [bid]),
        db.tx.add(userBidsTable(ctx.user!.userId), [bid]),
        db.tx.update(
          'auctions',
          [
            {
              id: auction.id,
              if: {
                currentBid: auction.currentBid,
                bidCount: auction.bidCount,
                status: 'active',
                endAt: auction.endAt,
              },
              record: {
                currentBid: body.amount,
                highestBidderId: ctx.user!.userId,
                highestBidderName: profile.name,
                bidCount: increment(1),
                endAt,
                updatedAt: createdAt,
              },
            },
          ],
          { patch: true }
        ),
      ];

      let outbidUserId: string | null = null;
      if (
        auction.highestBidderId &&
        auction.highestBidderId !== ctx.user!.userId
      ) {
        outbidUserId = auction.highestBidderId;
        operations.push(
          db.tx.add(notificationsTable(outbidUserId), [
            {
              id: newId(),
              userId: outbidUserId,
              type: 'outbid',
              title: 'You have been outbid',
              message:
                'A new bid of ₱' +
                body.amount.toLocaleString('en-PH') +
                ' was placed on ' +
                auction.title +
                '.',
              auctionId: auction.id,
              read: false,
              createdAt,
            },
          ])
        );
      }

      try {
        await db.transact(operations);
      } catch (err: unknown) {
        if (
          isAppDatabaseError(err) &&
          (err.code === 'AppDatabaseDuplicateId' ||
            err.code === 'AppDatabaseUnknownOutcome')
        ) {
          const [prior] = await db.get<Bid>('bids', [requestId], {
            consistent: true,
          });
          if (
            prior &&
            prior.bidderId === ctx.user!.userId &&
            prior.auctionId === auction.id &&
            prior.amount === body.amount
          ) {
            return json({ ok: true, replayed: true, bid: prior });
          }
        }
        if (
          isAppDatabaseError(err) &&
          (err.code === 'AppDatabaseConflict' ||
            err.code === 'AppDatabaseConditionFailed')
        ) {
          const latest = await getAuction(auction.id);
          return json(
            {
              error: 'another_bid_was_accepted_first',
              minimumBid: latest
                ? latest.bidCount === 0
                  ? latest.startingBid
                  : latest.currentBid + latest.minIncrement
                : null,
            },
            409
          );
        }
        throw err;
      }

      await notifySubscribers('auction', auction.id, {
        auctionId: auction.id,
        currentBid: body.amount,
        highestBidderId: ctx.user!.userId,
        highestBidderName: profile.name,
        bidCount: auction.bidCount + 1,
        endAt,
        updatedAt: createdAt,
      });
      if (outbidUserId) {
        await sendPush(
          outbidUserId,
          'You have been outbid',
          'A higher bid was placed on ' + auction.title + '.',
          '#/auction/' + auction.id
        );
      }
      return json({
        ok: true,
        bid,
        currentBid: body.amount,
        minimumNextBid: body.amount + auction.minIncrement,
        endAt,
      });
    },
  ],

  'POST /api/watchlist/:id': [
    requireAuth(),
    activeUser,
    async ctx => {
      const auction = await getAuction(ctx.params.id);
      if (!auction) return json({ error: 'auction_not_found' }, 404);
      const [saved] = await db.tx.add(watchlistTable(ctx.user!.userId), [
        {
          id: auction.id,
          auctionId: auction.id,
          title: auction.title,
          addedAt: now(),
        },
      ]);
      return json({ ok: true, alreadyWatched: !saved });
    },
  ],

  'DELETE /api/watchlist/:id': [
    requireAuth(),
    activeUser,
    async ctx => {
      await db.delete(watchlistTable(ctx.user!.userId), [ctx.params.id]);
      return json({ ok: true });
    },
  ],

  'GET /api/me/watchlist': [
    requireAuth(),
    activeUser,
    async ctx =>
      json(await loadIndexedAuctions(watchlistTable(ctx.user!.userId))),
  ],

  'GET /api/me/listings': [
    requireAuth(),
    activeUser,
    async ctx => json(await loadIndexedAuctions(sellerTable(ctx.user!.userId))),
  ],

  'GET /api/me/bids': [
    requireAuth(),
    activeUser,
    async ctx => {
      const page = await db.list<Bid>(userBidsTable(ctx.user!.userId), {
        limit: 100,
      });
      const bids = page.items.sort((a, b) => b.createdAt - a.createdAt);
      const ids = [...new Set(bids.map(item => item.auctionId))];
      const records = ids.length
        ? await db.get<Auction>('auctions', ids)
        : [];
      const auctions = await withImageUrls(
        records.filter((item): item is Auction => Boolean(item))
      );
      const auctionMap = new Map(auctions.map(item => [item.id, item]));
      return json(
        bids.map(bid => {
          const auction = auctionMap.get(bid.auctionId);
          return {
            ...bid,
            auctionTitle: auction?.title || 'Auction',
            auctionImage: auction?.images?.[0] || '',
            auctionStatus: auction?.status || 'ended',
            categoryName: auction?.categoryName || '',
            endAt: auction?.endAt || null,
          };
        })
      );
    },
  ],

  'GET /api/me/wins': [
    requireAuth(),
    activeUser,
    async ctx => {
      const page = await db.list(winsTable(ctx.user!.userId), { limit: 100 });
      const ids = page.items.map(item => item.auctionId || item.id);
      if (!ids.length) return json([]);
      const records = await db.get<Auction>('auctions', ids);
      return json(
        await withImageUrls(
          records.filter((item): item is Auction => Boolean(item))
        )
      );
    },
  ],

  'GET /api/me/notifications': [
    requireAuth(),
    activeUser,
    async ctx => {
      const page = await db.list(notificationsTable(ctx.user!.userId), {
        limit: 100,
      });
      return json(
        page.items.sort((a, b) => Number(b.createdAt) - Number(a.createdAt))
      );
    },
  ],

  'PUT /api/me/notifications/:id/read': [
    requireAuth(),
    activeUser,
    async ctx => {
      const [updated] = await db.tx.update(
        notificationsTable(ctx.user!.userId),
        [
          {
            id: ctx.params.id,
            record: { read: true },
          },
        ],
        { patch: true }
      );
      return json({ ok: updated });
    },
  ],

  'PUT /api/me/notifications/read-all': [
    requireAuth(),
    activeUser,
    async ctx => {
      const page = await db.list<{ id: string; read?: boolean }>(
        notificationsTable(ctx.user!.userId),
        { limit: 100 }
      );
      const unread = page.items.filter(item => !item.read);
      if (!unread.length) return json({ ok: true, updated: 0 });
      await db.transact(
        unread.map(item =>
          db.tx.update(
            notificationsTable(ctx.user!.userId),
            [{ id: item.id, record: { read: true } }],
            { patch: true }
          )
        )
      );
      return json({ ok: true, updated: unread.length });
    },
  ],

  'POST /api/auctions/:id/report': [
    requireAuth(),
    activeUser,
    async ctx => {
      const auction = await getAuction(ctx.params.id);
      if (!auction) return json({ error: 'auction_not_found' }, 404);
      if (auction.sellerId === ctx.user!.userId)
        return json({ error: 'cannot_report_own_listing' }, 400);
      const body = (ctx.body || {}) as { reason?: string; details?: string };
      const reason = (body.reason || '').trim();
      const details = (body.details || '').trim();
      if (!reason || reason.length > 80)
        return json({ error: 'choose_a_report_reason' }, 400);
      const id = newId();
      await db.tx.add('reports', [
        {
          id,
          auctionId: auction.id,
          auctionTitle: auction.title,
          reporterId: ctx.user!.userId,
          reason,
          details: details.slice(0, 1000),
          status: 'open',
          createdAt: now(),
        },
      ]);
      return json({ ok: true }, 201);
    },
  ],

  'POST /api/auctions/:id/disputes': [
    requireAuth(),
    activeUser,
    async ctx => {
      const auction = await getAuction(ctx.params.id);
      if (!auction || auction.status !== 'ended')
        return json({ error: 'only_completed_auctions_can_be_disputed' }, 409);
      if (
        auction.sellerId !== ctx.user!.userId &&
        auction.winnerId !== ctx.user!.userId
      ) {
        return json(
          { error: 'only_the_seller_or_winner_can_open_a_dispute' },
          403
        );
      }
      const body = (ctx.body || {}) as { reason?: string; details?: string };
      const reason = (body.reason || '').trim();
      const details = (body.details || '').trim();
      if (reason.length < 4 || details.length < 20)
        return json(
          { error: 'provide_a_reason_and_at_least_20_characters_of_detail' },
          400
        );
      await db.tx.add('disputes', [
        {
          id: newId(),
          auctionId: auction.id,
          auctionTitle: auction.title,
          openedBy: ctx.user!.userId,
          otherParty:
            ctx.user!.userId === auction.sellerId
              ? auction.winnerId
              : auction.sellerId,
          reason: reason.slice(0, 100),
          details: details.slice(0, 2000),
          status: 'open',
          createdAt: now(),
        },
      ]);
      return json({ ok: true }, 201);
    },
  ],

  'POST /api/auctions/:id/feedback': [
    requireAuth(),
    activeUser,
    async ctx => {
      const auction = await getAuction(ctx.params.id);
      if (!auction || auction.status !== 'ended')
        return json({ error: 'auction_not_completed' }, 409);
      if (auction.winnerId !== ctx.user!.userId)
        return json({ error: 'only_the_winner_can_rate_the_seller' }, 403);
      const body = (ctx.body || {}) as { rating?: number; comment?: string };
      if (
        !Number.isInteger(body.rating) ||
        body.rating! < 1 ||
        body.rating! > 5
      )
        return json({ error: 'rating_must_be_1_to_5' }, 400);
      const comment = (body.comment || '').trim();
      const operations = [
        db.tx.add('seller_feedback', [
          {
            id: auction.id,
            auctionId: auction.id,
            sellerId: auction.sellerId,
            buyerId: ctx.user!.userId,
            rating: body.rating,
            comment: comment.slice(0, 500),
            createdAt: now(),
          },
        ]),
        db.tx.update(
          'users',
          [
            {
              id: auction.sellerId,
              record: {
                ratingSum: increment(body.rating!),
                ratingCount: increment(1),
              },
            },
          ],
          { patch: true }
        ),
      ];
      try {
        await db.transact(operations);
      } catch (err: unknown) {
        if (isAppDatabaseError(err) && err.code === 'AppDatabaseDuplicateId')
          return json({ error: 'feedback_already_submitted' }, 409);
        throw err;
      }
      return json({ ok: true });
    },
  ],

  'GET /api/sellers/:id': [
    async ({ params }) => {
      const [profile] = await db.get<Profile>('users', [params.id]);
      if (!profile) return json({ error: 'seller_not_found' }, 404);
      const page = await db.list(sellerTable(params.id), { limit: 100 });
      const ids = page.items.map(item => item.auctionId || item.id);
      const records = ids.length
        ? await db.get<Auction>('auctions', ids)
        : [];
      const listings = await withImageUrls(
        records.filter((item): item is Auction => Boolean(item))
      );
      const feedbackPage = await db.list<SellerFeedback>('seller_feedback', {
        limit: 100,
      });
      const feedback = feedbackPage.items
        .filter(item => item.sellerId === profile.id)
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 12)
        .map(item => ({
          id: item.id,
          rating: item.rating,
          comment: item.comment,
          createdAt: item.createdAt,
          auctionTitle:
            listings.find(auction => auction.id === item.auctionId)?.title ||
            'Completed auction',
        }));
      return json({
        id: profile.id,
        name: profile.name,
        avatarUrl: profile.avatarUrl,
        ratingAverage: profile.ratingCount
          ? profile.ratingSum / profile.ratingCount
          : null,
        ratingCount: profile.ratingCount || 0,
        completedSales: listings.filter(item => item.status === 'ended')
          .length,
        activeListings: listings.filter(
          item => item.status === 'active' && (item.endAt || 0) > now()
        ).length,
        memberSince: profile.createdAt,
        listings: listings.sort((a, b) => b.createdAt - a.createdAt),
        feedback,
      });
    },
  ],

  'GET /api/admin/overview': [
    requireAuth(),
    requireRole('admin'),
    activeUser,
    async () => {
      const [users, auctions, reports, disputes, logs] = await Promise.all([
        db.list('users', { limit: 100 }),
        db.list<Auction>('auctions', { limit: 100 }),
        db.list('reports', { limit: 100 }),
        db.list('disputes', { limit: 100 }),
        db.list('audit_logs', { limit: 12 }),
      ]);
      return json({
        profilesLoaded: users.items.length,
        listingsLoaded: auctions.items.length,
        pendingApproval: auctions.items.filter(
          item => item.status === 'pending'
        ).length,
        activeAuctions: auctions.items.filter(
          item => item.status === 'active' && (item.endAt || 0) > now()
        ).length,
        openReports: reports.items.filter(item => item.status === 'open')
          .length,
        openDisputes: disputes.items.filter(item => item.status === 'open')
          .length,
        recentActivity: logs.items.sort(
          (a, b) => Number(b.createdAt) - Number(a.createdAt)
        ),
      });
    },
  ],

  'GET /api/admin/auctions': [
    requireAuth(),
    requireRole('admin'),
    activeUser,
    async () => {
      const page = await db.list<Auction>('auctions', { limit: 100 });
      const items = page.items.sort((a, b) => b.createdAt - a.createdAt);
      return json(await withImageUrls(items));
    },
  ],

  'PUT /api/admin/auctions/:id': [
    requireAuth(),
    requireRole('admin'),
    activeUser,
    async ctx => {
      const auction = await getAuction(ctx.params.id);
      if (!auction) return json({ error: 'auction_not_found' }, 404);
      const body = (ctx.body || {}) as { action?: string; note?: string };
      const at = now();
      let patch: Record<string, unknown>;
      if (body.action === 'approve' && auction.status === 'pending') {
        patch = {
          status: 'active',
          startsAt: at,
          approvedAt: at,
          endAt: at + auction.durationDays * 86400000,
          updatedAt: at,
        };
      } else if (body.action === 'reject' && auction.status === 'pending') {
        patch = {
          status: 'rejected',
          moderationNote: (body.note || '').slice(0, 500),
          updatedAt: at,
        };
      } else if (
        body.action === 'remove' &&
        ['active', 'pending'].includes(auction.status)
      ) {
        patch = {
          status: 'removed',
          moderationNote: (body.note || '').slice(0, 500),
          updatedAt: at,
        };
      } else {
        return json({ error: 'invalid_moderation_transition' }, 409);
      }
      const [updated] = await db.tx.update(
        'auctions',
        [
          {
            id: auction.id,
            if: { status: auction.status },
            record: patch,
          },
        ],
        { patch: true }
      );
      if (!updated)
        return json({ error: 'listing_changed_refresh_and_retry' }, 409);
      await writeAudit(ctx.user!.userId, 'auction_' + body.action, auction.id, {
        note: body.note || '',
      });
      return json({ ok: true, auction: await getAuction(auction.id) });
    },
  ],

  'GET /api/admin/users': [
    requireAuth(),
    requireRole('admin'),
    activeUser,
    async () => {
      const page = await db.list<Profile>('users', { limit: 100 });
      return json(page.items.sort((a, b) => b.createdAt - a.createdAt));
    },
  ],

  'PUT /api/admin/users/:id': [
    requireAuth(),
    requireRole('admin'),
    activeUser,
    async ctx => {
      if (ctx.params.id === ctx.user!.userId)
        return json({ error: 'cannot_suspend_your_own_account' }, 400);
      const body = (ctx.body || {}) as { suspended?: boolean };
      if (typeof body.suspended !== 'boolean')
        return json({ error: 'suspended_boolean_required' }, 400);
      const [updated] = await db.tx.update(
        'users',
        [
          {
            id: ctx.params.id,
            record: { isSuspended: body.suspended, updatedAt: now() },
          },
        ],
        { patch: true }
      );
      if (!updated) return json({ error: 'user_not_found' }, 404);
      await writeAudit(
        ctx.user!.userId,
        body.suspended ? 'user_suspended' : 'user_reactivated',
        ctx.params.id
      );
      return json({ ok: true });
    },
  ],

  'GET /api/admin/reports': [
    requireAuth(),
    requireRole('admin'),
    activeUser,
    async () => {
      const page = await db.list('reports', { limit: 100 });
      return json(
        page.items.sort((a, b) => Number(b.createdAt) - Number(a.createdAt))
      );
    },
  ],

  'PUT /api/admin/reports/:id': [
    requireAuth(),
    requireRole('admin'),
    activeUser,
    async ctx => {
      const body = (ctx.body || {}) as { status?: string };
      if (!['reviewing', 'resolved', 'dismissed'].includes(body.status || ''))
        return json({ error: 'invalid_report_status' }, 400);
      const [updated] = await db.tx.update(
        'reports',
        [
          {
            id: ctx.params.id,
            record: {
              status: body.status,
              reviewedBy: ctx.user!.userId,
              reviewedAt: now(),
            },
          },
        ],
        { patch: true }
      );
      if (!updated) return json({ error: 'report_not_found' }, 404);
      await writeAudit(
        ctx.user!.userId,
        'report_' + body.status,
        ctx.params.id
      );
      return json({ ok: true });
    },
  ],

  'GET /api/admin/disputes': [
    requireAuth(),
    requireRole('admin'),
    activeUser,
    async () => {
      const page = await db.list('disputes', { limit: 100 });
      return json(
        page.items.sort((a, b) => Number(b.createdAt) - Number(a.createdAt))
      );
    },
  ],

  'PUT /api/admin/disputes/:id': [
    requireAuth(),
    requireRole('admin'),
    activeUser,
    async ctx => {
      const body = (ctx.body || {}) as { status?: string; resolution?: string };
      if (!['investigating', 'resolved', 'closed'].includes(body.status || ''))
        return json({ error: 'invalid_dispute_status' }, 400);
      const [updated] = await db.tx.update(
        'disputes',
        [
          {
            id: ctx.params.id,
            record: {
              status: body.status,
              resolution: (body.resolution || '').slice(0, 1500),
              reviewedBy: ctx.user!.userId,
              reviewedAt: now(),
            },
          },
        ],
        { patch: true }
      );
      if (!updated) return json({ error: 'dispute_not_found' }, 404);
      await writeAudit(
        ctx.user!.userId,
        'dispute_' + body.status,
        ctx.params.id
      );
      return json({ ok: true });
    },
  ],

  'POST /api/admin/categories': [
    requireAuth(),
    requireRole('admin'),
    activeUser,
    async ctx => {
      const body = (ctx.body || {}) as { name?: string };
      const name = (body.name || '').trim();
      if (name.length < 2 || name.length > 40)
        return json({ error: 'category_name_must_be_2_to_40_characters' }, 400);
      const id = name
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      if (!id) return json({ error: 'invalid_category_name' }, 400);
      try {
        const [created] = await db.tx.add('categories', [
          { id, name, active: true, createdAt: now() },
        ]);
        if (!created) return json({ error: 'category_already_exists' }, 409);
      } catch {
        return json({ error: 'category_already_exists' }, 409);
      }
      await writeAudit(ctx.user!.userId, 'category_created', id);
      return json({ ok: true, id, name }, 201);
    },
  ],

  'DELETE /api/admin/categories/:id': [
    requireAuth(),
    requireRole('admin'),
    activeUser,
    async ctx => {
      const [updated] = await db.tx.update(
        'categories',
        [
          {
            id: ctx.params.id,
            record: { active: false },
          },
        ],
        { patch: true }
      );
      if (!updated) return json({ error: 'category_not_found' }, 404);
      await writeAudit(ctx.user!.userId, 'category_archived', ctx.params.id);
      return json({ ok: true });
    },
  ],

  'GET /api/admin/audit-logs': [
    requireAuth(),
    requireRole('admin'),
    activeUser,
    async () => {
      const page = await db.list('audit_logs', { limit: 100 });
      return json(
        page.items.sort((a, b) => Number(b.createdAt) - Number(a.createdAt))
      );
    },
  ],
};

export const handler = router({
  ...routes,
  ...realtimeSubscriptionRoutes,
});

export const auctionCloseSweep = async (_event: {
  type: 'cron';
  name: string;
  invocationId: string;
  scheduledTime: string;
  invokedTime: string;
  payload?: Record<string, unknown>;
}) => {
  await db.tx.add('system_state', [
    { id: 'auction-close-cursor', nextToken: null },
  ]);
  const [cursor] = await db.get<{ id: string; nextToken: string | null }>(
    'system_state',
    ['auction-close-cursor'],
    { consistent: true }
  );
  const page = await db.list<Auction>('auctions', {
    limit: 100,
    nextToken: cursor?.nextToken || undefined,
  });

  for (const auction of page.items) {
    if (
      auction.status === 'active' &&
      auction.endAt &&
      auction.endAt <= now()
    ) {
      await finalizeAuction(auction);
    }
  }

  await db.tx.update(
    'system_state',
    [
      {
        id: 'auction-close-cursor',
        record: { nextToken: page.nextToken || null, updatedAt: now() },
      },
    ],
    { patch: true }
  );

  return { statusCode: 200 };
};
