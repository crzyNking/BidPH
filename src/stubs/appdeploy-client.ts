// Local development stub for @appdeploy/client.
// The real @appdeploy/client is only injected by the AppDeploy hosted runtime.
// This stub lets Vite build and serve the app locally with a small in-memory
// fixture set, so the interface can be inspected without the hosted backend.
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

const viewer: StubUser = {
  userId: 'user-cj',
  email: 'cj.reyes@example.com',
  name: 'CJ Reyes',
};

let signedIn = true;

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
    const height = 12 + ((hash >> index % 8) % 3) * 8;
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

const auctions: MockAuction[] = [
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
];

// Two listings the viewer is actively bidding on.
auctions[0].highestBidderId = viewer.userId;
auctions[0].highestBidderName = viewer.name || 'CJ Reyes';
auctions[1].highestBidderId = 'user-ana';
auctions[1].highestBidderName = 'Ana Villanueva';

const sellerProfile = {
  id: 'user-mara',
  name: 'Mara Santos',
  avatarUrl: '',
  ratingAverage: 4.8,
  ratingCount: 26,
  completedSales: 12,
  activeListings: 5,
  memberSince: now - day * 540,
  listings: auctions.filter(item => item.sellerId === 'user-mara'),
  feedback: [
    {
      id: 'fb-1',
      rating: 5,
      comment:
        'Mara packed everything beautifully and met me halfway for the handover. The lamp was exactly as described.',
      createdAt: now - day * 4,
      auctionTitle: 'Woven rattan pendant lamp',
    },
    {
      id: 'fb-2',
      rating: 5,
      comment:
        'Fast replies, honest condition notes, and a fair starting price. Would bid again.',
      createdAt: now - day * 12,
      auctionTitle: 'Vintage denim jacket, boxy fit',
    },
    {
      id: 'fb-3',
      rating: 4,
      comment:
        'Item was great. Pickup took a little coordination but Mara kept me updated the whole time.',
      createdAt: now - day * 28,
      auctionTitle: 'Handwoven abaca tote, natural undyed',
    },
  ],
};

