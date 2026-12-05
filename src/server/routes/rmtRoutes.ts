import { Router } from 'express';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  beneficiaries,
  paymentMethods,
  remittanceTransfers,
  settlementReceipts,
  tradeOrders,
  tradingAccounts,
  tradingPositions,
  userPreferences,
} from '../../db/schema.ts';
import { requireAuth, type AuthRequest } from '../../middleware/auth.ts';
import { buildAggregatedSnapshot } from '../marketService.ts';
import { getClientIp, writeAuditLog } from '../security.ts';

export const rmtRouter = Router();
rmtRouter.use(requireAuth);

const VALID_RAILS = new Set([
  'PAYPAL',
  'VISA_CARD',
  'WISE_PLATFORM',
  'SWIFT_IBAN',
  'MPESA_MOBILE',
  'MASTERCARD',
]);

const VALID_PURPOSES = new Set([
  'Family & Friends',
  'Business & Trade',
  'Tuition & Education',
  'Property & Assets',
  'Travel & Living',
]);

const VALID_DESK_TYPES = new Set(['FX_SPOT', 'BULLION_VAULT', 'CRYPTO_DESK']);
const VALID_PM_TYPES = new Set(['VISA', 'MASTERCARD', 'PAYPAL', 'WISE', 'SWIFT', 'MPESA']);

const RAIL_FEES: Record<string, { pct: number; flat: number }> = {
  PAYPAL: { pct: 0.018, flat: 0.99 },
  VISA_CARD: { pct: 0.015, flat: 0 },
  WISE_PLATFORM: { pct: 0.0065, flat: 1.25 },
  SWIFT_IBAN: { pct: 0.004, flat: 12.0 },
  MPESA_MOBILE: { pct: 0.009, flat: 0.5 },
  MASTERCARD: { pct: 0.016, flat: 0 },
};

const MAJOR_FIAT = new Set([
  'USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD', 'NZD', 'CNY', 'HKD', 'SGD', 'SEK',
]);
const METALS = new Set(['XAU', 'XAG', 'XPT', 'XPD']);
const CRYPTO = new Set([
  'BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'ADA', 'DOGE', 'LTC', 'AVAX', 'LINK', 'DOT', 'TRX',
]);

function getSpreadBps(code: string): number {
  if (MAJOR_FIAT.has(code)) return 2.5;
  if (METALS.has(code)) return 18;
  if (CRYPTO.has(code)) return 22;
  return 12;
}

