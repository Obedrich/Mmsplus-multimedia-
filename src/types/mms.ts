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

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  bio: string;
  referralCode: string;
  referredByUserId?: string | null;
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
  publishedAt: string;
  isFeatured: boolean;
  featuredRank: number;
  creditCost: number;
  nairaEquivalent: number;
  isUnlocked: boolean;
  readingTxId?: string;
}

export interface ArticleDetail extends ArticleSummary {
  fullContent: string | null;
  lockedReason?: 'auth_required' | 'insufficient_credits';
  shortfallCredits?: number;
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

export interface PaymentTransaction {
  id: string;
  transactionRef: string;
  userId: string;
  userName?: string;
  packageId: string;
  packageName?: string;
  amountNaira: number;
  creditsToGrant: number;
  paymentMethod: string;
  status: 'pending' | 'verified' | 'failed' | 'refunded';
  gatewayReference: string | null;
  createdAt: string;
  verifiedAt: string | null;
}

export interface UnlockedArticleRecord {
  id: string;
  readingTxId: string;
  articleId: string;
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
  };
  articles: Array<{
    id: string;
    title: string;
    category: ArticleCategory;
    creditCost: number;
    readsCount: number;
    creditsConsumed: number;
    grossNaira: number;
    creatorShareNaira: number;
    publishedAt: string;
  }>;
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
  withdrawals: Array<{
    id: string;
    withdrawalRef: string;
    amountNaira: number;
    bankName: string;
    accountNumber: string;
    accountName: string;
    status: 'scheduled_thursday' | 'pending' | 'paid' | 'rejected';
    requestedAt: string;
    processedAt: string | null;
  }>;
}

export interface AdminOverviewData {
  settings: {
    creditValueNaira: number;
    categoryCredits: Record<ArticleCategory, number>;
    minWithdrawalNaira: number;
    withdrawalDay: string;
    referrerBonusCredits: number;
    referredWelcomeCredits: number;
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
