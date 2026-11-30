// Local development stub for @appdeploy/client.
// The real @appdeploy/client is only injected by the AppDeploy hosted runtime.
// This stub lets Vite build and serve the app locally with a stateful,
// localStorage-persisted marketplace so auth, bidding, watchlist, listings,
// notifications, and realtime updates all work end-to-end.
// It is only aliased when APPDEPLOY_LOCAL_STUB=1.

/* eslint-disable @typescript-eslint/no-explicit-any */

const warn = (label: string, ...details: unknown[]) => {
  // eslint-disable-next-line no-console
  console.warn(`[appdeploy-stub] ${label}`, ...details);
};

export type ApiResponse<T = any> = { data: T };

export type StubUser = {
  userId: string;
  email?: string;
  name?: string;
  picture?: string;
};

export type SignInOptions = {
  email?: string;
  name?: string;
  provider?: 'google' | 'email';
  accountType?: 'buyer' | 'seller';
  userId?: string;
  isAdmin?: boolean;
};

const STORAGE_KEY = 'bidph_local_state_v1';
const ANTI_SNIPE_WINDOW_MS = 60_000;
const ANTI_SNIPE_EXTENSION_MS = 60_000;
const BID_COOLDOWN_MS = 2500;

const now = Date.now();
const hour = 3_600_000;
const day = 86_400_000;

const artPalettes = [
  { a: '#e9efff', b: '#c7d7ff', ink: '#22418f', accent: '#2257ee' },
  { a: '#f6efe4', b: '#e5d1b0', ink: '#5a4426', accent: '#b07a2a' },
  { a: '#eaf4ef', b: '#c4e0d1', ink: '#1f5c44', accent: '#16865d' },
  { a: '#f7ecec', b: '#eac9c9', ink: '#7a3038', accent: '#c33c48' },
  { a: '#eef0f4', b: '#d3d9e2', ink: '#2c3a50', accent: '#54657f' },
];

// Deterministic editorial artwork keeps local previews independent of the network.
const photo = (seed: string) => {
  let hash = 7;
  for (const ch of seed) hash = (hash * 33 + ch.charCodeAt(0)) % 100000;
  const palette = artPalettes[hash % artPalettes.length];
  const lot = String((hash % 89) + 10).padStart(2, '0');
  const cx = 240 + (hash % 420);
  const cy = 200 + (hash % 250);
  const radius = 170 + (hash % 110);
  const barcode = Array.from({ length: 16 }, (_, index) => {
    const x = 640 + index * 12;
    const height = 12 + ((hash >> (index % 8)) % 3) * 8;
    return `<line x1="${x}" y1="620" x2="${x}" y2="${620 + height}"/>`;
  }).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 720">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="${palette.a}"/>
        <stop offset="1" stop-color="${palette.b}"/>
      </linearGradient>
    </defs>
    <rect width="900" height="720" fill="url(#g)"/>
    <circle cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="${palette.accent}" stroke-opacity=".34" stroke-width="1.5"/>
    <circle cx="${cx}" cy="${cy}" r="${Math.round(radius * 0.62)}" fill="${palette.accent}" fill-opacity=".08"/>
    <path d="M0 548 L900 296" stroke="${palette.ink}" stroke-opacity=".16" stroke-width="1"/>
    <rect x="58" y="52" width="92" height="28" rx="4" fill="${palette.ink}" fill-opacity=".08"/>
    <text x="72" y="71" font-family="monospace" font-size="11" letter-spacing="2" fill="${palette.ink}">BIDPH</text>
    <text x="58" y="618" font-family="Georgia, serif" font-size="78" fill="${palette.ink}" fill-opacity=".82">Lot ${lot}</text>
    <text x="60" y="654" font-family="monospace" font-size="11" letter-spacing="3" fill="${palette.ink}" fill-opacity=".55">ONE GOOD FIND</text>
    <g stroke="${palette.ink}" stroke-opacity=".34">${barcode}</g>
  </svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
};

const categories = [
  { id: 'cat-electronics', name: 'Electronics', active: true },
  { id: 'cat-home', name: 'Home & Living', active: true },
  { id: 'cat-fashion', name: 'Fashion', active: true },
  { id: 'cat-collectibles', name: 'Collectibles', active: true },
  { id: 'cat-art', name: 'Art & Prints', active: true },
  { id: 'cat-music', name: 'Music & Media', active: true },
];

type MockAuction = {
  id: string;
  title: string;
  description: string;
  categoryId: string;
  categoryName: string;
  condition?: string;
  images: string[];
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
  winnerId?: string | null;
  winnerName?: string | null;
};

type MockBid = {
  id: string;
  auctionId: string;
  bidderId: string;
  bidderName: string;
  amount: number;
  createdAt: number;
};

const auction = (
  id: string,
  title: string,
  categoryId: string,
  categoryName: string,
  sellerId: string,
  sellerName: string,
  currentBid: number,
  bidCount: number,
  endAt: number | null,
  status: MockAuction['status'] = 'active',
  seed = id
): MockAuction => ({
  id,
  title,
  description:
    'Well cared for and ready for a new home. Includes everything shown in the photos, with minor signs of use noted honestly. Happy to answer questions before the auction closes — handover and payment are arranged directly with the winning bidder.',
  categoryId,
  categoryName,
  images: [photo(seed), photo(seed + '-b'), photo(seed + '-c')],
  imagePaths: ['mock/' + seed, 'mock/' + seed + '-b', 'mock/' + seed + '-c'],
  sellerId,
  sellerName,
  startingBid: Math.round(currentBid * 0.6),
  minIncrement: 50,
  currentBid,
  highestBidderId: bidCount ? 'user-ana' : null,
  highestBidderName: bidCount ? 'Ana Villanueva' : null,
  bidCount,
  durationDays: 7,
  startsAt: now - day * 2,
  endAt,
  status,
  createdAt: now - day * 2,
  updatedAt: now - hour,
  winnerId: status === 'ended' ? 'user-ana' : null,
  winnerName: status === 'ended' ? 'Ana Villanueva' : null,
});