async function buildWorkspacePayload(userId: number) {
  const [
    acctRows,
    posRows,
    ordRows,
    benRows,
    pmRows,
    txRows,
    stlRows,
    prefRows,
  ] = await Promise.all([
    db
      .select()
      .from(tradingAccounts)
      .where(eq(tradingAccounts.userId, userId))
      .orderBy(tradingAccounts.id),
    db
      .select()
      .from(tradingPositions)
      .where(eq(tradingPositions.userId, userId)),
    db
      .select()
      .from(tradeOrders)
      .where(eq(tradeOrders.userId, userId))
      .orderBy(desc(tradeOrders.createdAt))
      .limit(180),
    db
      .select()
      .from(beneficiaries)
      .where(eq(beneficiaries.userId, userId))
      .orderBy(desc(beneficiaries.createdAt))
      .limit(20),
    db
      .select()
      .from(paymentMethods)
      .where(eq(paymentMethods.userId, userId))
      .orderBy(desc(paymentMethods.isDefault), desc(paymentMethods.createdAt)),
    db
      .select()
      .from(remittanceTransfers)
      .where(eq(remittanceTransfers.userId, userId))
      .orderBy(desc(remittanceTransfers.createdAt))
      .limit(40),
    db
      .select()
      .from(settlementReceipts)
      .where(eq(settlementReceipts.userId, userId))
      .orderBy(desc(settlementReceipts.createdAt))
      .limit(30),
    db
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId))
      .limit(1),
  ]);

  const accounts = acctRows.map((a) => ({
    id: String(a.id),
    name: a.name,
    deskType: a.deskType,
    startingEquityUsd: a.startingEquityUsd,
    cashBalanceUsd: a.cashBalanceUsd,
    realizedPnlUsd: a.realizedPnlUsd,
    createdAt: a.createdAt.getTime(),
    positions: posRows
      .filter((p) => p.accountId === a.id)
      .map((p) => ({
        instrumentCode: p.instrumentCode,
        units: p.units,
        avgEntryUsd: p.avgEntryUsd,
      })),
    orders: ordRows
      .filter((o) => o.accountId === a.id)
      .slice(0, 60)
      .map((o) => ({
        id: String(o.id),
        accountId: String(o.accountId),
        side: o.side,
        instrumentCode: o.instrumentCode,
        units: o.units,
        executionPriceUsd: o.executionPriceUsd,
        totalUsd: o.totalUsd,
        realizedPnlUsd: o.realizedPnlUsd ?? undefined,
        timestamp: o.createdAt.getTime(),
      })),
  }));

  const prefs = prefRows[0];

  return {
    pinnedQuotes: prefs?.pinnedQuotes || ['EUR', 'GBP', 'JPY', 'CHF', 'BTC', 'XAU'],
    autoSaveBeneficiary: prefs?.autoSaveBeneficiary ?? true,
    activeTradingAccountId: prefs?.activeTradingAccountId
      ? String(prefs.activeTradingAccountId)
      : accounts[0]?.id || '',
    beneficiaries: benRows.map((b) => ({
      id: String(b.id),
      name: b.name,
      country: b.country,
      currency: b.currency,
      rail: b.rail,
      accountRef: b.accountRef,
      createdAt: b.createdAt.getTime(),
    })),
    paymentMethods: pmRows.map((p) => ({
      id: String(p.id),
      type: p.methodType,
      label: p.label,
      holderName: p.holderName,
      maskedIdentifier: p.maskedIdentifier,
      expiry: p.expiry ?? undefined,
      currency: p.currency,
      isDefault: p.isDefault,
      addedAt: p.createdAt.getTime(),
    })),
    transfers: txRows.map((t) => ({
      id: String(t.id),
      referenceCode: t.referenceCode,
      beneficiaryName: t.beneficiaryName,
      beneficiaryRef: t.beneficiaryRef,
      destinationCurrency: t.destinationCurrency,
      sourceAmountUsd: t.sourceAmountUsd,
      feeUsd: t.feeUsd,
      fxRate: t.fxRate,
      netRecipientPayout: t.netRecipientPayout,
      rail: t.rail,
      purpose: t.purpose,
      fundingSourceLabel: t.fundingSourceLabel,
      fundingTradingAccountId: t.fundingTradingAccountId
        ? String(t.fundingTradingAccountId)
        : undefined,
      step: t.step,
      createdAt: t.createdAt.getTime(),
      updatedAt: t.updatedAt.getTime(),
    })),
    settlements: stlRows.map((s) => ({
      id: String(s.id),
      referenceCode: s.referenceCode,
      paymentMethodId: s.paymentMethodId ? String(s.paymentMethodId) : '',
      paymentMethodLabel: s.paymentMethodLabel,
      tradingAccountId: String(s.tradingAccountId),
      tradingAccountName: s.tradingAccountName,
      amountUsd: s.amountUsd,
      railType: s.railType,
      createdAt: s.createdAt.getTime(),
    })),
    tradingAccounts: accounts,
  };
}

rmtRouter.get('/workspace', async (req: AuthRequest, res) => {
  try {
    const payload = await buildWorkspacePayload(req.authUser!.id);
    res.json(payload);
  } catch (err) {
    console.error('Load workspace error:', err);
    res.status(500).json({ error: 'Unable to load workspace from PostgreSQL.' });
  }
});

rmtRouter.put('/preferences', async (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  const pinnedQuotes = Array.isArray(req.body?.pinnedQuotes)
    ? req.body.pinnedQuotes
        .filter((c: unknown) => typeof c === 'string' && c.length >= 2 && c.length <= 8)
        .slice(0, 24)
    : undefined;
  const autoSaveBeneficiary =
    typeof req.body?.autoSaveBeneficiary === 'boolean'
      ? req.body.autoSaveBeneficiary
      : undefined;
  const activeAccountIdRaw = req.body?.activeTradingAccountId;
  const activeTradingAccountId =
    activeAccountIdRaw && Number.isInteger(Number(activeAccountIdRaw))
      ? Number(activeAccountIdRaw)
      : undefined;

  try {
    const [existing] = await db
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId))
      .limit(1);

    await db
      .insert(userPreferences)
      .values({
        userId,
        pinnedQuotes: pinnedQuotes || existing?.pinnedQuotes || ['EUR', 'GBP', 'JPY', 'CHF', 'BTC', 'XAU'],
        autoSaveBeneficiary: autoSaveBeneficiary ?? existing?.autoSaveBeneficiary ?? true,
        activeTradingAccountId: activeTradingAccountId ?? existing?.activeTradingAccountId ?? null,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: userPreferences.userId,
        set: {
          pinnedQuotes: pinnedQuotes || existing?.pinnedQuotes || ['EUR', 'GBP', 'JPY', 'CHF', 'BTC', 'XAU'],
          autoSaveBeneficiary: autoSaveBeneficiary ?? existing?.autoSaveBeneficiary ?? true,
          activeTradingAccountId: activeTradingAccountId ?? existing?.activeTradingAccountId ?? null,
          updatedAt: new Date(),
        },
      });

    res.json({ ok: true });
  } catch (err) {
    console.error('Save preferences error:', err);
    res.status(500).json({ error: 'Unable to save preferences.' });
  }
});

