export type UserRole = 'reader' | 'publisher' | 'creator' | 'admin';
export type UserStatus = 'active' | 'suspended';

export type ArticleCategory =
  | 'Single story'
  | 'Research/business intelligence'
  | 'Special reports'
  | 'Opinions'
  | 'Conference papers';

export const ARTICLE_CATEGORIES: ArticleCategory[] = [
  'Single story',
  'Research/business intelligence',
  'Special reports',
  'Opinions',
  'Conference papers',
];

export type ArticleStatus = 'draft' | 'pending_review' | 'published' | 'rejected' | 'archived';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  bio: string;
  avatarUrl: string | null;
  referralCode: string;
  referredByUserId?: string | null;
  emailVerified: boolean;
  createdAt: string;
}

export interface WalletSummary {
  userId: string;
  purchasedCredits: number;
  promoCredits: number;
  totalCredits: number;
  creditValueNaira: number;
  monetaryEquivalentNaira: number;
  isExhausted: boolean;
  isLowBalance: boolean;
  updatedAt: string;
}

export interface CreditPackage {
  id: string;
  name: string;
  slug: string;
  priceNaira: number;
  credits: number;
  bonusCredits: number;
  description: string;
  isActive: boolean;
  sortOrder: number;
}

export interface ArticleSummary {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  category: ArticleCategory;
  authorId: string;
  authorName: string;
  readTimeMinutes: number;
  previewContent: string;
  coverImageUrl: string | null;
  publishedAt: string;
  isFeatured: boolean;
  featuredRank: number;
  creditCost: number;
  nairaEquivalent: number;
  isUnlocked: boolean;
  isBookmarked: boolean;
  commentCount: number;
  readingTxId?: string;
}

export interface ArticleDetail extends ArticleSummary {
  fullContent: string | null;
  status: ArticleStatus;
  /** Why the reader can see the full text: they paid, or they wrote it / moderate it. */
  access: 'unlocked' | 'owner' | 'admin' | 'locked';
  lockedReason?: 'auth_required' | 'insufficient_credits';
  shortfallCredits?: number;
  refundRequest?: { status: RefundRequestStatus; createdAt: string } | null;
  canRequestRefund: boolean;
}

export interface ArticleComment {
  id: string;
  articleId: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  body: string;
  status: 'visible' | 'hidden';
  createdAt: string;
  isOwn: boolean;
}

export interface AuthorProfile {
  id: string;
  name: string;
  bio: string;
  role: UserRole;
  avatarUrl: string | null;
  joinedAt: string;
  articleCount: number;
}

export interface CreditTransaction {
  id: string;
  transactionRef: string;
  userId: string;
  userName?: string;
  packageId: string | null;
  packageName?: string;
  paymentTxId: string | null;
  paymentMethod?: string;
  creditsAdded: number;
  amountNaira: number;
  creditType: 'purchased' | 'promotional' | 'refund';
  status: 'completed' | 'refunded';
  createdAt: string;
}

export interface CreditLedgerEntry {
  id: string;
  entryRef: string;
  userId: string;
  userName?: string;
  deltaPurchased: number;
  deltaPromo: number;
  balancePurchasedAfter: number;
  balancePromoAfter: number;
  entryType: 'purchase' | 'promo_grant' | 'article_unlock' | 'refund_restore' | 'admin_adjustment';
  referenceId: string;
  description: string;
  createdAt: string;
}

export type PaymentStatus = 'pending' | 'verified' | 'failed' | 'abandoned' | 'refunded';

export interface PaymentTransaction {
  id: string;
  transactionRef: string;
  userId: string;
  userName?: string;
  packageId: string;
  packageName?: string;
  amountNaira: number;
  creditsToGrant: number;
  bonusCreditsToGrant?: number;
  paymentMethod: string;
  status: PaymentStatus;
  gatewayReference: string | null;
  gatewayChannel?: string | null;
  failureReason?: string | null;
  createdAt: string;
  verifiedAt: string | null;
}

export interface UnlockedArticleRecord {
  id: string;
  readingTxId: string;
  articleId: string;
  articleSlug: string;
  articleTitle: string;
  category: ArticleCategory;
  authorName: string;
  creditsCharged: number;
  purchasedCreditsUsed: number;
  promoCreditsUsed: number;
  monetaryValueNaira: number;
  status: 'unlocked' | 'refunded';
  unlockedAt: string;
}

export interface ReferralRecord {
  id: string;
  referralRef: string;
  referredUserId: string;
  referredUserName: string;
  referredUserRole: UserRole;
  referralCode: string;
  referrerBonusCredits: number;
  referredBonusCredits: number;
  status: 'pending_purchase' | 'rewarded';
  createdAt: string;
  rewardedAt: string | null;
}

export interface ReferralDashboardData {
  referralCode: string;
  referralLink: string;
  officialDomain: string;
  referrerBonusCredits: number;
  referredWelcomeCredits: number;
  stats: {
    totalInvited: number;
    rewardedCount: number;
    pendingCount: number;
    totalCreditsEarned: number;
  };
  referrals: ReferralRecord[];
}

export type WithdrawalStatus = 'scheduled_thursday' | 'pending' | 'processing' | 'paid' | 'rejected' | 'failed';

export interface WithdrawalRecord {
  id: string;
  withdrawalRef: string;
  creatorId?: string;
  creatorName?: string;
  creatorEmail?: string;
  amountNaira: number;
  bankName: string;
  bankCode: string | null;
  accountNumber: string;
  accountName: string;
  accountVerified: boolean;
  status: WithdrawalStatus;
  payoutMethod: 'paystack' | 'manual' | null;
  adminNote: string | null;
  failureReason: string | null;
  requestedAt: string;
  processedAt: string | null;
}