const defaultViewer: StubUser = {
  userId: 'user-cj',
  email: 'cj.reyes@example.com',
  name: 'CJ Reyes',
};

const createInitialAuctions = (): MockAuction[] => {
  const list: MockAuction[] = [
    auction(
      'auc-1',
      'Vintage film camera with leather case',
      'cat-electronics',
      'Electronics',
      'user-mara',
      'Mara Santos',
      4850,
      14,
      now + 42 * 60_000,
      'active',
      'camera'
    ),
    auction(
      'auc-2',
      'Handwoven abaca tote, natural undyed',
      'cat-fashion',
      'Fashion',
      'user-mara',
      'Mara Santos',
      1750,
      6,
      now + 3 * hour,
      'active',
      'tote'
    ),
    auction(
      'auc-3',
      'Mid-century teak side table',
      'cat-home',
      'Home & Living',
      'user-lito',
      'Lito Cruz',
      6200,
      9,
      now + 9 * hour,
      'active',
      'table'
    ),
    auction(
      'auc-4',
      'Signed first-edition poetry collection',
      'cat-collectibles',
      'Collectibles',
      'user-mara',
      'Mara Santos',
      3100,
      21,
      now + day,
      'active',
      'books'
    ),
    auction(
      'auc-5',
      'Original risograph print, edition of 30',
      'cat-art',
      'Art & Prints',
      'user-lito',
      'Lito Cruz',
      2400,
      4,
      now + day * 2,
      'active',
      'print'
    ),
    auction(
      'auc-6',
      'Sealed vinyl reissue, 180g',
      'cat-music',
      'Music & Media',
      'user-mara',
      'Mara Santos',
      1350,
      11,
      now + day * 3,
      'active',
      'vinyl'
    ),
    auction(
      'auc-7',
      'Hand-thrown stoneware dinner set',
      'cat-home',
      'Home & Living',
      'user-mara',
      'Mara Santos',
      5200,
      0,
      now + day * 4,
      'active',
      'pottery'
    ),
    auction(
      'auc-8',
      'Mechanical keyboard, lubed switches',
      'cat-electronics',
      'Electronics',
      'user-lito',
      'Lito Cruz',
      3900,
      7,
      now + day * 5,
      'active',
      'keyboard'
    ),
    auction(
      'auc-14',
      'Woven capiz shell chandelier',
      'cat-home',
      'Home & Living',
      'user-cj',
      'CJ Reyes',
      3400,
      0,
      now + day * 3,
      'active',
      'capiz'
    ),
    auction(
      'auc-12',
      'Brass desk lamp, restored wiring',
      'cat-home',
      'Home & Living',
      'user-cj',
      'CJ Reyes',
      2200,
      0,
      null,
      'pending',
      'desklamp'
    ),
    auction(
      'auc-13',
      'Set of four espresso cups',
      'cat-home',
      'Home & Living',
      'user-cj',
      'CJ Reyes',
      1200,
      5,
      now + day * 2,
      'active',
      'cups'
    ),
    auction(
      'auc-9',
      'Woven rattan pendant lamp',
      'cat-home',
      'Home & Living',
      'user-mara',
      'Mara Santos',
      2100,
      13,
      now - day,
      'ended',
      'lamp'
    ),
    auction(
      'auc-10',
      'Vintage denim jacket, boxy fit',
      'cat-fashion',
      'Fashion',
      'user-mara',
      'Mara Santos',
      1900,
      8,
      now - day * 3,
      'ended',
      'denim'
    ),
    auction(
      'auc-11',
      'Collector pin set, 1990s',
      'cat-collectibles',
      'Collectibles',
      'user-lito',
      'Lito Cruz',
      850,
      3,
      now - day * 5,
      'ended',
      'pins'
    ),
    auction(
      'auc-15',
      'Vintage Seiko 5 automatic watch',
      'cat-collectibles',
      'Collectibles',
      'user-cj',
      'CJ Reyes',
      5400,
      9,
      now - 4 * hour,
      'ended',
      'watch'
    ),
  ];

  list[0].highestBidderId = defaultViewer.userId;
  list[0].highestBidderName = defaultViewer.name || 'CJ Reyes';
  list[1].highestBidderId = 'user-ana';
  list[1].highestBidderName = 'Ana Villanueva';
  list[11].winnerId = defaultViewer.userId;
  list[11].winnerName = defaultViewer.name || 'CJ Reyes';
  list[14].highestBidderId = 'user-ana';
  list[14].highestBidderName = 'Ana Villanueva';
  list[14].winnerId = 'user-ana';
  list[14].winnerName = 'Ana Villanueva';
  return list;
};