rmtRouter.delete('/beneficiaries/:id', async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid beneficiary ID.' });
    return;
  }
  try {
    await db
      .delete(beneficiaries)
      .where(and(eq(beneficiaries.id, id), eq(beneficiaries.userId, req.authUser!.id)));
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete beneficiary error:', err);
    res.status(500).json({ error: 'Unable to remove beneficiary.' });
  }
});

rmtRouter.post('/payment-methods', async (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  const methodType = String(req.body?.type || '').toUpperCase();
  const label = String(req.body?.label || '').trim().slice(0, 60);
  const holderName = String(req.body?.holderName || '').trim().toUpperCase().slice(0, 60);
  const rawIdentifier = String(req.body?.rawIdentifier || '').trim().slice(0, 48);
  const expiry = req.body?.expiry ? String(req.body.expiry).trim().slice(0, 10) : null;

  if (!VALID_PM_TYPES.has(methodType)) {
    res.status(400).json({ error: 'Unsupported payment rail type.' });
    return;
  }
  if (!holderName || rawIdentifier.length < 4) {
    res.status(400).json({ error: 'Holder name and card/wallet identifier are required.' });
    return;
  }

  const tail = rawIdentifier.slice(-4);
  const maskedIdentifier =
    methodType === 'VISA' || methodType === 'MASTERCARD'
      ? `${rawIdentifier.slice(0, 4) || '4000'} •••• •••• ${tail}`
      : rawIdentifier.includes('@')
      ? rawIdentifier
      : `${methodType} •••• ${tail}`;

  try {
    const [created] = await db
      .insert(paymentMethods)
      .values({
        userId,
        methodType,
        label: label || `${methodType} Rail (Simulated)`,
        holderName,
        maskedIdentifier,
        expiry,
        currency: 'USD',
        isDefault: false,
      })
      .returning();

    await writeAuditLog({
      actorUserId: userId,
      targetUserId: userId,
      eventType: 'PAYMENT_METHOD_LINKED',
      severity: 'INFO',
      summary: `Linked simulated ${methodType} rail (${maskedIdentifier})`,
      ipAddress: getClientIp(req),
    });

    res.status(201).json({
      paymentMethod: {
        id: String(created.id),
        type: created.methodType,
        label: created.label,
        holderName: created.holderName,
        maskedIdentifier: created.maskedIdentifier,
        expiry: created.expiry ?? undefined,
        currency: created.currency,
        isDefault: created.isDefault,
        addedAt: created.createdAt.getTime(),
      },
    });
  } catch (err) {
    console.error('Add payment method error:', err);
    res.status(500).json({ error: 'Unable to link payment method.' });
  }
});

rmtRouter.patch('/payment-methods/:id/default', async (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid payment method ID.' });
    return;
  }

  try {
    await db.transaction(async (tx) => {
      await tx
        .update(paymentMethods)
        .set({ isDefault: false })
        .where(eq(paymentMethods.userId, userId));
      await tx
        .update(paymentMethods)
        .set({ isDefault: true })
        .where(and(eq(paymentMethods.id, id), eq(paymentMethods.userId, userId)));
    });
    res.json({ ok: true });
  } catch (err) {
    console.error('Set default payment method error:', err);
    res.status(500).json({ error: 'Unable to set default payment method.' });
  }
});

rmtRouter.delete('/payment-methods/:id', async (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid payment method ID.' });
    return;
  }

  try {
    const existing = await db
      .select()
      .from(paymentMethods)
      .where(eq(paymentMethods.userId, userId));

    if (existing.length <= 1) {
      res.status(400).json({ error: 'At least one settlement method must remain linked.' });
      return;
    }

    await db
      .delete(paymentMethods)
      .where(and(eq(paymentMethods.id, id), eq(paymentMethods.userId, userId)));

    const remaining = await db
      .select()
      .from(paymentMethods)
      .where(eq(paymentMethods.userId, userId));

    if (remaining.length > 0 && !remaining.some((p) => p.isDefault)) {
      await db
        .update(paymentMethods)
        .set({ isDefault: true })
        .where(eq(paymentMethods.id, remaining[0].id));
    }

    res.json({ ok: true });
  } catch (err) {
    console.error('Delete payment method error:', err);
    res.status(500).json({ error: 'Unable to remove payment method.' });
  }
});

