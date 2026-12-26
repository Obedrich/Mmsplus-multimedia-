import type { ArticleCategory } from '../types/mms.ts';

export const OFFICIAL_DOMAIN = 'https://www.mmsplus.online';
export const DEFAULT_CREDIT_VALUE_NAIRA = 10;
export const CREATOR_REVENUE_SHARE = 0.8;
export const PLATFORM_REVENUE_SHARE = 0.2;
export const MIN_WITHDRAWAL_NAIRA = 10000;
export const DEFAULT_REFERRER_BONUS_CREDITS = 15;
export const DEFAULT_REFERRED_WELCOME_CREDITS = 10;

export const DEFAULT_CATEGORY_CREDITS: Record<ArticleCategory, number> = {
  'Single story': 15,
  'Research/business intelligence': 30,
  'Special reports': 20,
  'Opinions': 15,
  'Conference papers': 50,
};

export interface RevenueSplitResult {
  grossNaira: number;
  creatorShareNaira: number;
  platformShareNaira: number;
}

/**
 * Computes exact 80% Creator / 20% MMS PLUS split rounded to 2 decimal places
 * so that creatorShareNaira + platformShareNaira === grossNaira.
 */
export function calculateRevenueSplit(grossNaira: number): RevenueSplitResult {
  if (!Number.isFinite(grossNaira) || grossNaira < 0) {
    throw new Error('Gross monetary amount must be a non-negative finite number.');
  }
  const normalizedGross = Math.round(grossNaira * 100) / 100;
  const creatorShareNaira = Math.round(normalizedGross * CREATOR_REVENUE_SHARE * 100) / 100;
  const platformShareNaira = Math.round((normalizedGross - creatorShareNaira) * 100) / 100;
  return {
    grossNaira: normalizedGross,
    creatorShareNaira,
    platformShareNaira,
  };
}

export interface CreditConsumptionPlan {
  sufficient: boolean;
  totalAvailable: number;
  requiredCredits: number;
  shortfallCredits: number;
  purchasedCreditsUsed: number;
  promoCreditsUsed: number;
  remainingPurchasedCredits: number;
  remainingPromoCredits: number;
  monetaryValueNaira: number;
  revenueSplit: RevenueSplitResult;
}

/**
 * Plans an atomic credit deduction consuming purchased credits first,
 * then promotional bonus credits. Never allows negative wallet balances.
 * Monetary value for creator 80/20 earnings is derived strictly from
 * purchasedCreditsUsed * creditValueNaira.
 */
export function planCreditConsumption(
  purchasedCredits: number,
  promoCredits: number,
  requiredCredits: number,
  creditValueNaira: number
): CreditConsumptionPlan {
  if (purchasedCredits < 0 || promoCredits < 0) {
    throw new Error('Wallet balances cannot be negative.');
  }
  if (!Number.isInteger(requiredCredits) || requiredCredits <= 0) {
    throw new Error('Required credit cost must be a positive integer.');
  }
  if (!Number.isFinite(creditValueNaira) || creditValueNaira <= 0) {
    throw new Error('Credit point value must be positive.');
  }

  const totalAvailable = purchasedCredits + promoCredits;
  if (totalAvailable < requiredCredits) {
    return {
      sufficient: false,
      totalAvailable,
      requiredCredits,
      shortfallCredits: requiredCredits - totalAvailable,
      purchasedCreditsUsed: 0,
      promoCreditsUsed: 0,
      remainingPurchasedCredits: purchasedCredits,
      remainingPromoCredits: promoCredits,
      monetaryValueNaira: 0,
      revenueSplit: calculateRevenueSplit(0),
    };
  }

  const purchasedCreditsUsed = Math.min(purchasedCredits, requiredCredits);
  const promoCreditsUsed = requiredCredits - purchasedCreditsUsed;
  const remainingPurchasedCredits = purchasedCredits - purchasedCreditsUsed;
  const remainingPromoCredits = promoCredits - promoCreditsUsed;

  const monetaryValueNaira = Math.round(purchasedCreditsUsed * creditValueNaira * 100) / 100;
  const revenueSplit = calculateRevenueSplit(monetaryValueNaira);

  return {
    sufficient: true,
    totalAvailable,
    requiredCredits,
    shortfallCredits: 0,
    purchasedCreditsUsed,
    promoCreditsUsed,
    remainingPurchasedCredits,
    remainingPromoCredits,
    monetaryValueNaira,
    revenueSplit,
  };
}

export interface WithdrawalValidation {
  allowed: boolean;
  isThursday: boolean;
  payoutMode: 'immediate_thursday' | 'scheduled_thursday' | 'blocked';
  nextThursdayLabel: string;
  reason?: string;
}

export function getNextThursdayDate(referenceDate: Date): Date {
  const result = new Date(referenceDate.getTime());
  const day = result.getDay(); // 0=Sun ... 4=Thu
  const daysUntilThursday = day === 4 ? 0 : (4 - day + 7) % 7;
  result.setDate(result.getDate() + daysUntilThursday);
  return result;
}