const createInitialBids = (initialAuctions: MockAuction[]): Record<string, MockBid[]> => {
  const map: Record<string, MockBid[]> = {};
  for (const item of initialAuctions) {
    if (item.bidCount > 0) {
      map[item.id] = [
        {
          id: `seed-bid-${item.id}-1`,
          auctionId: item.id,
          bidderId: item.highestBidderId || 'user-ana',
          bidderName: item.highestBidderName || 'Ana Villanueva',
          amount: item.currentBid,
          createdAt: now - 24 * 60_000,
        },
        {
          id: `seed-bid-${item.id}-0`,
          auctionId: item.id,
          bidderId: 'user-paolo',
          bidderName: 'Paolo Mendoza',
          amount: Math.max(item.startingBid, item.currentBid - item.minIncrement * 2),
          createdAt: now - 95 * 60_000,
        },
      ];
    } else {
      map[item.id] = [];
    }
  }
  map['auc-2'] = [
    {
      id: 'seed-bid-auc-2-top',
      auctionId: 'auc-2',
      bidderId: 'user-ana',
      bidderName: 'Ana Villanueva',
      amount: 1750,
      createdAt: now - 12 * 60_000,
    },
    {
      id: 'bid-2',
      auctionId: 'auc-2',
      bidderId: defaultViewer.userId,
      bidderName: defaultViewer.name || 'CJ Reyes',
      amount: 1600,
      createdAt: now - 2 * hour,
    },
  ];
  return map;
};

const createInitialState = () => {
  const initialAuctions = createInitialAuctions();
  return {
    signedIn: true,
    viewer: { ...defaultViewer },
    profile: {
      id: defaultViewer.userId,
      name: defaultViewer.name || 'CJ Reyes',
      email: defaultViewer.email || 'cj.reyes@example.com',
      avatarUrl: '',
      accountType: 'buyer' as 'buyer' | 'seller',
      phone: '',
      city: '',
      onboardingComplete: false,
      isSuspended: false,
      ratingSum: 22,
      ratingCount: 5,
      createdAt: now - day * 210,
    },
    isAdmin: false,
    auctions: initialAuctions,
    bidsByAuction: createInitialBids(initialAuctions),
    watchlistIds: ['auc-3', 'auc-5', 'auc-8'],
    notices: [
      {
        id: 'note-1',
        title: 'You were outbid',
        message: 'A new bid of ₱1,750 arrived on the abaca tote.',
        type: 'outbid',
        auctionId: 'auc-2',
        read: false,
        createdAt: now - 12 * 60_000,
      },
      {
        id: 'note-2',
        title: 'Your listing is live',
        message: 'Hand-thrown stoneware dinner set is now accepting bids.',
        type: 'listing',
        auctionId: 'auc-7',
        read: false,
        createdAt: now - 2 * hour,
      },
      {
        id: 'note-3',
        title: 'You won an auction',
        message: 'Woven rattan pendant lamp closed at ₱2,100.',
        type: 'win',
        auctionId: 'auc-9',
        read: true,
        createdAt: now - day,
      },
    ],
    feedbacks: [
      {
        id: 'fb-1',
        sellerId: 'user-mara',
        rating: 5,
        comment:
          'Mara packed everything beautifully and met me halfway for the handover. The lamp was exactly as described.',
        createdAt: now - day * 4,
        auctionTitle: 'Woven rattan pendant lamp',
      },
      {
        id: 'fb-2',
        sellerId: 'user-mara',
        rating: 5,
        comment:
          'Fast replies, honest condition notes, and a fair starting price. Would bid again.',
        createdAt: now - day * 12,
        auctionTitle: 'Vintage denim jacket, boxy fit',
      },
      {
        id: 'fb-3',
        sellerId: 'user-mara',
        rating: 4,
        comment:
          'Item was great. Pickup took a little coordination but Mara kept me updated the whole time.',
        createdAt: now - day * 28,
        auctionTitle: 'Handwoven abaca tote, natural undyed',
      },
    ],
    reports: [] as any[],
    disputes: [] as any[],
    messagesByAuction: {
      'auc-15': [
        {
          id: 'msg-seed-1',
          auctionId: 'auc-15',
          senderId: 'user-ana',
          senderName: 'Ana Villanueva',
          text: 'Hi CJ! Excited to pick up the Seiko 5. Are you available around Makati or BGC this weekend?',
          createdAt: now - 2 * hour,
        },
      ],
      'auc-9': [
        {
          id: 'msg-seed-2',
          auctionId: 'auc-9',
          senderId: 'user-mara',
          senderName: 'Mara Santos',
          text: 'Congratulations on winning the rattan pendant lamp! Let me know your preferred pickup or courier option.',
          createdAt: now - 16 * hour,
        },
      ],
    } as Record<string, Array<{
      id: string;
      auctionId: string;
      senderId: string;
      senderName: string;
      text: string;
      createdAt: number;
    }>>,
  };
};

type StubState = ReturnType<typeof createInitialState>;

const canUseStorage = () => {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
};

const loadState = (): StubState => {
  const fallback = createInitialState();
  if (!canUseStorage()) return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      ...fallback,
      ...parsed,
      viewer: { ...fallback.viewer, ...(parsed.viewer || {}) },
      profile: { ...fallback.profile, ...(parsed.profile || {}) },
      auctions: Array.isArray(parsed.auctions) ? parsed.auctions : fallback.auctions,
      bidsByAuction: parsed.bidsByAuction || fallback.bidsByAuction,
      watchlistIds: Array.isArray(parsed.watchlistIds)
        ? parsed.watchlistIds
        : fallback.watchlistIds,
      notices: Array.isArray(parsed.notices) ? parsed.notices : fallback.notices,
      messagesByAuction: parsed.messagesByAuction || fallback.messagesByAuction,
    };
  } catch {
    return fallback;
  }
};