export interface CreatorArticleRow {
  id: string;
  slug: string;
  title: string;
  category: ArticleCategory;
  status: ArticleStatus;
  reviewNote: string | null;
  creditCost: number;
  readsCount: number;
  creditsConsumed: number;
  grossNaira: number;
  creatorShareNaira: number;
  publishedAt: string | null;
  updatedAt: string;
}

export interface CreatorDashboardData {
  metrics: {
    totalReads: number;
    totalCreditsConsumed: number;
    grossMonetaryNaira: number;
    creatorShareNaira: number;
    platformShareNaira: number;
    pendingEarningsNaira: number;
    withdrawableBalanceNaira: number;
    totalWithdrawnNaira: number;
    minWithdrawalNaira: number;
    withdrawalDay: string;
    isWithdrawalDay: boolean;
    nextThursdayLabel: string;
    earningsHoldDays: number;
  };
  articles: CreatorArticleRow[];
  earningsHistory: Array<{
    id: string;
    earningRef: string;
    readingTxId: string;
    articleTitle: string;
    grossNaira: number;
    creatorShareNaira: number;
    platformShareNaira: number;
    status: 'pending' | 'available' | 'reversed';
    createdAt: string;
  }>;
  withdrawals: WithdrawalRecord[];
}

export interface EditableArticle {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  category: ArticleCategory;
  readTimeMinutes: number;
  previewContent: string;
  fullContent: string;
  coverImageUrl: string | null;
  status: ArticleStatus;
  reviewNote: string | null;
  hasUnlocks: boolean;
}

export type RefundRequestStatus = 'open' | 'approved' | 'rejected';

export interface RefundRequestRecord {
  id: string;
  readingTxId: string;
  userId: string;
  userName: string;
  userEmail: string;
  articleId: string;
  articleTitle: string;
  creditsCharged: number;
  reason: string;
  status: RefundRequestStatus;
  adminNote: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface AdminSettings {
  creditValueNaira: number;
  categoryCredits: Record<ArticleCategory, number>;
  minWithdrawalNaira: number;
  withdrawalDay: string;
  referrerBonusCredits: number;
  referredWelcomeCredits: number;
  requireArticleReview: boolean;
  earningsHoldDays: number;
  autoPayoutsEnabled: boolean;
  refundRequestWindowDays: number;
}

export interface AdminOverviewData {
  settings: AdminSettings;
  integrations: {
    paystack: boolean;
    email: boolean;
    uploads: boolean;
  };
  kpis: {
    totalCreditsPurchased: number;
    totalPromoCreditsGranted: number;
    totalCreditsConsumed: number;
    totalUnusedCredits: number;
    totalUnusedCreditValueNaira: number;
    totalUnlockedRevenueNaira: number;
    platformCommissionNaira: number;
    creatorEarningsNaira: number;
    failedPaymentsCount: number;
    pendingPaymentsCount: number;
    totalReferrals: number;
    rewardedReferrals: number;
    pendingReviewCount: number;
    openRefundRequests: number;
    payoutQueueCount: number;
  };
  packages: CreditPackage[];
  wallets: Array<{
    userId: string;
    name: string;
    email: string;
    role: UserRole;
    status: UserStatus;
    referralCode: string;
    purchasedCredits: number;
    promoCredits: number;
    totalCredits: number;
    unusedValueNaira: number;
    updatedAt: string;
  }>;
  payments: PaymentTransaction[];
  unlocks: Array<
    UnlockedArticleRecord & {
      userId: string;
      readerName: string;
      readerEmail: string;
    }
  >;
  ledger: CreditLedgerEntry[];
  fraudAlerts: Array<{
    id: string;
    userId: string;
    userName: string;
    alertType: string;
    severity: 'low' | 'medium' | 'high';
    details: string;
    referenceId: string;
    status: 'open' | 'resolved';
    createdAt: string;
  }>;
}

export interface AdminArticleRow {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  category: ArticleCategory;
  authorId: string;
  authorName: string;
  status: ArticleStatus;
  reviewNote: string | null;
  isFeatured: boolean;
  featuredRank: number;
  submittedAt: string | null;
  publishedAt: string | null;
  updatedAt: string;
  readsCount: number;
}

export interface AuditLogEntry {
  id: string;
  adminId: string;
  adminName: string;
  action: string;
  targetType: string;
  targetId: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface AdminCommentRow {
  id: string;
  articleId: string;
  articleTitle: string;
  userId: string;
  userName: string;
  body: string;
  status: 'visible' | 'hidden';
  createdAt: string;
}

export interface AdminReport {
  from: string;
  to: string;
  totals: {
    paymentsNaira: number;
    paymentsCount: number;
    unlocksCount: number;
    grossReadsNaira: number;
    creatorShareNaira: number;
    platformShareNaira: number;
    paidOutNaira: number;
    newUsers: number;
  };
  daily: Array<{
    date: string;
    paymentsNaira: number;
    unlocks: number;
    grossReadsNaira: number;
    platformShareNaira: number;
  }>;
  topArticles: Array<{ id: string; title: string; authorName: string; reads: number; grossNaira: number }>;
  topCreators: Array<{ id: string; name: string; reads: number; creatorShareNaira: number }>;
}

export interface Bank {
  name: string;
  code: string;
}
