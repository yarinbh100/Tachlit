export type Wallet = 'personal' | 'juicelab' | 'tomer' | 'shopify';
export const wallets: Record<Wallet, { label: string; color: string }> = {
  personal: { label: 'פרטי', color: '#0e7c66' },
  juicelab: { label: 'Juice Lab', color: '#d4a017' },
  tomer: { label: 'תומר לנדאו', color: '#2F6FDB' },
  shopify: { label: 'Shopify', color: '#5b6b7a' },
};

export const categories = [
  'סופר', 'אוכל בחוץ', 'משלוחים', 'דלק', 'רכב', 'תחבורה', 'דיור', 'חשבונות', 'סלולר ואינטרנט', 'מנויים', 'ביטוח',
  'בריאות', 'ביגוד', 'מתנות', 'בילויים', 'לימודים', 'חיסכון והשקעה', 'עסק: חומרי גלם', 'עסק: שירות ותחזוקה', 'עסק: שיווק', 'אחר',
] as const;
export const incomeCategories = ['משכורת', 'הכנסה מלקוח', 'החזר', 'מתנה', 'אחר'] as const;

export type Tx = {
  id: string;
  kind: 'expense' | 'income';
  amount: number;
  category: string;
  wallet: Wallet;
  /** YYYY-MM-DD */
  date: string;
  /** Hour 0-23, feeds the spending heat map. */
  hour: number;
  merchant?: string;
  note?: string;
  /** Juice Lab machine / client this belongs to. */
  machineId?: string;
  /** Number of installments if paid in payments (first one is this tx). */
  installments?: number;
  /** Where it came from: typed by hand (default), a card SMS, or a file. */
  source?: 'manual' | 'sms' | 'file';
  /** Came in automatically with a guessed category: waiting for one tap to confirm. */
  review?: boolean;
  /** Last 4 digits of the card, from the SMS. */
  card?: string;
  createdAt: number;
};

export type Fixed = {
  id: string;
  name: string;
  amount: number;
  /** Day of month it is charged. */
  day: number;
  wallet: Wallet;
  category: string;
  /** Last month it runs, YYYY-MM (commitment end), optional. */
  until?: string;
  /** Previous amount, to flag price changes. */
  prevAmount?: number;
};

export type Holding = { id: string; name: string; value: number; prevValue?: number; startOfYear?: number };

export type GiftEvent = {
  id: string;
  title: string;
  date: string;
  person?: string;
  budget: number;
  given?: number;
  /** What this person gave me in the past (for reciprocity). */
  received?: number;
};

export type Machine = { id: string; name: string; client?: string; cost?: number; installedAt?: string; /** Last service visit (refill / clean). */ lastService?: string; /** Usual days between visits. Default 7. */ everyDays?: number; place?: string };

export type Challenge = { month: string; title: string; category: string; target: number };

export type MoneyState = {
  version: 1;
  txs: Tx[];
  fixed: Fixed[];
  holdings: Holding[];
  gifts: GiftEvent[];
  machines: Machine[];
  challenge?: Challenge;
  /** Credit card billing day: monthly spending lands on this day. */
  billingDay: number;
  /** Current account balance, updated by hand or from the monthly file. */
  balance: number;
  /** Emergency fund amount and target in months. */
  cushion: number;
  cushionMonths: number;
  /** Insight ids the user dismissed. */
  dismissed: string[];
  /** Merchant key → category and wallet, learned from every confirm or fix. */
  learned?: Record<string, { category: string; wallet: Wallet }>;
  /** Monthly salary and the day it lands. Unset = worked out from past income. */
  salary?: { amount: number; day: number };
  /** Weekly spending cap set by hand. Unset = worked out from income minus fixed costs. */
  weekCap?: number;
  /** Amount to put aside every month before the weekly cap is worked out. */
  saveMonthly?: number;
};