const state: StubState = loadState();

const persistState = () => {
  if (!canUseStorage()) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors in local preview mode.
  }
};

const authListeners = new Set<(user: StubUser | null) => void>();
const wsMessageListeners = new Set<(message: unknown) => void>();
const notificationListeners = new Set<() => void>();
const lastBidAtByUserAuction = new Map<string, number>();

const notifyAuthListeners = () => {
  const current = state.signedIn ? { ...state.viewer } : null;
  authListeners.forEach(cb => {
    try {
      cb(current);
    } catch {
      // ignore listener errors
    }
  });
};

const emitWsEvent = (payload: unknown) => {
  wsMessageListeners.forEach(cb => {
    try {
      cb(payload);
    } catch {
      // ignore listener errors
    }
  });
};

const emitNotificationEvent = () => {
  notificationListeners.forEach(cb => {
    try {
      cb();
    } catch {
      // ignore listener errors
    }
  });
};

const makeError = (code: string, status: number, extra?: Record<string, unknown>) => {
  const err: any = new Error(code);
  err.status = status;
  err.response = { status, data: { error: code, ...(extra || {}) } };
  return err;
};

const sellerSummary = (sellerId: string, sellerName: string) => ({
  id: sellerId,
  name: sellerName,
  avatarUrl: '',
  ratingAverage: sellerId === 'user-mara' ? 4.8 : 4.6,
  ratingCount: sellerId === 'user-mara' ? 26 : 11,
  memberSince: now - day * 400,
});

const findAuction = (id: string) => state.auctions.find(item => item.id === id);
const parseBody = (data: any) => (data && typeof data === 'object' ? data : {});

const recordBidOnAuction = (
  found: MockAuction,
  bidderId: string,
  bidderName: string,
  amount: number,
  requestId: string
) => {
  const createdAt = Date.now();
  const previousLeaderId = found.highestBidderId;
  const previousEndAt = found.endAt;
  const extended =
    Boolean(found.endAt) &&
    (found.endAt as number) - createdAt <= ANTI_SNIPE_WINDOW_MS;
  const nextEndAt = extended ? createdAt + ANTI_SNIPE_EXTENSION_MS : found.endAt;

  found.currentBid = amount;
  found.highestBidderId = bidderId;
  found.highestBidderName = bidderName;
  found.bidCount += 1;
  found.endAt = nextEndAt;
  found.updatedAt = createdAt;

  const bid: MockBid = {
    id: requestId || 'bid-' + createdAt,
    auctionId: found.id,
    bidderId,
    bidderName,
    amount,
    createdAt,
  };
  if (!state.bidsByAuction[found.id]) state.bidsByAuction[found.id] = [];
  state.bidsByAuction[found.id].unshift(bid);

  if (previousLeaderId && previousLeaderId !== bidderId) {
    if (previousLeaderId === state.viewer.userId) {
      state.notices.unshift({
        id: 'note-' + createdAt,
        title: 'You were outbid',
        message: `${bidderName} bid ₱${amount.toLocaleString('en-PH')} on ${found.title}.`,
        type: 'outbid',
        auctionId: found.id,
        read: false,
        createdAt,
      });
      emitNotificationEvent();
    }
  } else if (bidderId === state.viewer.userId) {
    state.notices.unshift({
      id: 'note-' + createdAt,
      title: extended ? 'Bid leading · Clock extended' : 'Bid leading',
      message: `Your ₱${amount.toLocaleString('en-PH')} bid on ${found.title} is in the lead.${
        extended ? ' Anti-sniping added 60s.' : ''
      }`,
      type: 'bid',
      auctionId: found.id,
      read: false,
      createdAt,
    });
    emitNotificationEvent();
  }

  emitWsEvent({
    type: 'bid_placed',
    auctionId: found.id,
    currentBid: found.currentBid,
    bidCount: found.bidCount,
    highestBidderId: found.highestBidderId,
    highestBidderName: found.highestBidderName,
    endAt: found.endAt,
    extended: Boolean(extended && nextEndAt !== previousEndAt),
    bid,
  });

  persistState();
  return { bid, extended };
};

