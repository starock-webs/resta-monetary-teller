import {
  beneficiaries,
  paymentMethods,
  tradingAccounts,
  userPreferences,
} from '../db/schema.ts';

const DEFAULT_PINNED = ['EUR', 'GBP', 'JPY', 'CHF', 'BTC', 'XAU'];

export async function seedNewUserWorkspace(
  tx: any,
  userId: number,
  fullName: string
): Promise<number> {
  const insertedAccounts = await tx
    .insert(tradingAccounts)
    .values([
      {
        userId,
        name: 'RMT Sovereign FX Desk',
        deskType: 'FX_SPOT',
        startingEquityUsd: 25000,
        cashBalanceUsd: 25000,
        realizedPnlUsd: 0,
        isSimulated: true,
      },
      {
        userId,
        name: 'RMT Bullion & Vault',
        deskType: 'BULLION_VAULT',
        startingEquityUsd: 50000,
        cashBalanceUsd: 50000,
        realizedPnlUsd: 0,
        isSimulated: true,
      },
      {
        userId,
        name: 'RMT Digital Assets Pro',
        deskType: 'CRYPTO_DESK',
        startingEquityUsd: 15000,
        cashBalanceUsd: 15000,
        realizedPnlUsd: 0,
        isSimulated: true,
      },
    ])
    .returning();

  const firstAccountId = insertedAccounts[0]?.id ?? null;

  await tx.insert(beneficiaries).values([
    {
      userId,
      name: 'Wanjiku Kamau',
      country: 'Kenya',
      currency: 'KES',
      rail: 'MPESA_MOBILE',
      accountRef: '+254 712 884 310',
    },
    {
      userId,
      name: 'Liam Vance',
      country: 'United Kingdom',
      currency: 'GBP',
      rail: 'WISE_PLATFORM',
      accountRef: 'GB29 NWBK 6016 1331 9268 19',
    },
    {
      userId,
      name: 'Amara Okafor',
      country: 'Nigeria',
      currency: 'NGN',
      rail: 'VISA_CARD',
      accountRef: '4532 •••• •••• 7814',
    },
  ]);

  const upperHolder = (fullName || 'RMT MEMBER').toUpperCase().slice(0, 32);

  await tx.insert(paymentMethods).values([
    {
      userId,
      methodType: 'VISA',
      label: 'RMT Sovereign Visa (Simulated)',
      holderName: upperHolder,
      maskedIdentifier: '4921 •••• •••• 8412',
      expiry: '09/29',
      currency: 'USD',
      isDefault: true,
    },
    {
      userId,
      methodType: 'PAYPAL',
      label: 'PayPal Treasury Wallet (Simulated)',
      holderName: upperHolder,
      maskedIdentifier: 'PP-ID •••• 9940',
      currency: 'USD',
      isDefault: false,
    },
    {
      userId,
      methodType: 'SWIFT',
      label: 'Zurich Correspondent IBAN (Simulated)',
      holderName: upperHolder,
      maskedIdentifier: 'CH93 0076 •••• 1029 5',
      currency: 'USD',
      isDefault: false,
    },
  ]);

  await tx
    .insert(userPreferences)
    .values({
      userId,
      pinnedQuotes: DEFAULT_PINNED,
      autoSaveBeneficiary: true,
      activeTradingAccountId: firstAccountId,
    })
    .onConflictDoNothing();

  return firstAccountId;
}
