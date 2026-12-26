import type {
  AdminOverviewData,
  ArticleCategory,
  ArticleDetail,
  ArticleSummary,
  CreatorDashboardData,
  CreditLedgerEntry,
  CreditPackage,
  CreditTransaction,
  PaymentTransaction,
  ReferralDashboardData,
  UnlockedArticleRecord,
  UserProfile,
  WalletSummary,
} from '../types/mms.ts';

let memoryToken: string | null = null;

export function setAuthToken(token: string | null) {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }

  const response = await fetch(path, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || `Request failed (${response.status})`) as Error & {
      status?: number;
      data?: Record<string, unknown>;
    };
    error.status = response.status;
    error.data = data;
    throw error;
  }
  return data as T;
}

export interface AuthResponse {
  token: string;
  user: UserProfile;
  wallet: WalletSummary;
}

export interface PublicSettings {
  creditValueNaira: number;
  categoryCredits: Record<ArticleCategory, number>;
  minWithdrawalNaira: number;
  withdrawalDay: string;
  referrerBonusCredits: number;
  referredWelcomeCredits: number;
}

export interface ResolvedReferralInfo {
  valid: boolean;
  referralCode: string;
  referrerName: string;
  referrerBonusCredits: number;
  referredWelcomeCredits: number;
  officialDomain: string;
}

export const api = {
  getPublicSettings: () => apiFetch<PublicSettings>('/api/settings/public'),
  getPackages: () => apiFetch<{ packages: CreditPackage[] }>('/api/packages'),

  resolveReferralCode: (code: string) =>
    apiFetch<ResolvedReferralInfo>(`/api/referrals/resolve/${encodeURIComponent(code)}`),

  getMyReferrals: () => apiFetch<ReferralDashboardData>('/api/referrals/me'),

  register: (body: {
    name: string;
    email: string;
    password: string;
    role: 'reader' | 'publisher' | 'creator';
    referralCode?: string;
  }) => apiFetch<AuthResponse>('/api/auth/register', { method: 'POST', body: JSON.stringify(body) }),

  login: (body: { email: string; password: string }) =>
    apiFetch<AuthResponse>('/api/auth/login', { method: 'POST', body: JSON.stringify(body) }),

  demoLogin: (demoUserId: string) =>
    apiFetch<AuthResponse>('/api/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ demoUserId }),
    }),

  me: () => apiFetch<{ user: UserProfile; wallet: WalletSummary }>('/api/auth/me'),

  getArticles: () => apiFetch<{ articles: ArticleSummary[]; settings: PublicSettings }>('/api/articles'),

  getArticle: (id: string) => apiFetch<{ article: ArticleDetail }>(`/api/articles/${encodeURIComponent(id)}`),

  unlockArticle: (id: string) =>
    apiFetch<{
      alreadyUnlocked: boolean;
      readingTxId: string;
      creditsCharged?: number;
      wallet: WalletSummary;
      article: ArticleDetail;
    }>(`/api/articles/${encodeURIComponent(id)}/unlock`, { method: 'POST' }),

  restoreArticleOnError: (id: string, readingTxId: string) =>
    apiFetch<{ restoredCredits: number; wallet: WalletSummary; message: string }>(
      `/api/articles/${encodeURIComponent(id)}/restore-on-error`,
      { method: 'POST', body: JSON.stringify({ readingTxId }) }
    ),

  initiatePayment: (packageId: string, paymentMethod: string) =>
    apiFetch<{
      payment: {
        id: string;
        transactionRef: string;
        packageId: string;
        packageName: string;
        amountNaira: number;
        creditsToGrant: number;
        bonusCreditsToGrant: number;
        paymentMethod: string;
        status: string;
        createdAt: string;
      };
    }>('/api/payments/initiate', {
      method: 'POST',
      body: JSON.stringify({ packageId, paymentMethod }),
    }),

  verifyPayment: (transactionRef: string, gatewayOutcome: 'verified' | 'failed' | 'pending' = 'verified') =>
    apiFetch<{
      alreadyVerified?: boolean;
      status: 'verified' | 'failed' | 'pending';
      message?: string;
      referralRewarded?: { referrerName: string; bonusCredits: number };
      wallet: WalletSummary;
      payment?: PaymentTransaction;
    }>('/api/payments/verify', {
      method: 'POST',
      body: JSON.stringify({ transactionRef, gatewayOutcome }),
    }),

  getReaderDashboard: () =>
    apiFetch<{
      wallet: WalletSummary;
      purchases: CreditTransaction[];
      paymentHistory: PaymentTransaction[];
      unlocks: UnlockedArticleRecord[];
      ledger: CreditLedgerEntry[];
    }>('/api/reader/dashboard'),

  getCreatorDashboard: () => apiFetch<CreatorDashboardData>('/api/creator/dashboard'),

  publishArticle: (body: {
    title: string;
    subtitle: string;
    category: ArticleCategory;
    readTimeMinutes: number;
    previewContent: string;
    fullContent: string;
  }) => apiFetch<{ articleId: string; slug: string }>('/api/creator/articles', { method: 'POST', body: JSON.stringify(body) }),

  requestWithdrawal: (body: {
    amountNaira: number;
    bankName: string;
    accountNumber: string;
    accountName: string;
  }) =>
    apiFetch<{ withdrawalRef: string; status: string; message: string }>('/api/creator/withdrawals', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  getAdminOverview: () => apiFetch<AdminOverviewData>('/api/admin/overview'),

  updateAdminSettings: (body: {
    creditValueNaira?: number;
    categoryCredits?: Partial<Record<ArticleCategory, number>>;
    referrerBonusCredits?: number;
    referredWelcomeCredits?: number;
  }) => apiFetch<{ settings: PublicSettings }>('/api/admin/settings', { method: 'PUT', body: JSON.stringify(body) }),

  createPackage: (body: {
    name: string;
    priceNaira: number;
    credits: number;
    bonusCredits: number;
    description: string;
  }) => apiFetch<{ id: string; slug: string }>('/api/admin/packages', { method: 'POST', body: JSON.stringify(body) }),

  updatePackage: (
    id: string,
    body: Partial<{
      name: string;
      priceNaira: number;
      credits: number;
      bonusCredits: number;
      description: string;
      isActive: boolean;
    }>
  ) => apiFetch<{ ok: boolean }>(`/api/admin/packages/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(body) }),

  grantBonusCredits: (body: { userId: string; credits: number; reason: string }) =>
    apiFetch<{ ok: boolean; reference: string; promoCredits: number }>('/api/admin/bonus-credits', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  refundUnlock: (body: { readingTxId: string; reason: string }) =>
    apiFetch<{ ok: boolean; restoredCredits: number }>('/api/admin/refunds', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updateUserStatus: (userId: string, status: 'active' | 'suspended') =>
    apiFetch<{ ok: boolean; status: string }>(`/api/admin/users/${encodeURIComponent(userId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  resolveFraudAlert: (alertId: string, status: 'open' | 'resolved') =>
    apiFetch<{ ok: boolean }>(`/api/admin/fraud-alerts/${encodeURIComponent(alertId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
};