const handle = async (
  method: string,
  url: string,
  data?: any,
  config?: any
): Promise<ApiResponse<any>> => {
  await new Promise(resolve => setTimeout(resolve, 120));
  const [pathname, search = ''] = url.split('?');
  const query = new URLSearchParams(search);
  const params = config?.params || {};
  const getParam = (key: string) =>
    String(params[key] ?? query.get(key) ?? '');

  if (pathname === '/api/categories') return { data: categories };

  if (pathname === '/api/session') {
    if (!state.signedIn) throw makeError('unauthenticated', 401);
    return {
      data: {
        user: { ...state.viewer },
        profile: { ...state.profile },
        staffRole: state.isAdmin ? 'admin' : null,
        isAdmin: state.isAdmin,
      },
    };
  }

  if (pathname === '/api/auctions' && method === 'GET') {
    const status = getParam('status') === 'ended' ? 'ended' : 'active';
    const q = getParam('q').trim().toLowerCase();
    const category = getParam('category');
    const min = Number(getParam('minPrice') || 0);
    const max = Number(getParam('maxPrice') || 0);
    let items = state.auctions.filter(item => {
      if (item.status !== status) return false;
      if (category && item.categoryId !== category) return false;
      if (min && item.currentBid < min) return false;
      if (max && item.currentBid > max) return false;
      if (q && !(item.title + ' ' + item.description).toLowerCase().includes(q))
        return false;
      return true;
    });
    const sort = getParam('sort') || 'ending';
    if (sort === 'newest') items = [...items].sort((a, b) => b.createdAt - a.createdAt);
    else if (sort === 'popular') items = [...items].sort((a, b) => b.bidCount - a.bidCount);
    else if (sort === 'price-low') items = [...items].sort((a, b) => a.currentBid - b.currentBid);
    else if (sort === 'price-high') items = [...items].sort((a, b) => b.currentBid - a.currentBid);
    else
      items = [...items].sort(
        (a, b) => (a.endAt || Infinity) - (b.endAt || Infinity)
      );
    return { data: items };
  }

  if (pathname === '/api/auctions' && method === 'POST') {
    if (!state.signedIn) throw makeError('unauthenticated', 401);
    const body = parseBody(data);
    const id = 'auc-' + Date.now().toString(36);
    const startingBid = Math.max(50, Math.round(Number(body.startingBid || 1000)));
    const minIncrement = Math.max(10, Math.round(Number(body.minIncrement || 50)));
    const durationDays = Math.max(1, Math.min(14, Number(body.durationDays || 7)));
    const images = Array.isArray(body.images) && body.images.length
      ? body.images.map((img: any) => (typeof img === 'string' ? img : img?.previewUrl || photo(id)))
      : [photo(id), photo(id + '-b')];
    const created: MockAuction = {
      id,
      title: String(body.title || 'New listing').trim(),
      description: String(body.description || 'Listed via BidPH Seller Studio.').trim(),
      condition:
        typeof body.condition === 'string' && body.condition.trim()
          ? body.condition.trim().slice(0, 40)
          : undefined,
      categoryId: String(body.categoryId || categories[0].id),
      categoryName:
        categories.find(item => item.id === body.categoryId)?.name ||
        categories[0].name,
      images,
      imagePaths: Array.isArray(body.imagePaths) ? body.imagePaths : ['mock/' + id],
      sellerId: state.viewer.userId,
      sellerName: state.profile.name || state.viewer.name || 'CJ Reyes',
      startingBid,
      minIncrement,
      currentBid: startingBid,
      highestBidderId: null,
      highestBidderName: null,
      bidCount: 0,
      durationDays,
      startsAt: Date.now(),
      endAt: Date.now() + durationDays * day,
      status: 'active',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      winnerId: null,
      winnerName: null,
    };
    state.auctions.unshift(created);
    state.bidsByAuction[id] = [];
    state.notices.unshift({
      id: 'note-' + Date.now(),
      title: 'Listing published',
      message: `${created.title} is now live for bidding.`,
      type: 'listing',
      auctionId: created.id,
      read: false,
      createdAt: Date.now(),
    });
    persistState();
    return { data: created };
  }

  const auctionMatch = pathname.match(/^\/api\/auctions\/([^/]+)$/);
  if (auctionMatch) {
    const found = findAuction(auctionMatch[1]);
    if (!found) throw makeError('auction_not_found', 404);
    if (method === 'PUT') {
      const body = parseBody(data);
      Object.assign(found, body, { updatedAt: Date.now() });
      persistState();
      return { data: found };
    }
    return {
      data: {
        auction: found,
        seller: sellerSummary(found.sellerId, found.sellerName),
      },
    };
  }

  const bidListMatch = pathname.match(/^\/api\/auctions\/([^/]+)\/bids$/);
  if (bidListMatch) {
    const found = findAuction(bidListMatch[1]);
    if (!found) return { data: [] };
    return {
      data: (state.bidsByAuction[found.id] || []).slice(0, 50),
    };
  }

  const placeBidMatch = pathname.match(/^\/api\/auctions\/([^/]+)\/bid$/);
  if (placeBidMatch && method === 'POST') {
    if (!state.signedIn) throw makeError('unauthenticated', 401);
    const found = findAuction(placeBidMatch[1]);
    if (!found) throw makeError('auction_not_found', 404);
    if (found.sellerId === state.viewer.userId) {
      throw makeError('sellers_cannot_bid_on_own_listings', 403);
    }
    if (found.status !== 'active' || (found.endAt && found.endAt <= Date.now())) {
      throw makeError('auction_is_not_live', 409);
    }
    const body = parseBody(data);
    const amount = Number(body.amount);
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      throw makeError('bid_must_be_a_whole_peso_amount', 400);
    }
    const minimumBid =
      found.bidCount === 0 ? found.startingBid : found.currentBid + found.minIncrement;
    if (amount < minimumBid) {
      throw makeError('bid_too_low', 400, { minimumBid });
    }
    if (found.highestBidderId === state.viewer.userId) {
      throw makeError('already_leading_this_auction', 409);
    }
    const cooldownKey = `${state.viewer.userId}:${found.id}`;
    const lastBidAt = lastBidAtByUserAuction.get(cooldownKey) || 0;
    if (Date.now() - lastBidAt < BID_COOLDOWN_MS) {
      throw makeError('bid_cooldown', 429);
    }
    lastBidAtByUserAuction.set(cooldownKey, Date.now());

    const result = recordBidOnAuction(
      found,
      state.viewer.userId,
      state.profile.name || state.viewer.name || 'CJ Reyes',
      amount,
      String(body.requestId || 'bid-' + Date.now())
    );
    return {
      data: {
        ok: true,
        auction: found,
        bid: result.bid,
        extended: result.extended,
      },
    };
  }

  const simulateBidMatch = pathname.match(/^\/api\/auctions\/([^/]+)\/simulate-bid$/);
  if (simulateBidMatch && method === 'POST') {
    const found = findAuction(simulateBidMatch[1]);
    if (!found) throw makeError('auction_not_found', 404);
    if (found.status !== 'active') throw makeError('auction_is_not_live', 409);
    const rivalPool = [
      { id: 'user-ana', name: 'Ana Villanueva' },
      { id: 'user-paolo', name: 'Paolo Mendoza' },
      { id: 'user-bea', name: 'Bea Soriano' },
    ].filter(r => r.id !== found.highestBidderId && r.id !== found.sellerId);
    const rival = rivalPool[Math.floor(Math.random() * rivalPool.length)] || {
      id: 'user-ana',
      name: 'Ana Villanueva',
    };
    const nextMin =
      found.bidCount === 0 ? found.startingBid : found.currentBid + found.minIncrement;
    const stepMultiplier = Math.random() > 0.65 ? 2 : 1;
    const amount = nextMin + (stepMultiplier - 1) * found.minIncrement;
    const result = recordBidOnAuction(
      found,
      rival.id,
      rival.name,
      amount,
      'rival-' + Date.now().toString(36)
    );
    return { data: { ok: true, auction: found, bid: result.bid, extended: result.extended } };
  }

  const messagesMatch = pathname.match(/^\/api\/auctions\/([^/]+)\/messages$/);
  if (messagesMatch) {
    if (!state.signedIn) throw makeError('unauthenticated', 401);
    const found = findAuction(messagesMatch[1]);
    if (!found) throw makeError('auction_not_found', 404);
    if (method === 'GET') {
      return { data: state.messagesByAuction[found.id] || [] };
    }
    if (method === 'POST') {
      const body = parseBody(data);
      const text = String(body.text || '').trim();
      if (!text) throw makeError('message_required', 400);
      const msg = {
        id: 'msg-' + Date.now().toString(36),
        auctionId: found.id,
        senderId: state.viewer.userId,
        senderName: state.profile.name || state.viewer.name || 'CJ Reyes',
        text,
        createdAt: Date.now(),
      };
      if (!state.messagesByAuction[found.id]) state.messagesByAuction[found.id] = [];
      state.messagesByAuction[found.id].push(msg);
      persistState();
      return { data: msg };
    }
  }

  const contactMatch = pathname.match(/^\/api\/auctions\/([^/]+)\/contact$/);
  if (contactMatch && method === 'GET') {
    if (!state.signedIn) throw makeError('unauthenticated', 401);
    const found = findAuction(contactMatch[1]);
    if (!found) throw makeError('auction_not_found', 404);
    const isSeller = found.sellerId === state.viewer.userId;
    const isWinner = found.winnerId === state.viewer.userId;
    if (!isSeller && !isWinner) throw makeError('forbidden', 403);
    const directory: Record<string, { email: string; phone: string; city: string }> = {
      'user-ana': {
        email: 'ana.villanueva@example.com',
        phone: '+63 917 555 0142',
        city: 'Makati City',
      },
      'user-mara': {
        email: 'mara.santos@example.com',
        phone: '+63 918 555 0198',
        city: 'Quezon City',
      },
      'user-lito': {
        email: 'lito.cruz@example.com',
        phone: '+63 917 555 0175',
        city: 'Pasig City',
      },
      'user-paolo': {
        email: 'paolo.mendoza@example.com',
        phone: '+63 919 555 0114',
        city: 'Taguig BGC',
      },
    };
    const counterpartyId = isSeller ? found.winnerId : found.sellerId;
    const counterpartyName = isSeller
      ? found.winnerName || 'Winning bidder'
      : found.sellerName;
    const info = (counterpartyId && directory[counterpartyId]) || {
      email:
        counterpartyName.toLowerCase().replace(/[^a-z0-9]+/g, '.') +
        '@example.com',
      phone: '+63 917 555 0180',
      city: 'Metro Manila',
    };
    return {
      data: {
        role: isSeller ? 'winner' : 'seller',
        id: counterpartyId,
        name: counterpartyName,
        ...info,
      },
    };
  }

  const closeNowMatch = pathname.match(/^\/api\/auctions\/([^/]+)\/close-now$/);
  if (closeNowMatch && method === 'POST') {
    const found = findAuction(closeNowMatch[1]);
    if (!found) throw makeError('auction_not_found', 404);
    found.status = 'ended';
    found.endAt = Date.now();
    found.winnerId = found.highestBidderId;
    found.winnerName = found.highestBidderName;
    if (found.winnerId) {
      state.notices.unshift({
        id: 'note-win-' + Date.now(),
        title:
          found.winnerId === state.viewer.userId
            ? 'You won an auction!'
            : 'Auction closed with a winner',
        message: `${found.title} closed at ₱${found.currentBid.toLocaleString('en-PH')}.`,
        type: 'win',
        auctionId: found.id,
        read: false,
        createdAt: Date.now(),
      });
      emitNotificationEvent();
    }
    persistState();
    return { data: { ok: true, auction: found } };
  }

  if (/^\/api\/auctions\/[^/]+\/withdraw$/.test(pathname)) {
    const id = pathname.split('/')[3];
    const found = findAuction(id);
    if (found) {
      found.status = 'removed';
      persistState();
    }
    return { data: { ok: true } };
  }

  const feedbackMatch = pathname.match(/^\/api\/auctions\/([^/]+)\/feedback$/);
  if (feedbackMatch && method === 'POST') {
    const found = findAuction(feedbackMatch[1]);
    const body = parseBody(data);
    if (found) {
      state.feedbacks.unshift({
        id: 'fb-' + Date.now(),
        sellerId: found.sellerId,
        rating: Number(body.rating || 5),
        comment: String(body.comment || '').trim(),
        createdAt: Date.now(),
        auctionTitle: found.title,
      });
      persistState();
    }
    return { data: { ok: true } };
  }

  if (/^\/api\/auctions\/[^/]+\/report$/.test(pathname) && method === 'POST') {
    state.reports.unshift({
      id: 'rep-' + Date.now(),
      auctionId: pathname.split('/')[3],
      ...parseBody(data),
      createdAt: Date.now(),
    });
    persistState();
    return { data: { ok: true } };
  }

  if (/^\/api\/auctions\/[^/]+\/disputes$/.test(pathname) && method === 'POST') {
    state.disputes.unshift({
      id: 'disp-' + Date.now(),
      auctionId: pathname.split('/')[3],
      ...parseBody(data),
      status: 'open',
      createdAt: Date.now(),
    });
    persistState();
    return { data: { ok: true } };
  }

  if (pathname.startsWith('/api/sellers/')) {
    const id = pathname.split('/').pop() || '';
    const sellerAuctions = state.auctions.filter(item => item.sellerId === id);
    const sellerFeedback = state.feedbacks.filter(fb => fb.sellerId === id);
    const name =
      id === 'user-mara'
        ? 'Mara Santos'
        : sellerAuctions[0]?.sellerName || 'BidPH seller';
    return {
      data: {
        ...sellerSummary(id, name),
        completedSales: sellerAuctions.filter(item => item.status === 'ended').length,
        activeListings: sellerAuctions.filter(item => item.status === 'active').length,
        listings: sellerAuctions,
        feedback: sellerFeedback,
      },
    };
  }

  if (pathname === '/api/me/listings') {
    return {
      data: state.auctions.filter(item => item.sellerId === state.viewer.userId),
    };
  }

  if (pathname === '/api/me/bids') {
    const mine: any[] = [];
    for (const [auctionId, bids] of Object.entries(state.bidsByAuction)) {
      const target = findAuction(auctionId);
      if (!target) continue;
      for (const bid of bids) {
        if (bid.bidderId === state.viewer.userId) {
          mine.push({
            ...bid,
            auctionTitle: target.title,
            auctionImage: target.images[0] || '',
            auctionStatus: target.status,
            categoryName: target.categoryName,
            endAt: target.endAt,
            isLeading: target.highestBidderId === state.viewer.userId,
          });
        }
      }
    }
    return { data: mine.sort((a, b) => b.createdAt - a.createdAt) };
  }

  if (pathname === '/api/me/wins') {
    return {
      data: state.auctions.filter(
        item => item.status === 'ended' && item.winnerId === state.viewer.userId
      ),
    };
  }

  if (pathname === '/api/me/watchlist') {
    return {
      data: state.auctions.filter(item => state.watchlistIds.includes(item.id)),
    };
  }

  if (pathname === '/api/me/notifications') return { data: state.notices };

  if (pathname.startsWith('/api/me/notifications')) {
    const body = parseBody(data);
    const id = pathname.split('/')[4];
    state.notices.forEach(item => {
      if (item.id === id || pathname.endsWith('read-all')) item.read = true;
    });
    persistState();
    return { data: { ok: true, ...body } };
  }

  if (pathname === '/api/profile' && method === 'PUT') {
    const body = parseBody(data);
    state.profile.name = String(body.name || state.profile.name).trim();
    state.viewer.name = state.profile.name;
    if (body.accountType === 'buyer' || body.accountType === 'seller')
      state.profile.accountType = body.accountType;
    if (typeof body.phone === 'string') state.profile.phone = body.phone;
    if (typeof body.city === 'string')
      state.profile.city = String(body.city).trim();
    if (body.onboardingComplete === true) state.profile.onboardingComplete = true;
    persistState();
    notifyAuthListeners();
    return { data: { profile: state.profile } };
  }

  if (pathname === '/api/uploads') {
    const body = parseBody(data);
    return {
      data: {
        path: 'mock/upload-' + Date.now(),
        previewUrl: body.base64
          ? `data:${body.contentType || 'image/jpeg'};base64,${body.base64}`
          : photo('upload'),
      },
    };
  }

  if (pathname.startsWith('/api/watchlist/')) {
    const id = pathname.split('/').pop() || '';
    if (method === 'DELETE') {
      state.watchlistIds = state.watchlistIds.filter(item => item !== id);
    } else if (id && !state.watchlistIds.includes(id)) {
      state.watchlistIds.push(id);
    }
    persistState();
    return { data: { ok: true } };
  }

  if (pathname === '/api/admin/auctions') {
    return { data: state.auctions };
  }
  if (pathname === '/api/admin/reports') return { data: state.reports };
  if (pathname === '/api/admin/disputes') return { data: state.disputes };
  if (pathname.startsWith('/api/admin/auctions/')) {
    const parts = pathname.split('/');
    const id = parts[4];
    const action = parts[5];
    const found = findAuction(id);
    if (found) {
      if (action === 'approve') {
        found.status = 'active';
        found.startsAt = Date.now();
        found.endAt = Date.now() + found.durationDays * day;
      } else if (action === 'reject') {
        found.status = 'rejected';
      } else if (action === 'remove') {
        found.status = 'removed';
      }
      persistState();
    }
    return { data: { ok: true } };
  }
  if (pathname.startsWith('/api/admin/')) {
    return { data: [] };
  }

  warn(`Unhandled mock request ${method} ${pathname}`);
  return { data: { ok: true } };
};

