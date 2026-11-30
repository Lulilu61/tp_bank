import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import type { Observable } from 'rxjs';
import { apiErrorMessage } from '../../core/api-error-message';
import type { AccountType, BankAccount, DepositSource } from '../../core/models/bank-account';
import { AccountsApi } from '../../core/services/accounts-api';
import { ACCOUNT_TYPE_LABELS } from '../../shared/account-labels';
import { IbanPipe } from '../../shared/iban-pipe';
import { SnailsPipe } from '../../shared/snails-pipe';

type Operation = 'deposit' | 'withdraw' | 'transfer';

// Same limit as the API: 10 000 Snails per operation
const MAX_OPERATION_SNAILS = 10000;
const amountValidators = [Validators.required, Validators.min(0.01), Validators.max(MAX_OPERATION_SNAILS)];

// Snails typed by the user -> integer cents for the API
function toCents(snails: number): number {
  return Math.round(snails * 100);
}

@Component({
  selector: 'app-account-detail',
  imports: [ReactiveFormsModule, RouterLink, SnailsPipe, IbanPipe],
  templateUrl: './account-detail.html',
  styleUrl: './account-detail.scss',
})
export class AccountDetail {
  private readonly accountsApi = inject(AccountsApi);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly snails = new SnailsPipe();
  private readonly accountId = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';

  protected readonly typeLabels = ACCOUNT_TYPE_LABELS;
  protected readonly maxOperation = MAX_OPERATION_SNAILS;

  // Page state
  protected readonly account = signal<BankAccount | null>(null);
  protected readonly loadError = signal<string | null>(null);

  // Money operations: one panel visible at a time
  protected readonly operation = signal<Operation>('deposit');
  protected readonly busy = signal(false);
  protected readonly operationError = signal<string | null>(null);
  protected readonly operationSuccess = signal<string | null>(null);
  protected readonly recipient = signal<string | null>(null);

  protected readonly depositForm = this.fb.group({
    amount: [0, amountValidators],
    source: this.fb.control<DepositSource>('counter'),
  });
  protected readonly withdrawForm = this.fb.group({
    amount: [0, amountValidators],
  });
  protected readonly transferForm = this.fb.group({
    amount: [0, amountValidators],
    toIban: ['', Validators.required],
  });

  // Edit and close
  protected readonly editForm = this.fb.group({
    label: [''],
    type: this.fb.control<AccountType>('checking'),
  });
  protected readonly editMessage = signal<string | null>(null);
  protected readonly confirmingClose = signal(false);
  protected readonly closeError = signal<string | null>(null);

  constructor() {
    this.accountsApi.getById(this.accountId).subscribe({
      next: (account) => this.setAccount(account),
      error: (err: unknown) => this.loadError.set(apiErrorMessage(err)),
    });
  }

  protected selectOperation(operation: Operation): void {
    this.operation.set(operation);
    this.operationError.set(null);
    this.operationSuccess.set(null);
  }

  protected deposit(): void {
    if (this.depositForm.invalid) {
      this.depositForm.markAllAsTouched();
      return;
    }
    const { amount, source } = this.depositForm.getRawValue();
    this.run(this.accountsApi.deposit(this.accountId, { amountCents: toCents(amount), source }), () => {
      this.depositForm.reset();
      return `Deposit of ${this.snails.transform(toCents(amount))} recorded.`;
    });
  }

  protected withdraw(): void {
    if (this.withdrawForm.invalid) {
      this.withdrawForm.markAllAsTouched();
      return;
    }
    const { amount } = this.withdrawForm.getRawValue();
    this.run(this.accountsApi.withdraw(this.accountId, { amountCents: toCents(amount) }), () => {
      this.withdrawForm.reset();
      return `Withdrawal of ${this.snails.transform(toCents(amount))} recorded.`;
    });
  }

  // Step 1: find who owns the IBAN, so the user can check the name
  protected findRecipient(): void {
    if (this.transferForm.invalid) {
      this.transferForm.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    this.operationError.set(null);
    this.accountsApi.lookup(this.transferForm.getRawValue().toIban).subscribe({
      next: ({ holderName }) => {
        this.recipient.set(holderName);
        this.busy.set(false);
      },
      error: (err: unknown) => {
        this.operationError.set(apiErrorMessage(err));
        this.busy.set(false);
      },
    });
  }

  // Step 2: the user has seen the name and confirms
  protected transfer(): void {
    const holder = this.recipient();
    const { amount, toIban } = this.transferForm.getRawValue();
    this.run(this.accountsApi.transfer(this.accountId, { amountCents: toCents(amount), toIban }), () => {
      this.transferForm.reset();
      this.recipient.set(null);
      return `Transfer of ${this.snails.transform(toCents(amount))} sent to ${holder}.`;
    });
  }

  protected saveDetails(): void {
    const { label, type } = this.editForm.getRawValue();
    this.busy.set(true);
    this.editMessage.set(null);
    this.accountsApi.update(this.accountId, { label: label.trim(), type }).subscribe({
      next: (account) => {
        this.setAccount(account);
        this.editMessage.set('Changes saved.');
        this.busy.set(false);
      },
      error: (err: unknown) => {
        this.editMessage.set(apiErrorMessage(err));
        this.busy.set(false);
      },
    });
  }

  protected closeAccount(): void {
    this.busy.set(true);
    this.accountsApi.remove(this.accountId).subscribe({
      next: () => void this.router.navigate(['/dashboard']),
      error: (err: unknown) => {
        // 409 from the API: the balance must be zero first
        this.closeError.set(apiErrorMessage(err));
        this.confirmingClose.set(false);
        this.busy.set(false);
      },
    });
  }

  // Shared flow of the three money operations
  private run(request: Observable<BankAccount>, onSuccess: () => string): void {
    this.busy.set(true);
    this.operationError.set(null);
    this.operationSuccess.set(null);
    request.subscribe({
      next: (account) => {
        this.account.set(account);
        this.operationSuccess.set(onSuccess());
        this.busy.set(false);
      },
      error: (err: unknown) => {
        this.operationError.set(apiErrorMessage(err));
        this.busy.set(false);
      },
    });
  }

  private setAccount(account: BankAccount): void {
    this.account.set(account);
    this.editForm.setValue({ label: account.label ?? '', type: account.type });
  }
}