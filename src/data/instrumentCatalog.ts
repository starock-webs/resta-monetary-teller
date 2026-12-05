import type { Instrument } from '../types/rmt';

export const ECB_SUPPORTED_FIAT = new Set([
  'USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD', 'NZD', 'CNY', 'HKD',
  'SGD', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'HUF', 'RON', 'BGN', 'TRY',
  'ILS', 'INR', 'IDR', 'KRW', 'MYR', 'PHP', 'THB', 'ZAR', 'BRL', 'MXN',
  'ISK',
]);

export const REMITTANCE_CORRIDORS: { code: string; country: string; label: string }[] = [
  { code: 'GBP', country: 'United Kingdom', label: 'London / UK' },
  { code: 'EUR', country: 'Eurozone', label: 'EU / SEPA' },
  { code: 'KES', country: 'Kenya', label: 'Nairobi / KE' },
  { code: 'USD', country: 'United States', label: 'New York / US' },
  { code: 'NGN', country: 'Nigeria', label: 'Lagos / NG' },
  { code: 'INR', country: 'India', label: 'Mumbai / IN' },
  { code: 'AED', country: 'UAE', label: 'Dubai / AE' },
  { code: 'CAD', country: 'Canada', label: 'Toronto / CA' },
  { code: 'CHF', country: 'Switzerland', label: 'Zurich / CH' },
  { code: 'JPY', country: 'Japan', label: 'Tokyo / JP' },
  { code: 'AUD', country: 'Australia', label: 'Sydney / AU' },
  { code: 'ZAR', country: 'South Africa', label: 'Johannesburg / ZA' },
  { code: 'SGD', country: 'Singapore', label: 'Singapore / SG' },
  { code: 'UGX', country: 'Uganda', label: 'Kampala / UG' },
  { code: 'TZS', country: 'Tanzania', label: 'Dar es Salaam / TZ' },
  { code: 'RWF', country: 'Rwanda', label: 'Kigali / RW' },
  { code: 'GHS', country: 'Ghana', label: 'Accra / GH' },
  { code: 'PHP', country: 'Philippines', label: 'Manila / PH' },
  { code: 'BRL', country: 'Brazil', label: 'Sao Paulo / BR' },
  { code: 'CNY', country: 'China', label: 'Shanghai / CN' },
];

export const PULSE_CODES = ['BTC', 'XAU', 'ETH', 'XAG', 'SOL'] as const;

export const DEFAULT_PINNED_QUOTES = ['EUR', 'GBP', 'JPY', 'CHF', 'BTC', 'XAU'];

const FIAT_MAJOR: Instrument[] = [
  { code: 'USD', name: 'US Dollar', symbol: '$', category: 'FIAT_MAJOR', regionOrUnit: 'United States', decimals: 2, ecbSupported: true },
  { code: 'EUR', name: 'Euro', symbol: '€', category: 'FIAT_MAJOR', regionOrUnit: 'Eurozone', decimals: 2, ecbSupported: true },
  { code: 'GBP', name: 'British Pound', symbol: '£', category: 'FIAT_MAJOR', regionOrUnit: 'United Kingdom', decimals: 2, ecbSupported: true },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥', category: 'FIAT_MAJOR', regionOrUnit: 'Japan', decimals: 0, ecbSupported: true },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'Fr', category: 'FIAT_MAJOR', regionOrUnit: 'Switzerland', decimals: 2, ecbSupported: true },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$', category: 'FIAT_MAJOR', regionOrUnit: 'Canada', decimals: 2, ecbSupported: true },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', category: 'FIAT_MAJOR', regionOrUnit: 'Australia', decimals: 2, ecbSupported: true },
  { code: 'NZD', name: 'New Zealand Dollar', symbol: 'NZ$', category: 'FIAT_MAJOR', regionOrUnit: 'New Zealand', decimals: 2, ecbSupported: true },
  { code: 'CNY', name: 'Chinese Yuan', symbol: '¥', category: 'FIAT_MAJOR', regionOrUnit: 'China', decimals: 2, ecbSupported: true },
  { code: 'HKD', name: 'Hong Kong Dollar', symbol: 'HK$', category: 'FIAT_MAJOR', regionOrUnit: 'Hong Kong', decimals: 2, ecbSupported: true },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', category: 'FIAT_MAJOR', regionOrUnit: 'Singapore', decimals: 2, ecbSupported: true },
  { code: 'SEK', name: 'Swedish Krona', symbol: 'kr', category: 'FIAT_MAJOR', regionOrUnit: 'Sweden', decimals: 2, ecbSupported: true },
];