function createHttpClient(baseLabel: string) {
  const call = (method: string, url: string, data?: any, config?: any) => {
    if (baseLabel !== 'api') {
      warn(`${baseLabel} ${method}`, url);
    }
    return handle(method, url, data, config);
  };
  return {
    get: <T = any>(url: string, config?: any) =>
      call('GET', url, undefined, config) as Promise<ApiResponse<T>>,
    post: <T = any>(url: string, data?: any, config?: any) =>
      call('POST', url, data, config) as Promise<ApiResponse<T>>,
    put: <T = any>(url: string, data?: any, config?: any) =>
      call('PUT', url, data, config) as Promise<ApiResponse<T>>,
    delete: <T = any>(url: string, config?: any) =>
      call('DELETE', url, undefined, config) as Promise<ApiResponse<T>>,
    patch: <T = any>(url: string, data?: any, config?: any) =>
      call('PATCH', url, data, config) as Promise<ApiResponse<T>>,
  };
}

const api = createHttpClient('api');

const auth = {
  getUser: (): Promise<StubUser | null> => {
    return Promise.resolve(state.signedIn ? { ...state.viewer } : null);
  },
  signInWithPassword: (email: string, password: string) => {
    if (!email.includes('@') || password.length < 6)
      return Promise.reject(makeError('invalid_credentials', 400));
    state.signedIn = true;
    state.viewer.email = email.trim();
    state.profile.email = email.trim();
    persistState();
    notifyAuthListeners();
    return Promise.resolve();
  },
  signUpWithPassword: (
    email: string,
    password: string,
    metadata?: Record<string, unknown>
  ) => {
    if (!email.includes('@') || password.length < 6)
      return Promise.reject(makeError('weak_password', 400));
    state.signedIn = true;
    state.viewer.email = email.trim();
    state.profile.email = email.trim();
    if (typeof metadata?.name === 'string') {
      state.viewer.name = metadata.name as string;
      state.profile.name = metadata.name as string;
    }
    if (metadata?.accountType === 'seller' || metadata?.accountType === 'buyer') {
      state.profile.accountType = metadata.accountType as 'buyer' | 'seller';
    }
    persistState();
    notifyAuthListeners();
    return Promise.resolve({ needsEmailConfirmation: false });
  },
  resetPasswordForEmail: (email: string, _redirectTo: string) => {
    if (!email.includes('@'))
      return Promise.reject(makeError('invalid_email', 400));
    return Promise.resolve();
  },
  updatePassword: (password: string) => {
    if (password.length < 6)
      return Promise.reject(makeError('weak_password', 400));
    return Promise.resolve();
  },
  signInWithRedirect: (options?: SignInOptions) => {
    state.signedIn = true;
    if (options?.userId) state.viewer.userId = options.userId;
    if (options?.email) {
      state.viewer.email = options.email.trim();
      state.profile.email = state.viewer.email;
    }
    if (options?.name) {
      state.viewer.name = options.name.trim();
      state.profile.name = state.viewer.name;
    }
    if (options?.accountType) {
      state.profile.accountType = options.accountType;
    }
    if (typeof options?.isAdmin === 'boolean') {
      state.isAdmin = options.isAdmin;
    }
    state.profile.id = state.viewer.userId;
    persistState();
    notifyAuthListeners();
    return Promise.resolve();
  },
  signOut: () => {
    state.signedIn = false;
    persistState();
    notifyAuthListeners();
    return Promise.resolve();
  },
  onAuthStateChanged: (
    callback: (user: StubUser | null, event?: string) => void
  ) => {
    authListeners.add(callback);
    callback(state.signedIn ? { ...state.viewer } : null);
    return () => {
      authListeners.delete(callback);
    };
  },
};

const ws = {
  connect: (_options?: any) => {
    const handlers = new Set<(message: unknown) => void>();
    const relay = (msg: unknown) => {
      handlers.forEach(h => h(msg));
    };
    wsMessageListeners.add(relay);
    return {
      connectionId: 'local-live' as string | null,
      ready: Promise.resolve(),
      onMessage: (handler: (message: unknown) => void) => {
        handlers.add(handler);
      },
      onClose: (_handler: () => void) => undefined,
      onError: (_handler: () => void) => undefined,
      disconnect: () => {
        wsMessageListeners.delete(relay);
        handlers.clear();
      },
    };
  },
};

const notifications = {
  subscribe: () => Promise.resolve(),
  onMessage: (handler: () => void) => {
    notificationListeners.add(handler);
    return () => {
      notificationListeners.delete(handler);
    };
  },
};

export const isDemoMode = true;
export { api, auth, notifications, ws };
export default { api, auth, notifications, ws, isDemoMode };