rmtRouter.post('/settlements/deposit', async (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  const pmId = Number(req.body?.paymentMethodId);
  const acctId = Number(req.body?.tradingAccountId);
  const amountUsd = Number(req.body?.amountUsd);

  if (!Number.isInteger(pmId) || !Number.isInteger(acctId) || !Number.isFinite(amountUsd) || amountUsd < 10 || amountUsd > 1_000_000) {
    res.status(400).json({ error: 'Deposit amount must be between $10 and $1,000,000.' });
    return;
  }

  try {
    const receipt = await db.transaction(async (tx) => {
      const [pm] = await tx
        .select()
        .from(paymentMethods)
        .where(and(eq(paymentMethods.id, pmId), eq(paymentMethods.userId, userId)))
        .limit(1);
      if (!pm) throw new Error('PM_NOT_FOUND');

      const [acct] = await tx
        .select()
        .from(tradingAccounts)
        .where(and(eq(tradingAccounts.id, acctId), eq(tradingAccounts.userId, userId)))
        .limit(1);
      if (!acct) throw new Error('ACCT_NOT_FOUND');

      await tx
        .update(tradingAccounts)
        .set({
          cashBalanceUsd: Number((acct.cashBalanceUsd + amountUsd).toFixed(2)),
          startingEquityUsd: Number((acct.startingEquityUsd + amountUsd).toFixed(2)),
        })
        .where(eq(tradingAccounts.id, acct.id));

      const refCode = `STL-${String(Date.now()).slice(-6)}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;

      const [inserted] = await tx
        .insert(settlementReceipts)
        .values({
          userId,
          referenceCode: refCode,
          paymentMethodId: pm.id,
          paymentMethodLabel: `${pm.label} (${pm.maskedIdentifier})`,
          tradingAccountId: acct.id,
          tradingAccountName: acct.name,
          amountUsd: Number(amountUsd.toFixed(2)),
          railType: pm.methodType,
          isSimulated: true,
        })
        .returning();

      return inserted;
    });

    await writeAuditLog({
      actorUserId: userId,
      targetUserId: userId,
      eventType: 'SIMULATED_DEPOSIT',
      severity: 'INFO',
      summary: `Simulated deposit of $${receipt.amountUsd.toFixed(2)} into ${receipt.tradingAccountName}`,
      metadata: { referenceCode: receipt.referenceCode },
      ipAddress: getClientIp(req),
    });

    res.status(201).json({
      receipt: {
        id: String(receipt.id),
        referenceCode: receipt.referenceCode,
        paymentMethodId: receipt.paymentMethodId ? String(receipt.paymentMethodId) : '',
        paymentMethodLabel: receipt.paymentMethodLabel,
        tradingAccountId: String(receipt.tradingAccountId),
        tradingAccountName: receipt.tradingAccountName,
        amountUsd: receipt.amountUsd,
        railType: receipt.railType,
        createdAt: receipt.createdAt.getTime(),
      },
    });
  } catch (err: any) {
    if (err?.message === 'PM_NOT_FOUND' || err?.message === 'ACCT_NOT_FOUND') {
      res.status(404).json({ error: 'Selected payment method or trading desk was not found.' });
      return;
    }
    console.error('Deposit error:', err);
    res.status(500).json({ error: 'Settlement deposit failed.' });
  }
});

rmtRouter.post('/remittances', async (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  const beneficiaryName = String(req.body?.beneficiaryName || '').trim().slice(0, 80);
  const beneficiaryRef = String(req.body?.beneficiaryRef || '').trim().slice(0, 80);
  const beneficiaryCountry = String(req.body?.beneficiaryCountry || 'Global').trim().slice(0, 60);
  const destinationCurrency = String(req.body?.destinationCurrency || '').trim().toUpperCase();
  const sourceAmountUsd = Number(req.body?.sourceAmountUsd);
  const rail = String(req.body?.rail || '').toUpperCase();
  const purpose = String(req.body?.purpose || '');
  const fundingKind = req.body?.fundingKind === 'TRADING_ACCOUNT' ? 'TRADING_ACCOUNT' : 'PAYMENT_METHOD';
  const fundingId = Number(req.body?.fundingId);

  if (!beneficiaryName || !beneficiaryRef) {
    res.status(400).json({ error: 'Recipient name and account reference are required.' });
    return;
  }
  if (!Number.isFinite(sourceAmountUsd) || sourceAmountUsd <= 0 || sourceAmountUsd > 500_000) {
    res.status(400).json({ error: 'Transfer principal must be between $1 and $500,000.' });
    return;
  }
  if (!VALID_RAILS.has(rail) || !VALID_PURPOSES.has(purpose)) {
    res.status(400).json({ error: 'Invalid payout rail or transfer purpose.' });
    return;
  }

  try {
    // Recompute authoritative FX rate & fee on server
    const snapshot = await buildAggregatedSnapshot(false);
    const fxRate = destinationCurrency === 'USD' ? 1 : snapshot.ratesPerUsd[destinationCurrency];
    if (!fxRate || fxRate <= 0) {
      res.status(400).json({ error: `Live FX rate unavailable for ${destinationCurrency}.` });
      return;
    }

    const railSpec = RAIL_FEES[rail] || RAIL_FEES.PAYPAL;
    const feeUsd = Number((sourceAmountUsd * railSpec.pct + railSpec.flat).toFixed(2));
    const totalDebitUsd = Number((sourceAmountUsd + feeUsd).toFixed(2));
    const netRecipientPayout = Number((sourceAmountUsd * fxRate).toFixed(2));

    const createdTransfer = await db.transaction(async (tx) => {
      let fundingSourceLabel = '';
      let fundingTradingAccountId: number | null = null;

      if (fundingKind === 'TRADING_ACCOUNT') {
        const [acct] = await tx
          .select()
          .from(tradingAccounts)
          .where(and(eq(tradingAccounts.id, fundingId), eq(tradingAccounts.userId, userId)))
          .limit(1);
        if (!acct) throw new Error('ACCT_NOT_FOUND');
        if (acct.cashBalanceUsd < totalDebitUsd) {
          throw new Error(`INSUFFICIENT_FUNDS:${acct.name}:${acct.cashBalanceUsd.toFixed(2)}`);
        }
        await tx
          .update(tradingAccounts)
          .set({ cashBalanceUsd: Number((acct.cashBalanceUsd - totalDebitUsd).toFixed(2)) })
          .where(eq(tradingAccounts.id, acct.id));
        fundingSourceLabel = `${acct.name} (Simulated Cash)`;
        fundingTradingAccountId = acct.id;
      } else {
        const [pm] = await tx
          .select()
          .from(paymentMethods)
          .where(and(eq(paymentMethods.id, fundingId), eq(paymentMethods.userId, userId)))
          .limit(1);
        if (!pm) throw new Error('PM_NOT_FOUND');
        fundingSourceLabel = `${pm.label} (${pm.maskedIdentifier})`;
      }

      const referenceCode = `RMT-${String(Date.now()).slice(-6)}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;

      const [inserted] = await tx
        .insert(remittanceTransfers)
        .values({
          userId,
          referenceCode,
          beneficiaryName,
          beneficiaryRef,
          destinationCurrency,
          sourceAmountUsd: Number(sourceAmountUsd.toFixed(2)),
          feeUsd,
          fxRate,
          netRecipientPayout,
          rail,
          purpose,
          fundingSourceLabel,
          fundingTradingAccountId,
          step: 1,
          isSimulated: true,
        })
        .returning();

      const [prefs] = await tx
        .select()
        .from(userPreferences)
        .where(eq(userPreferences.userId, userId))
        .limit(1);

      if (prefs?.autoSaveBeneficiary ?? true) {
        const existingBen = await tx
          .select({ id: beneficiaries.id })
          .from(beneficiaries)
          .where(
            and(
              eq(beneficiaries.userId, userId),
              eq(beneficiaries.name, beneficiaryName),
              eq(beneficiaries.accountRef, beneficiaryRef)
            )
          )
          .limit(1);

        if (existingBen.length === 0) {
          await tx.insert(beneficiaries).values({
            userId,
            name: beneficiaryName,
            country: beneficiaryCountry,
            currency: destinationCurrency,
            rail,
            accountRef: beneficiaryRef,
          });
        }
      }

      return inserted;
    });

    await writeAuditLog({
      actorUserId: userId,
      targetUserId: userId,
      eventType: 'SIMULATED_REMITTANCE',
      severity: 'INFO',
      summary: `Dispatched simulated remittance ${createdTransfer.referenceCode}: $${createdTransfer.sourceAmountUsd.toFixed(2)} -> ${createdTransfer.netRecipientPayout} ${createdTransfer.destinationCurrency}`,
      metadata: { rail, destinationCurrency, referenceCode: createdTransfer.referenceCode },
      ipAddress: getClientIp(req),
    });

    res.status(201).json({
      transfer: {
        id: String(createdTransfer.id),
        referenceCode: createdTransfer.referenceCode,
        beneficiaryName: createdTransfer.beneficiaryName,
        beneficiaryRef: createdTransfer.beneficiaryRef,
        destinationCurrency: createdTransfer.destinationCurrency,
        sourceAmountUsd: createdTransfer.sourceAmountUsd,
        feeUsd: createdTransfer.feeUsd,
        fxRate: createdTransfer.fxRate,
        netRecipientPayout: createdTransfer.netRecipientPayout,
        rail: createdTransfer.rail,
        purpose: createdTransfer.purpose,
        fundingSourceLabel: createdTransfer.fundingSourceLabel,
        fundingTradingAccountId: createdTransfer.fundingTradingAccountId
          ? String(createdTransfer.fundingTradingAccountId)
          : undefined,
        step: createdTransfer.step,
        createdAt: createdTransfer.createdAt.getTime(),
        updatedAt: createdTransfer.updatedAt.getTime(),
      },
    });
  } catch (err: any) {
    if (typeof err?.message === 'string' && err.message.startsWith('INSUFFICIENT_FUNDS:')) {
      const [, acctName, avail] = err.message.split(':');
      res.status(400).json({ error: `Insufficient cash in ${acctName}. Available: $${avail}.` });
      return;
    }
    if (err?.message === 'ACCT_NOT_FOUND' || err?.message === 'PM_NOT_FOUND') {
      res.status(404).json({ error: 'Selected funding source was not found.' });
      return;
    }
    console.error('Create remittance error:', err);
    res.status(500).json({ error: 'Unable to dispatch simulated remittance.' });
  }
});