const FIAT_GLOBAL: Instrument[] = [
  { code: 'KES', name: 'Kenyan Shilling', symbol: 'KSh', category: 'FIAT_GLOBAL', regionOrUnit: 'Kenya', decimals: 2 },
  { code: 'NGN', name: 'Nigerian Naira', symbol: '₦', category: 'FIAT_GLOBAL', regionOrUnit: 'Nigeria', decimals: 2 },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', category: 'FIAT_GLOBAL', regionOrUnit: 'India', decimals: 2, ecbSupported: true },
  { code: 'AED', name: 'UAE Dirham', symbol: 'د.إ', category: 'FIAT_GLOBAL', regionOrUnit: 'United Arab Emirates', decimals: 2 },
  { code: 'ZAR', name: 'South African Rand', symbol: 'R', category: 'FIAT_GLOBAL', regionOrUnit: 'South Africa', decimals: 2, ecbSupported: true },
  { code: 'UGX', name: 'Ugandan Shilling', symbol: 'USh', category: 'FIAT_GLOBAL', regionOrUnit: 'Uganda', decimals: 0 },
  { code: 'TZS', name: 'Tanzanian Shilling', symbol: 'TSh', category: 'FIAT_GLOBAL', regionOrUnit: 'Tanzania', decimals: 0 },
  { code: 'RWF', name: 'Rwandan Franc', symbol: 'FRw', category: 'FIAT_GLOBAL', regionOrUnit: 'Rwanda', decimals: 0 },
  { code: 'GHS', name: 'Ghanaian Cedi', symbol: '₵', category: 'FIAT_GLOBAL', regionOrUnit: 'Ghana', decimals: 2 },
  { code: 'PHP', name: 'Philippine Peso', symbol: '₱', category: 'FIAT_GLOBAL', regionOrUnit: 'Philippines', decimals: 2, ecbSupported: true },
  { code: 'BRL', name: 'Brazilian Real', symbol: 'R$', category: 'FIAT_GLOBAL', regionOrUnit: 'Brazil', decimals: 2, ecbSupported: true },
  { code: 'NOK', name: 'Norwegian Krone', symbol: 'kr', category: 'FIAT_GLOBAL', regionOrUnit: 'Norway', decimals: 2, ecbSupported: true },
  { code: 'DKK', name: 'Danish Krone', symbol: 'kr', category: 'FIAT_GLOBAL', regionOrUnit: 'Denmark', decimals: 2, ecbSupported: true },
  { code: 'PLN', name: 'Polish Zloty', symbol: 'zł', category: 'FIAT_GLOBAL', regionOrUnit: 'Poland', decimals: 2, ecbSupported: true },
  { code: 'CZK', name: 'Czech Koruna', symbol: 'Kč', category: 'FIAT_GLOBAL', regionOrUnit: 'Czechia', decimals: 2, ecbSupported: true },
  { code: 'HUF', name: 'Hungarian Forint', symbol: 'Ft', category: 'FIAT_GLOBAL', regionOrUnit: 'Hungary', decimals: 0, ecbSupported: true },
  { code: 'RON', name: 'Romanian Leu', symbol: 'lei', category: 'FIAT_GLOBAL', regionOrUnit: 'Romania', decimals: 2, ecbSupported: true },
  { code: 'BGN', name: 'Bulgarian Lev', symbol: 'лв', category: 'FIAT_GLOBAL', regionOrUnit: 'Bulgaria', decimals: 2, ecbSupported: true },
  { code: 'TRY', name: 'Turkish Lira', symbol: '₺', category: 'FIAT_GLOBAL', regionOrUnit: 'Turkey', decimals: 2, ecbSupported: true },
  { code: 'ILS', name: 'Israeli New Shekel', symbol: '₪', category: 'FIAT_GLOBAL', regionOrUnit: 'Israel', decimals: 2, ecbSupported: true },
  { code: 'SAR', name: 'Saudi Riyal', symbol: '﷼', category: 'FIAT_GLOBAL', regionOrUnit: 'Saudi Arabia', decimals: 2 },
  { code: 'QAR', name: 'Qatari Riyal', symbol: 'QR', category: 'FIAT_GLOBAL', regionOrUnit: 'Qatar', decimals: 2 },
  { code: 'KWD', name: 'Kuwaiti Dinar', symbol: 'KD', category: 'FIAT_GLOBAL', regionOrUnit: 'Kuwait', decimals: 3 },
  { code: 'BHD', name: 'Bahraini Dinar', symbol: 'BD', category: 'FIAT_GLOBAL', regionOrUnit: 'Bahrain', decimals: 3 },
  { code: 'OMR', name: 'Omani Rial', symbol: 'OMR', category: 'FIAT_GLOBAL', regionOrUnit: 'Oman', decimals: 3 },
  { code: 'JOD', name: 'Jordanian Dinar', symbol: 'JD', category: 'FIAT_GLOBAL', regionOrUnit: 'Jordan', decimals: 3 },
  { code: 'EGP', name: 'Egyptian Pound', symbol: 'E£', category: 'FIAT_GLOBAL', regionOrUnit: 'Egypt', decimals: 2 },
  { code: 'MAD', name: 'Moroccan Dirham', symbol: 'MAD', category: 'FIAT_GLOBAL', regionOrUnit: 'Morocco', decimals: 2 },
  { code: 'TND', name: 'Tunisian Dinar', symbol: 'DT', category: 'FIAT_GLOBAL', regionOrUnit: 'Tunisia', decimals: 3 },
  { code: 'DZD', name: 'Algerian Dinar', symbol: 'DA', category: 'FIAT_GLOBAL', regionOrUnit: 'Algeria', decimals: 2 },
  { code: 'ETB', name: 'Ethiopian Birr', symbol: 'Br', category: 'FIAT_GLOBAL', regionOrUnit: 'Ethiopia', decimals: 2 },
  { code: 'XOF', name: 'West African CFA Franc', symbol: 'CFA', category: 'FIAT_GLOBAL', regionOrUnit: 'WAEMU', decimals: 0 },
  { code: 'XAF', name: 'Central African CFA Franc', symbol: 'FCFA', category: 'FIAT_GLOBAL', regionOrUnit: 'CEMAC', decimals: 0 },
  { code: 'MWK', name: 'Malawian Kwacha', symbol: 'MK', category: 'FIAT_GLOBAL', regionOrUnit: 'Malawi', decimals: 2 },
  { code: 'ZMW', name: 'Zambian Kwacha', symbol: 'ZK', category: 'FIAT_GLOBAL', regionOrUnit: 'Zambia', decimals: 2 },
  { code: 'BWP', name: 'Botswana Pula', symbol: 'P', category: 'FIAT_GLOBAL', regionOrUnit: 'Botswana', decimals: 2 },
  { code: 'MUR', name: 'Mauritian Rupee', symbol: '₨', category: 'FIAT_GLOBAL', regionOrUnit: 'Mauritius', decimals: 2 },
  { code: 'SCR', name: 'Seychellois Rupee', symbol: 'SR', category: 'FIAT_GLOBAL', regionOrUnit: 'Seychelles', decimals: 2 },
  { code: 'NAD', name: 'Namibian Dollar', symbol: 'N$', category: 'FIAT_GLOBAL', regionOrUnit: 'Namibia', decimals: 2 },
  { code: 'MZN', name: 'Mozambican Metical', symbol: 'MT', category: 'FIAT_GLOBAL', regionOrUnit: 'Mozambique', decimals: 2 },
  { code: 'AOA', name: 'Angolan Kwanza', symbol: 'Kz', category: 'FIAT_GLOBAL', regionOrUnit: 'Angola', decimals: 2 },
  { code: 'MXN', name: 'Mexican Peso', symbol: 'Mex$', category: 'FIAT_GLOBAL', regionOrUnit: 'Mexico', decimals: 2, ecbSupported: true },
  { code: 'ARS', name: 'Argentine Peso', symbol: 'AR$', category: 'FIAT_GLOBAL', regionOrUnit: 'Argentina', decimals: 2 },
  { code: 'CLP', name: 'Chilean Peso', symbol: 'CL$', category: 'FIAT_GLOBAL', regionOrUnit: 'Chile', decimals: 0 },
  { code: 'COP', name: 'Colombian Peso', symbol: 'CO$', category: 'FIAT_GLOBAL', regionOrUnit: 'Colombia', decimals: 0 },
  { code: 'PEN', name: 'Peruvian Sol', symbol: 'S/', category: 'FIAT_GLOBAL', regionOrUnit: 'Peru', decimals: 2 },
  { code: 'UYU', name: 'Uruguayan Peso', symbol: '$U', category: 'FIAT_GLOBAL', regionOrUnit: 'Uruguay', decimals: 2 },
  { code: 'BOB', name: 'Bolivian Boliviano', symbol: 'Bs', category: 'FIAT_GLOBAL', regionOrUnit: 'Bolivia', decimals: 2 },
  { code: 'PYG', name: 'Paraguayan Guarani', symbol: '₲', category: 'FIAT_GLOBAL', regionOrUnit: 'Paraguay', decimals: 0 },
  { code: 'CRC', name: 'Costa Rican Colon', symbol: '₡', category: 'FIAT_GLOBAL', regionOrUnit: 'Costa Rica', decimals: 2 },
  { code: 'GTQ', name: 'Guatemalan Quetzal', symbol: 'Q', category: 'FIAT_GLOBAL', regionOrUnit: 'Guatemala', decimals: 2 },
  { code: 'DOP', name: 'Dominican Peso', symbol: 'RD$', category: 'FIAT_GLOBAL', regionOrUnit: 'Dominican Republic', decimals: 2 },
  { code: 'JMD', name: 'Jamaican Dollar', symbol: 'J$', category: 'FIAT_GLOBAL', regionOrUnit: 'Jamaica', decimals: 2 },
  { code: 'TTD', name: 'Trinidad & Tobago Dollar', symbol: 'TT$', category: 'FIAT_GLOBAL', regionOrUnit: 'Trinidad & Tobago', decimals: 2 },
  { code: 'KRW', name: 'South Korean Won', symbol: '₩', category: 'FIAT_GLOBAL', regionOrUnit: 'South Korea', decimals: 0, ecbSupported: true },
  { code: 'TWD', name: 'New Taiwan Dollar', symbol: 'NT$', category: 'FIAT_GLOBAL', regionOrUnit: 'Taiwan', decimals: 2 },
  { code: 'THB', name: 'Thai Baht', symbol: '฿', category: 'FIAT_GLOBAL', regionOrUnit: 'Thailand', decimals: 2, ecbSupported: true },
  { code: 'MYR', name: 'Malaysian Ringgit', symbol: 'RM', category: 'FIAT_GLOBAL', regionOrUnit: 'Malaysia', decimals: 2, ecbSupported: true },
  { code: 'IDR', name: 'Indonesian Rupiah', symbol: 'Rp', category: 'FIAT_GLOBAL', regionOrUnit: 'Indonesia', decimals: 0, ecbSupported: true },
  { code: 'VND', name: 'Vietnamese Dong', symbol: '₫', category: 'FIAT_GLOBAL', regionOrUnit: 'Vietnam', decimals: 0 },
  { code: 'PKR', name: 'Pakistani Rupee', symbol: '₨', category: 'FIAT_GLOBAL', regionOrUnit: 'Pakistan', decimals: 2 },
  { code: 'BDT', name: 'Bangladeshi Taka', symbol: '৳', category: 'FIAT_GLOBAL', regionOrUnit: 'Bangladesh', decimals: 2 },
  { code: 'LKR', name: 'Sri Lankan Rupee', symbol: 'Rs', category: 'FIAT_GLOBAL', regionOrUnit: 'Sri Lanka', decimals: 2 },
  { code: 'NPR', name: 'Nepalese Rupee', symbol: 'रू', category: 'FIAT_GLOBAL', regionOrUnit: 'Nepal', decimals: 2 },
  { code: 'KZT', name: 'Kazakhstani Tenge', symbol: '₸', category: 'FIAT_GLOBAL', regionOrUnit: 'Kazakhstan', decimals: 2 },
  { code: 'UZS', name: 'Uzbekistani Som', symbol: 'soʻm', category: 'FIAT_GLOBAL', regionOrUnit: 'Uzbekistan', decimals: 0 },
  { code: 'GEL', name: 'Georgian Lari', symbol: '₾', category: 'FIAT_GLOBAL', regionOrUnit: 'Georgia', decimals: 2 },
  { code: 'AZN', name: 'Azerbaijani Manat', symbol: '₼', category: 'FIAT_GLOBAL', regionOrUnit: 'Azerbaijan', decimals: 2 },
  { code: 'AMD', name: 'Armenian Dram', symbol: '֏', category: 'FIAT_GLOBAL', regionOrUnit: 'Armenia', decimals: 0 },
  { code: 'UAH', name: 'Ukrainian Hryvnia', symbol: '₴', category: 'FIAT_GLOBAL', regionOrUnit: 'Ukraine', decimals: 2 },
  { code: 'RSD', name: 'Serbian Dinar', symbol: 'din', category: 'FIAT_GLOBAL', regionOrUnit: 'Serbia', decimals: 2 },
  { code: 'BAM', name: 'Bosnia Convertible Mark', symbol: 'KM', category: 'FIAT_GLOBAL', regionOrUnit: 'Bosnia & Herzegovina', decimals: 2 },
  { code: 'MKD', name: 'Macedonian Denar', symbol: 'ден', category: 'FIAT_GLOBAL', regionOrUnit: 'North Macedonia', decimals: 2 },
  { code: 'ALL', name: 'Albanian Lek', symbol: 'L', category: 'FIAT_GLOBAL', regionOrUnit: 'Albania', decimals: 0 },
  { code: 'ISK', name: 'Icelandic Krona', symbol: 'kr', category: 'FIAT_GLOBAL', regionOrUnit: 'Iceland', decimals: 0, ecbSupported: true },
  { code: 'FJD', name: 'Fijian Dollar', symbol: 'FJ$', category: 'FIAT_GLOBAL', regionOrUnit: 'Fiji', decimals: 2 },
  { code: 'PGK', name: 'Papua New Guinean Kina', symbol: 'K', category: 'FIAT_GLOBAL', regionOrUnit: 'Papua New Guinea', decimals: 2 },
  { code: 'BND', name: 'Brunei Dollar', symbol: 'B$', category: 'FIAT_GLOBAL', regionOrUnit: 'Brunei', decimals: 2 },
  { code: 'KHR', name: 'Cambodian Riel', symbol: '៛', category: 'FIAT_GLOBAL', regionOrUnit: 'Cambodia', decimals: 0 },
  { code: 'LAK', name: 'Lao Kip', symbol: '₭', category: 'FIAT_GLOBAL', regionOrUnit: 'Laos', decimals: 0 },
  { code: 'MMK', name: 'Myanmar Kyat', symbol: 'K', category: 'FIAT_GLOBAL', regionOrUnit: 'Myanmar', decimals: 0 },
  { code: 'MNT', name: 'Mongolian Tugrik', symbol: '₮', category: 'FIAT_GLOBAL', regionOrUnit: 'Mongolia', decimals: 0 },
  { code: 'MOP', name: 'Macanese Pataca', symbol: 'MOP$', category: 'FIAT_GLOBAL', regionOrUnit: 'Macau', decimals: 2 },
  { code: 'BMD', name: 'Bermudian Dollar', symbol: 'BD$', category: 'FIAT_GLOBAL', regionOrUnit: 'Bermuda', decimals: 2 },
  { code: 'BSD', name: 'Bahamian Dollar', symbol: 'B$', category: 'FIAT_GLOBAL', regionOrUnit: 'Bahamas', decimals: 2 },
  { code: 'BBD', name: 'Barbadian Dollar', symbol: 'Bds$', category: 'FIAT_GLOBAL', regionOrUnit: 'Barbados', decimals: 2 },
  { code: 'BZD', name: 'Belize Dollar', symbol: 'BZ$', category: 'FIAT_GLOBAL', regionOrUnit: 'Belize', decimals: 2 },
  { code: 'XCD', name: 'East Caribbean Dollar', symbol: 'EC$', category: 'FIAT_GLOBAL', regionOrUnit: 'OECS', decimals: 2 },
  { code: 'AWG', name: 'Aruban Florin', symbol: 'ƒ', category: 'FIAT_GLOBAL', regionOrUnit: 'Aruba', decimals: 2 },
  { code: 'ANG', name: 'Netherlands Antillean Guilder', symbol: 'NAƒ', category: 'FIAT_GLOBAL', regionOrUnit: 'Curacao', decimals: 2 },
  { code: 'SRD', name: 'Surinamese Dollar', symbol: '$', category: 'FIAT_GLOBAL', regionOrUnit: 'Suriname', decimals: 2 },
  { code: 'GYD', name: 'Guyanese Dollar', symbol: 'G$', category: 'FIAT_GLOBAL', regionOrUnit: 'Guyana', decimals: 0 },
  { code: 'HTG', name: 'Haitian Gourde', symbol: 'G', category: 'FIAT_GLOBAL', regionOrUnit: 'Haiti', decimals: 2 },
  { code: 'NIO', name: 'Nicaraguan Cordoba', symbol: 'C$', category: 'FIAT_GLOBAL', regionOrUnit: 'Nicaragua', decimals: 2 },
];

