import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OFFICIAL_DOMAIN,
  buildReferralUrl,
  calculateRevenueSplit,
  evaluateFraudSignals,
  getAccountRoleDisplay,
  normalizeReferralCode,
  normalizeSignupRole,
  planCreditConsumption,
  validateReferralAttribution,
  validateWithdrawalRequest,
} from './walletEngine.ts';

test('calculateRevenueSplit enforces exact 80/20 split without drift', () => {
  const storySplit = calculateRevenueSplit(150);
  assert.equal(storySplit.grossNaira, 150);
  assert.equal(storySplit.creatorShareNaira, 120);
  assert.equal(storySplit.platformShareNaira, 30);

  const researchSplit = calculateRevenueSplit(300);
  assert.equal(researchSplit.creatorShareNaira, 240);
  assert.equal(researchSplit.platformShareNaira, 60);

  const oddSplit = calculateRevenueSplit(123.45);
  assert.equal(
    Math.round((oddSplit.creatorShareNaira + oddSplit.platformShareNaira) * 100) / 100,
    123.45
  );
});

test('planCreditConsumption deducts purchased credits first, then promo credits, and attributes monetary value strictly to purchased credits', () => {
  const plan = planCreditConsumption(10, 20, 15, 10);
  assert.equal(plan.sufficient, true);
  assert.equal(plan.purchasedCreditsUsed, 10);
  assert.equal(plan.promoCreditsUsed, 5);
  assert.equal(plan.remainingPurchasedCredits, 0);
  assert.equal(plan.remainingPromoCredits, 15);
  assert.equal(plan.monetaryValueNaira, 100);
  assert.equal(plan.revenueSplit.creatorShareNaira, 80);
  assert.equal(plan.revenueSplit.platformShareNaira, 20);
});

test('planCreditConsumption blocks unlocking when balance is insufficient or zero and never yields negative balances', () => {
  const emptyWallet = planCreditConsumption(0, 0, 15, 10);
  assert.equal(emptyWallet.sufficient, false);
  assert.equal(emptyWallet.shortfallCredits, 15);
  assert.equal(emptyWallet.remainingPurchasedCredits, 0);
  assert.equal(emptyWallet.remainingPromoCredits, 0);

  const partialWallet = planCreditConsumption(5, 5, 30, 10);
  assert.equal(partialWallet.sufficient, false);
  assert.equal(partialWallet.shortfallCredits, 20);
});

test('validateWithdrawalRequest enforces ₦10,000 minimum and Thursday settlement logic', () => {
  const thursday = new Date('2026-12-10T10:00:00Z'); // Thursday
  const friday = new Date('2026-12-11T10:00:00Z'); // Friday

  const belowMin = validateWithdrawalRequest(25000, 8000, 10000, thursday);
  assert.equal(belowMin.allowed, false);
  assert.match(belowMin.reason ?? '', /10,000/);

  const aboveBal = validateWithdrawalRequest(12000, 15000, 10000, thursday);
  assert.equal(aboveBal.allowed, false);

  const thursdayOk = validateWithdrawalRequest(25000, 15000, 10000, thursday);
  assert.equal(thursdayOk.allowed, true);
  assert.equal(thursdayOk.payoutMode, 'immediate_thursday');

  const fridayScheduled = validateWithdrawalRequest(25000, 15000, 10000, friday);
  assert.equal(fridayScheduled.allowed, true);
  assert.equal(fridayScheduled.payoutMode, 'scheduled_thursday');
});

test('evaluateFraudSignals detects duplicate callbacks and repeated failures', () => {
  const flags = evaluateFraudSignals({
    duplicateCallbackAttempted: true,
    recentPurchasesLast10Min: 4,
    recentFailedPaymentsLast30Min: 3,
  });
  assert.equal(flags.length, 3);
  assert.equal(flags[0].alertType, 'DUPLICATE_CALLBACK');
  assert.equal(flags[0].severity, 'high');
});

test('buildReferralUrl uses official mmsplus.online domain and blocks self-referral', () => {
  assert.equal(OFFICIAL_DOMAIN, 'https://www.mmsplus.online');
  assert.equal(normalizeReferralCode(' mms-amaka45 '), 'MMS-AMAKA45');
  assert.equal(
    buildReferralUrl(' mms-amaka45 '),
    'https://www.mmsplus.online/?ref=MMS-AMAKA45'
  );
  assert.equal(
    buildReferralUrl(' mms-amaka45 ', 'https://ais-pre-example.run.app/'),
    'https://ais-pre-example.run.app/?ref=MMS-AMAKA45'
  );

  const selfCheck = validateReferralAttribution({
    referrerUserId: 'usr-1',
    referrerEmail: 'amaka@mmsplus.ng',
    newUserId: 'usr-1',
    newUserEmail: 'other@mmsplus.ng',
  });
  assert.equal(selfCheck.valid, false);

  const emailCheck = validateReferralAttribution({
    referrerUserId: 'usr-1',
    referrerEmail: 'Amaka@mmsplus.ng',
    newUserId: 'usr-2',
    newUserEmail: 'amaka@mmsplus.ng',
  });
  assert.equal(emailCheck.valid, false);

  const validCheck = validateReferralAttribution({
    referrerUserId: 'usr-1',
    referrerEmail: 'amaka@mmsplus.ng',
    newUserId: 'usr-2',
    newUserEmail: 'friend@lagosport.ng',
  });
  assert.equal(validCheck.valid, true);
});

test('normalizeSignupRole and getAccountRoleDisplay differentiate Reader, Publisher, and Creator accounts', () => {
  assert.equal(normalizeSignupRole('reader'), 'reader');
  assert.equal(normalizeSignupRole('publisher'), 'publisher');
  assert.equal(normalizeSignupRole('creator'), 'creator');
  assert.equal(normalizeSignupRole('admin'), 'reader');
  assert.equal(normalizeSignupRole(undefined), 'reader');

  assert.equal(getAccountRoleDisplay('reader').accountLabel, 'Reader Account');
  assert.equal(getAccountRoleDisplay('publisher').accountLabel, 'Publisher Account');
  assert.equal(getAccountRoleDisplay('creator').accountLabel, 'Creator Account');
  assert.equal(getAccountRoleDisplay('admin').accountLabel, 'Administrator');
});