rmtRouter.patch('/remittances/:id/advance', async (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid transfer ID.' });
    return;
  }

  try {
    const [existing] = await db
      .select()
      .from(remittanceTransfers)
      .where(and(eq(remittanceTransfers.id, id), eq(remittanceTransfers.userId, userId)))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: 'Transfer not found.' });
      return;
    }
    if (existing.step >= 3) {
      res.json({ step: 3 });
      return;
    }

    const nextStep = existing.step + 1;
    await db
      .update(remittanceTransfers)
      .set({ step: nextStep, updatedAt: new Date() })
      .where(eq(remittanceTransfers.id, existing.id));

    res.json({ step: nextStep });
  } catch (err) {
    console.error('Advance remittance error:', err);
    res.status(500).json({ error: 'Unable to update transfer status.' });
  }
});

rmtRouter.post('/trading/accounts', async (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  const name = String(req.body?.name || '').trim().slice(0, 60);
  const deskType = String(req.body?.deskType || '').toUpperCase();
  const startingEquityUsd = Number(req.body?.startingEquityUsd);

  if (!name) {
    res.status(400).json({ error: 'Account name is required.' });
    return;
  }
  if (!VALID_DESK_TYPES.has(deskType)) {
    res.status(400).json({ error: 'Invalid desk type.' });
    return;
  }
  if (!Number.isFinite(startingEquityUsd) || startingEquityUsd < 100 || startingEquityUsd > 10_000_000) {
    res.status(400).json({ error: 'Starting paper equity must be between $100 and $10,000,000.' });
    return;
  }

  try {
    const [created] = await db
      .insert(tradingAccounts)
      .values({
        userId,
        name,
        deskType,
        startingEquityUsd: Number(startingEquityUsd.toFixed(2)),
        cashBalanceUsd: Number(startingEquityUsd.toFixed(2)),
        realizedPnlUsd: 0,
        isSimulated: true,
      })
      .returning();

    await db
      .update(userPreferences)
      .set({ activeTradingAccountId: created.id, updatedAt: new Date() })
      .where(eq(userPreferences.userId, userId));

    await writeAuditLog({
      actorUserId: userId,
      targetUserId: userId,
      eventType: 'TRADING_DESK_CREATED',
      severity: 'INFO',
      summary: `Created paper trading desk "${created.name}" ($${created.startingEquityUsd.toFixed(2)})`,
      ipAddress: getClientIp(req),
    });

    res.status(201).json({
      account: {
        id: String(created.id),
        name: created.name,
        deskType: created.deskType,
        startingEquityUsd: created.startingEquityUsd,
        cashBalanceUsd: created.cashBalanceUsd,
        realizedPnlUsd: created.realizedPnlUsd,
        positions: [],
        orders: [],
        createdAt: created.createdAt.getTime(),
      },
    });
  } catch (err) {
    console.error('Create trading account error:', err);
    res.status(500).json({ error: 'Unable to create paper trading account.' });
  }
});

