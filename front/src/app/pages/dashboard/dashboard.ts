import { Component, computed, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { apiErrorMessage } from '../../core/api-error-message';
import { generateIban } from '../../core/iban';
import type { AccountType, BankAccount } from '../../core/models/bank-account';
import { AccountsApi } from '../../core/services/accounts-api';
import { AuthStore } from '../../core/services/auth-store';
import { ACCOUNT_TYPE_LABELS } from '../../shared/account-labels';
import { IbanPipe } from '../../shared/iban-pipe';
import { SnailsPipe } from '../../shared/snails-pipe';

// Bank rule enforced by the front: an account is opened with at least 50 Snails
const MIN_OPENING_SNAILS = 50;
const MAX_OPENING_SNAILS = 10000;

@Component({
  selector: 'app-dashboard',
  imports: [ReactiveFormsModule, RouterLink, SnailsPipe, IbanPipe],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class Dashboard {
  private readonly accountsApi = inject(AccountsApi);
  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly auth = inject(AuthStore);

  protected readonly typeLabels = ACCOUNT_TYPE_LABELS;
  protected readonly minOpening = MIN_OPENING_SNAILS;
  protected readonly maxOpening = MAX_OPENING_SNAILS;

  // Page state
  protected readonly accounts = signal<BankAccount[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly totalCents = computed(() =>
    this.accounts().reduce((sum, account) => sum + account.balanceCents, 0),
  );

  // "Open an account" form
  protected readonly showForm = signal(false);
  protected readonly submitting = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly form = this.fb.group({
    type: this.fb.control<AccountType>('checking'),
    label: [''],
    openingSnails: [
      MIN_OPENING_SNAILS,
      [Validators.required, Validators.min(MIN_OPENING_SNAILS), Validators.max(MAX_OPENING_SNAILS)],
    ],
  });

  constructor() {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.accountsApi.list().subscribe({
      next: (accounts) => {
        this.accounts.set(accounts);
        this.loadError.set(null);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loadError.set(apiErrorMessage(err));
        this.loading.set(false);
      },
    });
  }

  protected toggleForm(): void {
    this.showForm.update((visible) => !visible);
    this.formError.set(null);
  }

  protected openAccount(): void {
    const user = this.auth.currentUser();
    if (this.form.invalid || !user) {
      this.form.markAllAsTouched();
      return;
    }
    this.submitting.set(true);
    this.formError.set(null);

    const { type, label, openingSnails } = this.form.getRawValue();
    this.accountsApi
      .create({
        userId: user._id,
        iban: generateIban(),
        type,
        ...(label.trim() ? { label: label.trim() } : {}),
        balanceCents: Math.round(openingSnails * 100),
      })
      .subscribe({
        next: (account) => {
          this.accounts.update((list) => [...list, account]);
          this.form.reset();
          this.showForm.set(false);
          this.submitting.set(false);
        },
        error: (err: unknown) => {
          this.formError.set(apiErrorMessage(err));
          this.submitting.set(false);
        },
      });
  }
}