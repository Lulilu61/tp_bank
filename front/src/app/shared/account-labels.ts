import type { AccountType } from '../core/models/bank-account';

// Record<AccountType, string>: TypeScript requires a label for every account type
export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  checking: 'Checking account',
  savings: 'Savings account',
};