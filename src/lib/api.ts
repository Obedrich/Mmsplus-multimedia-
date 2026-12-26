import type {
  AdminArticleRow,
  AdminCommentRow,
  AdminOverviewData,
  AdminReport,
  AdminSettings,
  ArticleCategory,
  ArticleComment,
  ArticleDetail,
  ArticleStatus,
  ArticleSummary,
  AuditLogEntry,
  AuthorProfile,
  Bank,
  CreatorDashboardData,
  CreditLedgerEntry,
  CreditPackage,
  CreditTransaction,
  EditableArticle,
  PaymentTransaction,
  ReferralDashboardData,
  RefundRequestRecord,
  UnlockedArticleRecord,
  UserProfile,
  WalletSummary,
  WithdrawalRecord,
} from '../types/mms.ts';

/**
 * Browser client for the MMS PLUS API. The session lives in an httpOnly cookie,
 * so there is no token to keep here: every request just sends cookies.
 */

export class ApiError extends Error {
  status: number;
  data: Record<string, unknown>;
  constructor(status: number, message: string, data: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? { Accept: 'application/json' } : { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Could not reach MMS PLUS. Check your connection and try again.', {});
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  // 202 (payment still pending) is a normal answer, not an error.
  if (!res.ok) {
    throw new ApiError(res.status, typeof data.error === 'string' ? data.error : `Request failed (${res.status})`, data);
  }
  return data as T;
}

const get = <T>(path: string) => request<T>('GET', path);
const post = <T>(path: string, body: unknown = {}) => request<T>('POST', path, body);
const put = <T>(path: string, body: unknown = {}) => request<T>('PUT', path, body);
const patch = <T>(path: string, body: unknown = {}) => request<T>('PATCH', path, body);
const del = <T>(path: string) => request<T>('DELETE', path);

const qs = (params: Record<string, string | number | undefined | null>) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') s.set(k, String(v));
  const out = s.toString();
  return out ? `?${out}` : '';
};

export interface SessionPayload {
  user: UserProfile | null;
  wallet: WalletSummary | null;
}

export interface PublicSettings {
  creditValueNaira: number;
  categoryCredits: Record<ArticleCategory, number>;
  minWithdrawalNaira: number;
  withdrawalDay: string;
  referrerBonusCredits: number;
  referredWelcomeCredits: number;
  earningsHoldDays: number;
  refundRequestWindowDays: number;
  demoLoginEnabled: boolean;
  paymentsEnabled: boolean;
  uploadsEnabled: boolean;
}

export interface ResolvedReferralInfo {
  valid: boolean;
  referralCode: string;
  referrerName: string;
  referrerBonusCredits: number;
  referredWelcomeCredits: number;
}

export interface VerifyPaymentResult {
  status: 'verified' | 'pending' | 'failed' | 'abandoned';
  alreadyVerified: boolean;
  message: string;
  referralRewarded?: { referrerName: string; bonusCredits: number };
  wallet: WalletSummary;
  payment: PaymentTransaction;
}

export interface ReaderDashboardData {
  wallet: WalletSummary;
  purchases: CreditTransaction[];
  paymentHistory: PaymentTransaction[];
  unlocks: UnlockedArticleRecord[];
  ledger: CreditLedgerEntry[];
}

export interface ArticleInput {
  title: string;
  subtitle: string;
  category: ArticleCategory;
  readTimeMinutes: number;
  previewContent: string;
  fullContent: string;
  coverImageUrl: string | null;
  action: 'draft' | 'submit';
}

export interface WithdrawalInput {
  amountNaira: number;
  bankCode: string | null;
  bankName: string;
  accountNumber: string;
  accountName: string;
}

export const api = {
  // Session
  me: () => get<SessionPayload>('/auth/me'),
  login: (email: string, password: string) => post<SessionPayload>('/auth/login', { email, password }),
  register: (input: { name: string; email: string; password: string; role: string; referralCode?: string }) =>
    post<SessionPayload>('/auth/register', input),
  demoLogin: (demoUserId: string) => post<SessionPayload>('/auth/demo-login', { demoUserId }),
  logout: () => post<{ ok: true }>('/auth/logout'),
  logoutAll: () => post<{ ok: true }>('/auth/logout-all'),
  verifyEmail: (token: string) => post<{ ok: true }>('/auth/verify-email', { token }),
  resendVerification: () => post<{ ok: true; alreadyVerified?: boolean }>('/auth/resend-verification'),
  forgotPassword: (email: string) => post<{ ok: true; message: string }>('/auth/forgot-password', { email }),
  resetPassword: (token: string, password: string) => post<{ ok: true; message: string }>('/auth/reset-password', { token, password }),
  changePassword: (currentPassword: string, newPassword: string) =>
    post<SessionPayload>('/auth/change-password', { currentPassword, newPassword }),
  updateProfile: (input: { name?: string; bio?: string; avatarUrl?: string | null }) =>
    patch<{ user: UserProfile }>('/auth/profile', input),

  // Public
  publicSettings: () => get<PublicSettings>('/settings/public'),
  packages: () => get<{ packages: CreditPackage[] }>('/packages'),
  resolveReferral: (code: string) => get<ResolvedReferralInfo>(`/referrals/resolve/${encodeURIComponent(code)}`),

  // Reading
  articles: (params: { q?: string; category?: string; author?: string; limit?: number; offset?: number } = {}) =>
    get<{ articles: ArticleSummary[]; total: number; limit: number; offset: number }>(`/articles${qs(params)}`),
  article: (idOrSlug: string) => get<{ article: ArticleDetail }>(`/articles/${encodeURIComponent(idOrSlug)}`),
  unlock: (idOrSlug: string) =>
    post<{ alreadyUnlocked: boolean; creditsCharged: number; wallet: WalletSummary; article: ArticleDetail }>(
      `/articles/${encodeURIComponent(idOrSlug)}/unlock`
    ),
  requestRefund: (idOrSlug: string, reason: string) =>
    post<{ ok: true; message: string }>(`/articles/${encodeURIComponent(idOrSlug)}/refund-request`, { reason }),
  bookmarks: () => get<{ articles: ArticleSummary[] }>('/bookmarks'),
  addBookmark: (articleId: string) => put<{ bookmarked: true }>(`/bookmarks/${articleId}`),
  removeBookmark: (articleId: string) => del<{ bookmarked: false }>(`/bookmarks/${articleId}`),
  comments: (articleId: string) => get<{ comments: ArticleComment[] }>(`/articles/${articleId}/comments`),
  addComment: (articleId: string, body: string) => post<{ comment: ArticleComment }>(`/articles/${articleId}/comments`, { body }),
  deleteComment: (id: string) => del<{ ok: true }>(`/comments/${id}`),
  author: (id: string) => get<{ author: AuthorProfile; articles: ArticleSummary[] }>(`/authors/${encodeURIComponent(id)}`),

  // Wallet and payments
  readerDashboard: () => get<ReaderDashboardData>('/reader/dashboard'),
  initiatePayment: (packageId: string, paymentMethod: string) =>
    post<{ payment: PaymentTransaction; authorizationUrl: string }>('/payments/initiate', { packageId, paymentMethod }),
  verifyPayment: (reference: string) => post<VerifyPaymentResult>('/payments/verify', { reference }),
  referrals: () => get<ReferralDashboardData>('/referrals/me'),

  // Creator studio
  creatorDashboard: () => get<CreatorDashboardData>('/creator/dashboard'),
  creatorArticle: (id: string) => get<{ article: EditableArticle }>(`/creator/articles/${id}`),
  createArticle: (input: ArticleInput) => post<{ articleId: string; slug: string; status: ArticleStatus }>('/creator/articles', input),
  updateArticle: (id: string, input: ArticleInput) =>
    put<{ articleId: string; slug: string; status: ArticleStatus }>(`/creator/articles/${id}`, input),
  archiveArticle: (id: string) => post<{ status: ArticleStatus }>(`/creator/articles/${id}/archive`),
  restoreArticle: (id: string) => post<{ status: ArticleStatus }>(`/creator/articles/${id}/restore`),
  deleteArticle: (id: string) => del<{ ok: true }>(`/creator/articles/${id}`),
  banks: () => get<{ banks: Bank[]; verificationAvailable: boolean }>('/creator/banks'),
  resolveAccount: (accountNumber: string, bankCode: string) =>
    post<{ accountName: string; accountNumber: string }>('/creator/resolve-account', { accountNumber, bankCode }),
  requestWithdrawal: (input: WithdrawalInput) =>
    post<{ withdrawalRef: string; status: string; message: string; accountName: string }>('/creator/withdrawals', input),

  // Admin
  admin: {
    overview: () => get<AdminOverviewData>('/admin/overview'),
    updateSettings: (input: Partial<AdminSettings>) => put<{ settings: AdminSettings }>('/admin/settings', input),
    createPackage: (input: { name: string; priceNaira: number; credits: number; bonusCredits: number; description: string }) =>
      post<{ id: string }>('/admin/packages', input),
    updatePackage: (
      id: string,
      input: Partial<{ name: string; priceNaira: number; credits: number; bonusCredits: number; description: string; isActive: boolean }>
    ) => put<{ ok: true }>(`/admin/packages/${id}`, input),
    grantCredits: (userId: string, credits: number, reason: string) =>
      post<{ ok: true; reference: string }>('/admin/bonus-credits', { userId, credits, reason }),
    refundUnlock: (readingTxId: string, reason: string) =>
      post<{ ok: true; restoredCredits: number }>('/admin/refunds', { readingTxId, reason }),
    setUserStatus: (userId: string, status: 'active' | 'suspended') => patch<{ ok: true }>(`/admin/users/${userId}/status`, { status }),
    setUserRole: (userId: string, role: 'reader' | 'creator' | 'publisher') => patch<{ ok: true }>(`/admin/users/${userId}/role`, { role }),
    setFraudAlert: (id: string, status: 'open' | 'resolved') => patch<{ ok: true }>(`/admin/fraud-alerts/${id}`, { status }),
    articles: (status: string) => get<{ articles: AdminArticleRow[] }>(`/admin/articles${qs({ status, limit: 100 })}`),
    approveArticle: (id: string) => post<{ ok: true }>(`/admin/articles/${id}/approve`),
    rejectArticle: (id: string, note: string) => post<{ ok: true }>(`/admin/articles/${id}/reject`, { note }),
    archiveArticle: (id: string, reason: string) => post<{ ok: true }>(`/admin/articles/${id}/archive`, { reason }),
    restoreArticle: (id: string) => post<{ ok: true }>(`/admin/articles/${id}/restore`),
    featureArticle: (id: string, isFeatured: boolean, featuredRank = 10) =>
      patch<{ ok: true }>(`/admin/articles/${id}/feature`, { isFeatured, featuredRank }),
    withdrawals: (status: string) =>
      get<{ withdrawals: WithdrawalRecord[]; paystackEnabled: boolean }>(`/admin/withdrawals${qs({ status, limit: 100 })}`),
    payWithdrawal: (id: string) => post<{ withdrawal: WithdrawalRecord }>(`/admin/withdrawals/${id}/pay`),
    markWithdrawalPaid: (id: string, note: string) => post<{ ok: true }>(`/admin/withdrawals/${id}/mark-paid`, { note }),
    rejectWithdrawal: (id: string, reason: string) => post<{ ok: true }>(`/admin/withdrawals/${id}/reject`, { reason }),
    refundRequests: (status: string) => get<{ requests: RefundRequestRecord[] }>(`/admin/refund-requests${qs({ status, limit: 100 })}`),
    approveRefund: (id: string, note: string) => post<{ ok: true; restoredCredits: number }>(`/admin/refund-requests/${id}/approve`, { note }),
    rejectRefund: (id: string, note: string) => post<{ ok: true }>(`/admin/refund-requests/${id}/reject`, { note }),
    comments: (status: string) => get<{ comments: AdminCommentRow[] }>(`/admin/comments${qs({ status, limit: 100 })}`),
    setCommentStatus: (id: string, status: 'visible' | 'hidden') => patch<{ ok: true }>(`/admin/comments/${id}`, { status }),
    auditLog: (offset = 0) => get<{ entries: AuditLogEntry[] }>(`/admin/audit-log${qs({ limit: 50, offset })}`),
    report: (from?: string, to?: string) => get<AdminReport>(`/admin/reports${qs({ from, to })}`),
    exportUrl: (type: string, from?: string, to?: string) => `/api/admin/exports/${type}${qs({ from, to })}`,
  },
};