rmtRouter.post('/trading/accounts/:id/reset', async (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid trading account ID.' });
    return;
  }

  try {
    await db.transaction(async (tx) => {
      const [acct] = await tx
        .select()
        .from(tradingAccounts)
        .where(and(eq(tradingAccounts.id, id), eq(tradingAccounts.userId, userId)))
        .limit(1);
      if (!acct) throw new Error('ACCT_NOT_FOUND');

      await tx
        .update(tradingAccounts)
        .set({
          cashBalanceUsd: acct.startingEquityUsd,
          realizedPnlUsd: 0,
        })
        .where(eq(tradingAccounts.id, acct.id));

      await tx.delete(tradingPositions).where(eq(tradingPositions.accountId, acct.id));
      await tx.delete(tradeOrders).where(eq(tradeOrders.accountId, acct.id));
    });

    await writeAuditLog({
      actorUserId: userId,
      targetUserId: userId,
      eventType: 'TRADING_DESK_RESET',
      severity: 'INFO',
      summary: `Reset paper trading desk #${id} to starting equity`,
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true });
  } catch (err: any) {
    if (err?.message === 'ACCT_NOT_FOUND') {
      res.status(404).json({ error: 'Trading account not found.' });
      return;
    }
    console.error('Reset trading account error:', err);
    res.status(500).json({ error: 'Unable to reset trading desk.' });
  }
});