export function formatShortDate(date: Date): string {
  return date.toLocaleDateString('en-NG', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Validates creator withdrawal requests against the ₦10,000 minimum threshold
 * and the Thursday payout schedule. On non-Thursday days, valid requests >= ₦10,000
 * are queued for the upcoming Thursday disbursement cycle.
 */
export function validateWithdrawalRequest(
  withdrawableBalanceNaira: number,
  requestedAmountNaira: number,
  minThresholdNaira: number = MIN_WITHDRAWAL_NAIRA,
  referenceDate: Date = new Date()
): WithdrawalValidation {
  const isThursday = referenceDate.getDay() === 4;
  const nextThursday = getNextThursdayDate(referenceDate);
  const nextThursdayLabel = formatShortDate(nextThursday);

  if (!Number.isFinite(requestedAmountNaira) || requestedAmountNaira <= 0) {
    return {
      allowed: false,
      isThursday,
      payoutMode: 'blocked',
      nextThursdayLabel,
      reason: 'Enter a valid withdrawal amount in Naira.',
    };
  }

  if (requestedAmountNaira < minThresholdNaira) {
    return {
      allowed: false,
      isThursday,
      payoutMode: 'blocked',
      nextThursdayLabel,
      reason: `Minimum creator withdrawal threshold is ₦${minThresholdNaira.toLocaleString('en-NG')}.`,
    };
  }

  if (requestedAmountNaira > withdrawableBalanceNaira) {
    return {
      allowed: false,
      isThursday,
      payoutMode: 'blocked',
      nextThursdayLabel,
      reason: `Requested amount exceeds withdrawable balance of ₦${withdrawableBalanceNaira.toLocaleString('en-NG')}.`,
    };
  }

  return {
    allowed: true,
    isThursday,
    payoutMode: isThursday ? 'immediate_thursday' : 'scheduled_thursday',
    nextThursdayLabel,
    reason: isThursday
      ? 'Eligible for today’s Thursday settlement run.'
      : `Queued for the Thursday payout window (${nextThursdayLabel}).`,
  };
}

export interface FraudCheckInput {
  duplicateCallbackAttempted: boolean;
  recentPurchasesLast10Min: number;
  recentFailedPaymentsLast30Min: number;
}

export interface FraudFlag {
  alertType: 'DUPLICATE_CALLBACK' | 'HIGH_VELOCITY_PURCHASES' | 'REPEATED_GATEWAY_FAILURES';
  severity: 'low' | 'medium' | 'high';
  details: string;
}

export function evaluateFraudSignals(input: FraudCheckInput): FraudFlag[] {
  const flags: FraudFlag[] = [];

  if (input.duplicateCallbackAttempted) {
    flags.push({
      alertType: 'DUPLICATE_CALLBACK',
      severity: 'high',
      details: 'Duplicate payment verification callback blocked before credit allocation.',
    });
  }

  if (input.recentPurchasesLast10Min >= 4) {
    flags.push({
      alertType: 'HIGH_VELOCITY_PURCHASES',
      severity: 'medium',
      details: `${input.recentPurchasesLast10Min} credit purchase attempts detected within 10 minutes.`,
    });
  }

  if (input.recentFailedPaymentsLast30Min >= 3) {
    flags.push({
      alertType: 'REPEATED_GATEWAY_FAILURES',
      severity: 'high',
      details: `${input.recentFailedPaymentsLast30Min} failed gateway verification attempts within 30 minutes.`,
    });
  }

  return flags;
}

export function formatNaira(amount: number): string {
  return `₦${amount.toLocaleString('en-NG', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function normalizeReferralCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
}

export function buildReferralUrl(referralCode: string, baseUrl: string = OFFICIAL_DOMAIN): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const cleanCode = normalizeReferralCode(referralCode);
  return `${cleanBase}/?ref=${encodeURIComponent(cleanCode)}`;
}

export function validateReferralAttribution(input: {
  referrerUserId: string | null;
  referrerEmail: string | null;
  newUserId: string;
  newUserEmail: string;
}): { valid: boolean; reason?: string } {
  if (!input.referrerUserId) {
    return { valid: false, reason: 'Referral code not found.' };
  }
  if (input.referrerUserId === input.newUserId) {
    return { valid: false, reason: 'You cannot refer your own account.' };
  }
  if (
    input.referrerEmail &&
    input.referrerEmail.trim().toLowerCase() === input.newUserEmail.trim().toLowerCase()
  ) {
    return { valid: false, reason: 'Self-referral using the same email address is not permitted.' };
  }
  return { valid: true };
}

export type SignupRole = 'reader' | 'publisher' | 'creator';

export function normalizeSignupRole(raw: unknown): SignupRole {
  if (raw === 'publisher') return 'publisher';
  if (raw === 'creator') return 'creator';
  return 'reader';
}

export interface AccountRoleDisplay {
  role: 'reader' | 'publisher' | 'creator' | 'admin';
  accountLabel: string;
  shortLabel: string;
  tagline: string;
}

export function getAccountRoleDisplay(
  role: 'reader' | 'publisher' | 'creator' | 'admin'
): AccountRoleDisplay {
  switch (role) {
    case 'publisher':
      return {
        role: 'publisher',
        accountLabel: 'Publisher Account',
        shortLabel: 'Publisher',
        tagline: 'Editorial Desk · Publish & 80% Share',
      };
    case 'creator':
      return {
        role: 'creator',
        accountLabel: 'Creator Account',
        shortLabel: 'Creator',
        tagline: 'Independent Author · 80% Revenue Share',
      };
    case 'admin':
      return {
        role: 'admin',
        accountLabel: 'Administrator',
        shortLabel: 'Admin',
        tagline: 'Platform Governance & Controls',
      };
    case 'reader':
    default:
      return {
        role: 'reader',
        accountLabel: 'Reader Account',
        shortLabel: 'Reader',
        tagline: 'Prepaid Credit Wallet',
      };
  }
}