const METALS: Instrument[] = [
  { code: 'XAU', name: 'Gold Spot', symbol: 'Au', category: 'METAL', regionOrUnit: 'Troy Ounce (oz t)', decimals: 2, coingeckoId: 'pax-gold' },
  { code: 'XAG', name: 'Silver Spot', symbol: 'Ag', category: 'METAL', regionOrUnit: 'Troy Ounce (oz t)', decimals: 2 },
  { code: 'XPT', name: 'Platinum Spot', symbol: 'Pt', category: 'METAL', regionOrUnit: 'Troy Ounce (oz t)', decimals: 2 },
  { code: 'XPD', name: 'Palladium Spot', symbol: 'Pd', category: 'METAL', regionOrUnit: 'Troy Ounce (oz t)', decimals: 2 },
];

const CRYPTO: Instrument[] = [
  { code: 'BTC', name: 'Bitcoin', symbol: '₿', category: 'CRYPTO', regionOrUnit: 'Digital Asset', decimals: 2, coingeckoId: 'bitcoin' },
  { code: 'ETH', name: 'Ethereum', symbol: 'Ξ', category: 'CRYPTO', regionOrUnit: 'Digital Asset', decimals: 2, coingeckoId: 'ethereum' },
  { code: 'SOL', name: 'Solana', symbol: 'SOL', category: 'CRYPTO', regionOrUnit: 'Digital Asset', decimals: 2, coingeckoId: 'solana' },
  { code: 'BNB', name: 'BNB', symbol: 'BNB', category: 'CRYPTO', regionOrUnit: 'Digital Asset', decimals: 2, coingeckoId: 'binancecoin' },
  { code: 'XRP', name: 'XRP', symbol: 'XRP', category: 'CRYPTO', regionOrUnit: 'Digital Asset', decimals: 4, coingeckoId: 'ripple' },
  { code: 'ADA', name: 'Cardano', symbol: 'ADA', category: 'CRYPTO', regionOrUnit: 'Digital Asset', decimals: 4, coingeckoId: 'cardano' },
  { code: 'DOGE', name: 'Dogecoin', symbol: 'Ð', category: 'CRYPTO', regionOrUnit: 'Digital Asset', decimals: 4, coingeckoId: 'dogecoin' },
  { code: 'LTC', name: 'Litecoin', symbol: 'Ł', category: 'CRYPTO', regionOrUnit: 'Digital Asset', decimals: 2, coingeckoId: 'litecoin' },
  { code: 'AVAX', name: 'Avalanche', symbol: 'AVAX', category: 'CRYPTO', regionOrUnit: 'Digital Asset', decimals: 2, coingeckoId: 'avalanche-2' },
  { code: 'LINK', name: 'Chainlink', symbol: 'LINK', category: 'CRYPTO', regionOrUnit: 'Digital Asset', decimals: 2, coingeckoId: 'chainlink' },
  { code: 'DOT', name: 'Polkadot', symbol: 'DOT', category: 'CRYPTO', regionOrUnit: 'Digital Asset', decimals: 2, coingeckoId: 'polkadot' },
  { code: 'TRX', name: 'TRON', symbol: 'TRX', category: 'CRYPTO', regionOrUnit: 'Digital Asset', decimals: 4, coingeckoId: 'tron' },
];

export const INSTRUMENT_CATALOG: Instrument[] = [
  ...FIAT_MAJOR,
  ...FIAT_GLOBAL,
  ...METALS,
  ...CRYPTO,
];

export const ALL_FIAT_INSTRUMENTS: Instrument[] = [...FIAT_MAJOR, ...FIAT_GLOBAL];

export const INSTRUMENT_MAP: Record<string, Instrument> = Object.fromEntries(
  INSTRUMENT_CATALOG.map((item) => [item.code, item])
);

export function getInstrument(code: string): Instrument {
  return (
    INSTRUMENT_MAP[code] || {
      code,
      name: code,
      symbol: code,
      category: 'FIAT_GLOBAL',
      regionOrUnit: 'Global',
      decimals: 2,
    }
  );
}