const myListings = [
  auctions.find(item => item.id === 'auc-14')!,
  {
    ...auction(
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
  },
  {
    ...auction(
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
  },
];

const myBids = [
  {
    id: 'bid-1',
    auctionId: 'auc-1',
    bidderId: viewer.userId,
    bidderName: viewer.name,
    amount: 4850,
    createdAt: now - 26 * 60_000,
    auctionTitle: auctions[0].title,
    auctionImage: auctions[0].images[0],
    auctionStatus: 'active',
    categoryName: 'Electronics',
    endAt: auctions[0].endAt,
  },
  {
    id: 'bid-2',
    auctionId: 'auc-2',
    bidderId: viewer.userId,
    bidderName: viewer.name,
    amount: 1600,
    createdAt: now - 2 * hour,
    auctionTitle: auctions[1].title,
    auctionImage: auctions[1].images[0],
    auctionStatus: 'active',
    categoryName: 'Fashion',
    endAt: auctions[1].endAt,
  },
  {
    id: 'bid-3',
    auctionId: 'auc-9',
    bidderId: viewer.userId,
    bidderName: viewer.name || 'CJ Reyes',
    amount: 1900,
    createdAt: now - day * 2,
    auctionTitle: 'Woven rattan pendant lamp',
    auctionImage:
      auctions.find(item => item.id === 'auc-9')?.images[0] || '',
    auctionStatus: 'ended',
    categoryName: 'Home & Living',
    endAt: now - day,
  },
];

const myWins = auctions.filter(item => item.id === 'auc-9');

const myWatchlist = auctions.filter(item =>
  ['auc-3', 'auc-5', 'auc-8'].includes(item.id)
);

const noticeFixtures = [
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
];

const session = {
  user: viewer,
  profile: {
    id: viewer.userId,
    name: viewer.name,
    email: viewer.email,
    avatarUrl: '',
    accountType: 'buyer',
    phone: '',
    city: '',
    onboardingComplete: false,
    isSuspended: false,
    ratingSum: 22,
    ratingCount: 5,
    createdAt: now - day * 210,
  },
  staffRole: null,
  isAdmin: false,
};

const sellerSummary = (sellerId: string, sellerName: string) => ({
  id: sellerId,
  name: sellerName,
  avatarUrl: '',
  ratingAverage: sellerId === 'user-mara' ? 4.8 : 4.5,
  ratingCount: sellerId === 'user-mara' ? 26 : 11,
  memberSince: now - day * 400,
});

const findAuction = (id: string) => auctions.find(item => item.id === id);

const parseBody = (data: any) => (data && typeof data === 'object' ? data : {});

const handle = async (
  method: string,
  url: string,
  data?: any,
  config?: any
): Promise<ApiResponse<any>> => {
  await new Promise(resolve => setTimeout(resolve, 180));
  const [pathname, search = ''] = url.split('?');
  const query = new URLSearchParams(search);
  const params = config?.params || {};
  const getParam = (key: string) =>
    String(params[key] ?? query.get(key) ?? '');

  if (pathname === '/api/categories') return { data: categories };

  if (pathname === '/api/session') return { data: session };

  if (pathname === '/api/auctions' && method === 'GET') {
    const status = getParam('status') === 'ended' ? 'ended' : 'active';
    const q = getParam('q').trim().toLowerCase();
    const category = getParam('category');
    const min = Number(getParam('minPrice') || 0);
    const max = Number(getParam('maxPrice') || 0);
    let items = auctions.filter(item => {
      if (item.status !== status) return false;
      if (category && item.categoryId !== category) return false;
      if (min && item.currentBid < min) return false;
      if (max && item.currentBid > max) return false;
      if (q && !(item.title + ' ' + item.description).toLowerCase().includes(q))
        return false;
      return true;
    });
    const sort = getParam('sort') || 'ending';
    if (sort === 'newest') items = items.sort((a, b) => b.createdAt - a.createdAt);
    else if (sort === 'popular') items = items.sort((a, b) => b.bidCount - a.bidCount);
    else if (sort === 'price-low') items = items.sort((a, b) => a.currentBid - b.currentBid);
    else if (sort === 'price-high') items = items.sort((a, b) => b.currentBid - a.currentBid);
    else
      items = items.sort(
        (a, b) => (a.endAt || Infinity) - (b.endAt || Infinity)
      );
    return { data: items };
  }

  if (pathname === '/api/auctions' && method === 'POST') {
    const body = parseBody(data);
    const created = auction(
      'auc-new',
      String(body.title || 'New listing'),
      String(body.categoryId || categories[0].id),
      categories.find(item => item.id === body.categoryId)?.name ||
        categories[0].name,
      viewer.userId,
      viewer.name || 'CJ Reyes',
      Number(body.startingBid || 1000),
      0,
      null,
      'pending',
      'new'
    );
    auctions.unshift(created);
    myListings.unshift(created);
    return { data: created };
  }

  const auctionMatch = pathname.match(/^\/api\/auctions\/([^/]+)$/);
  if (auctionMatch) {
    const found = findAuction(auctionMatch[1]);
    if (!found) throw Object.assign(new Error('Auction not found'), { status: 404 });
    if (method === 'PUT') {
      Object.assign(found, parseBody(data), { updatedAt: Date.now() });
      return { data: found };
    }
    return {
      data: {
        auction: found,
        seller: sellerSummary(found.sellerId, found.sellerName),
      },
    };
  }

  const bidMatch = pathname.match(/^\/api\/auctions\/([^/]+)\/bids$/);
  if (bidMatch) {
    const found = findAuction(bidMatch[1]);
    if (!found) return { data: [] };
    return {
      data: myBids
        .filter(bid => bid.auctionId === found.id)
        .map(bid => ({
          id: bid.id,
          auctionId: bid.auctionId,
          bidderId: bid.bidderId,
          bidderName: bid.bidderName,
          amount: bid.amount,
          createdAt: bid.createdAt,
        })),
    };
  }

  if (/^\/api\/auctions\/[^/]+\/withdraw$/.test(pathname)) {
    const id = pathname.split('/')[3];
    const found = findAuction(id);
    if (found) found.status = 'removed';
    return { data: { ok: true } };
  }

  if (/^\/api\/auctions\/[^/]+\/(bid|feedback|report|disputes)$/.test(pathname)) {
    return { data: { ok: true } };
  }

  if (pathname === '/api/sellers/user-mara') return { data: sellerProfile };
  if (pathname.startsWith('/api/sellers/')) {
    const id = pathname.split('/').pop() || '';
    const found = auctions.find(item => item.sellerId === id);
    return {
      data: {
        ...sellerSummary(id, found?.sellerName || 'BidPH seller'),
        completedSales: auctions.filter(
          item => item.sellerId === id && item.status === 'ended'
        ).length,
        activeListings: auctions.filter(
          item => item.sellerId === id && item.status === 'active'
        ).length,
        listings: auctions.filter(item => item.sellerId === id),
        feedback: [],
      },
    };
  }

  if (pathname === '/api/me/listings') return { data: myListings };
  if (pathname === '/api/me/bids') return { data: myBids };
  if (pathname === '/api/me/wins') return { data: myWins };
  if (pathname === '/api/me/watchlist') return { data: myWatchlist };
  if (pathname === '/api/me/notifications') return { data: noticeFixtures };

  if (pathname.startsWith('/api/me/notifications')) {
    const body = parseBody(data);
    const id = pathname.split('/')[4];
    noticeFixtures.forEach(item => {
      if (item.id === id || pathname.endsWith('read-all')) item.read = true;
    });
    return { data: { ok: true, ...body } };
  }

  if (pathname === '/api/profile' && method === 'PUT') {
    const body = parseBody(data);
    session.profile.name = String(body.name || session.profile.name).trim();
    if (body.accountType === 'buyer' || body.accountType === 'seller')
      session.profile.accountType = body.accountType;
    if (typeof body.phone === 'string')
      session.profile.phone = body.phone;
    if (typeof body.city === 'string')
      session.profile.city = String(body.city).trim();
    if (body.onboardingComplete === true)
      session.profile.onboardingComplete = true;
    return { data: { profile: session.profile } };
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
    return Promise.resolve(signedIn ? viewer : null);
  },
  signInWithRedirect: () => {
    signedIn = true;
    return Promise.resolve();
  },
  signOut: () => {
    signedIn = false;
    return Promise.resolve();
  },
  onAuthStateChanged: (callback: (user: StubUser | null) => void) => {
    callback(signedIn ? viewer : null);
    return () => undefined;
  },
};

const ws = {
  connect: (_options?: any) => {
    warn('ws.connect — realtime sockets are not available locally.');
    return {
      connectionId: 'local-live' as string | null,
      ready: Promise.resolve(),
      onMessage: (_handler: (message: unknown) => void) => undefined,
      onClose: (_handler: () => void) => undefined,
      onError: (_handler: () => void) => undefined,
      disconnect: () => undefined,
    };
  },
};

const notifications = {
  subscribe: () => Promise.resolve(),
  onMessage: (_handler: () => void) => {
    return () => undefined;
  },
};

export { api, auth, notifications, ws };
export default { api, auth, notifications, ws };