rmtRouter.post('/trading/orders', async (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  const accountId = Number(req.body?.accountId);
  const side = req.body?.side === 'SELL' ? 'SELL' : req.body?.side === 'BUY' ? 'BUY' : null;
  const instrumentCode = String(req.body?.instrumentCode || '').trim().toUpperCase();
  const units = Number(req.body?.units);

  if (!Number.isInteger(accountId) || !side || !instrumentCode || instrumentCode === 'USD') {
    res.status(400).json({ error: 'Invalid paper order parameters.' });
    return;
  }
  if (!Number.isFinite(units) || units <= 0) {
    res.status(400).json({ error: 'Order units must be greater than zero.' });
    return;
  }

  try {
    // Server computes authoritative live Bid/Ask execution price
    const snapshot = await buildAggregatedSnapshot(false);
    const unitsPerUsd = snapshot.ratesPerUsd[instrumentCode];
    if (!unitsPerUsd || unitsPerUsd <= 0) {
      res.status(400).json({ error: `Live market quote unavailable for ${instrumentCode}.` });
      return;
    }
    const midUsd = 1 / unitsPerUsd;
    const halfSpreadRatio = getSpreadBps(instrumentCode) / 20000;
    const executionPriceUsd =
      side === 'BUY' ? midUsd * (1 + halfSpreadRatio) : midUsd * (1 - halfSpreadRatio);

    const orderResult = await db.transaction(async (tx) => {
      const [acct] = await tx
        .select()
        .from(tradingAccounts)
        .where(and(eq(tradingAccounts.id, accountId), eq(tradingAccounts.userId, userId)))
        .limit(1);
      if (!acct) throw new Error('ACCT_NOT_FOUND');

      if (side === 'BUY') {
        const totalUsd = Number((units * executionPriceUsd).toFixed(2));
        if (totalUsd > acct.cashBalanceUsd + 0.01) {
          throw new Error(`INSUFFICIENT_CASH:${acct.cashBalanceUsd.toFixed(2)}`);
        }

        const [existingPos] = await tx
          .select()
          .from(tradingPositions)
          .where(
            and(
              eq(tradingPositions.accountId, acct.id),
              eq(tradingPositions.instrumentCode, instrumentCode)
            )
          )
          .limit(1);

        if (existingPos) {
          const newUnits = existingPos.units + units;
          const weightedAvg =
            (existingPos.units * existingPos.avgEntryUsd + units * executionPriceUsd) / newUnits;
          await tx
            .update(tradingPositions)
            .set({ units: newUnits, avgEntryUsd: weightedAvg, updatedAt: new Date() })
            .where(eq(tradingPositions.id, existingPos.id));
        } else {
          await tx.insert(tradingPositions).values({
            accountId: acct.id,
            userId,
            instrumentCode,
            units,
            avgEntryUsd: executionPriceUsd,
          });
        }

        await tx
          .update(tradingAccounts)
          .set({
            cashBalanceUsd: Math.max(0, Number((acct.cashBalanceUsd - totalUsd).toFixed(2))),
          })
          .where(eq(tradingAccounts.id, acct.id));

        const [insertedOrder] = await tx
          .insert(tradeOrders)
          .values({
            accountId: acct.id,
            userId,
            side,
            instrumentCode,
            units,
            executionPriceUsd,
            totalUsd,
            isSimulated: true,
          })
          .returning();

        return insertedOrder;
      } else {
        const [existingPos] = await tx
          .select()
          .from(tradingPositions)
          .where(
            and(
              eq(tradingPositions.accountId, acct.id),
              eq(tradingPositions.instrumentCode, instrumentCode)
            )
          )
          .limit(1);

        if (!existingPos || existingPos.units <= 0) {
          throw new Error(`NO_POSITION:${instrumentCode}`);
        }

        const sellUnits = Math.min(units, existingPos.units);
        const proceedsUsd = Number((sellUnits * executionPriceUsd).toFixed(2));
        const realizedPnlUsd = Number(
          ((executionPriceUsd - existingPos.avgEntryUsd) * sellUnits).toFixed(2)
        );
        const remainingUnits = existingPos.units - sellUnits;

        if (remainingUnits <= 1e-9) {
          await tx.delete(tradingPositions).where(eq(tradingPositions.id, existingPos.id));
        } else {
          await tx
            .update(tradingPositions)
            .set({ units: remainingUnits, updatedAt: new Date() })
            .where(eq(tradingPositions.id, existingPos.id));
        }

        await tx
          .update(tradingAccounts)
          .set({
            cashBalanceUsd: Number((acct.cashBalanceUsd + proceedsUsd).toFixed(2)),
            realizedPnlUsd: Number((acct.realizedPnlUsd + realizedPnlUsd).toFixed(2)),
          })
          .where(eq(tradingAccounts.id, acct.id));

        const [insertedOrder] = await tx
          .insert(tradeOrders)
          .values({
            accountId: acct.id,
            userId,
            side,
            instrumentCode,
            units: sellUnits,
            executionPriceUsd,
            totalUsd: proceedsUsd,
            realizedPnlUsd,
            isSimulated: true,
          })
          .returning();

        return insertedOrder;
      }
    });

    await writeAuditLog({
      actorUserId: userId,
      targetUserId: userId,
      eventType: 'PAPER_ORDER_FILLED',
      severity: 'INFO',
      summary: `${orderResult.side} ${orderResult.units.toFixed(4)} ${orderResult.instrumentCode} @ $${orderResult.executionPriceUsd.toFixed(4)}`,
      metadata: { accountId, totalUsd: orderResult.totalUsd },
      ipAddress: getClientIp(req),
    });

    res.status(201).json({ order: orderResult });
  } catch (err: any) {
    if (err?.message === 'ACCT_NOT_FOUND') {
      res.status(404).json({ error: 'Trading account not found.' });
      return;
    }
    if (typeof err?.message === 'string' && err.message.startsWith('INSUFFICIENT_CASH:')) {
      const [, avail] = err.message.split(':');
      res.status(400).json({ error: `Order exceeds available cash ($${avail}).` });
      return;
    }
    if (typeof err?.message === 'string' && err.message.startsWith('NO_POSITION:')) {
      const [, code] = err.message.split(':');
      res.status(400).json({ error: `No open ${code} position to sell.` });
      return;
    }
    console.error('Paper order execution error:', err);
    res.status(500).json({ error: 'Unable to execute paper order.' });
  }
});

rmtRouter.post('/import-guest', async (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  const guestBeneficiaries = Array.isArray(req.body?.beneficiaries) ? req.body.beneficiaries.slice(0, 15) : [];
  const guestPinned = Array.isArray(req.body?.pinnedQuotes) ? req.body.pinnedQuotes.slice(0, 20) : [];

  try {
    await db.transaction(async (tx) => {
      if (guestPinned.length > 0) {
        const cleanPinned = guestPinned.filter(
          (c: unknown) => typeof c === 'string' && c.length >= 2 && c.length <= 8
        );
        if (cleanPinned.length > 0) {
          await tx
            .update(userPreferences)
            .set({ pinnedQuotes: cleanPinned, updatedAt: new Date() })
            .where(eq(userPreferences.userId, userId));
        }
      }

      if (guestBeneficiaries.length > 0) {
        const existing = await tx
          .select({ name: beneficiaries.name, accountRef: beneficiaries.accountRef })
          .from(beneficiaries)
          .where(eq(beneficiaries.userId, userId));
        const existingSet = new Set(
          existing.map((e) => `${e.name.toLowerCase()}::${e.accountRef.toLowerCase()}`)
        );

        for (const item of guestBeneficiaries) {
          const name = String(item?.name || '').trim().slice(0, 80);
          const country = String(item?.country || 'Global').trim().slice(0, 60);
          const currency = String(item?.currency || 'USD').trim().toUpperCase().slice(0, 8);
          const rail = VALID_RAILS.has(String(item?.rail)) ? String(item.rail) : 'WISE_PLATFORM';
          const accountRef = String(item?.accountRef || '').trim().slice(0, 80);
          if (!name || !accountRef) continue;
          const key = `${name.toLowerCase()}::${accountRef.toLowerCase()}`;
          if (!existingSet.has(key)) {
            existingSet.add(key);
            await tx.insert(beneficiaries).values({
              userId,
              name,
              country,
              currency,
              rail,
              accountRef,
            });
          }
        }
      }
    });

    const payload = await buildWorkspacePayload(userId);
    res.json(payload);
  } catch (err) {
    console.error('Guest import error:', err);
    res.status(500).json({ error: 'Unable to import guest workspace items.' });
  }
});
