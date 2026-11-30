import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/api-error-message';
import { AuthStore } from '../../core/services/auth-store';
import { UsersApi } from '../../core/services/users-api';

@Component({
  selector: 'app-profile',
  imports: [ReactiveFormsModule, DatePipe],
  templateUrl: './profile.html',
  styleUrl: './profile.scss',
})
export class Profile {
  private readonly usersApi = inject(UsersApi);
  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly auth = inject(AuthStore);

  protected readonly form = this.fb.group({
    firstName: ['', Validators.required],
    lastName: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
  });
  protected readonly busy = signal(false);
  protected readonly saveMessage = signal<string | null>(null);
  protected readonly saveError = signal<string | null>(null);
  protected readonly confirmingDelete = signal(false);
  protected readonly deleteError = signal<string | null>(null);

  constructor() {
    // The user is already loaded: provideAppInitializer runs before any page
    const user = this.auth.currentUser();
    if (user) {
      this.form.setValue({ firstName: user.firstName, lastName: user.lastName, email: user.email });
    }
  }

  protected showError(name: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[name];
    return control.invalid && control.touched;
  }

  protected save(): void {
    const user = this.auth.currentUser();
    if (this.form.invalid || !user) {
      this.form.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    this.saveMessage.set(null);
    this.saveError.set(null);

    this.usersApi.update(user._id, this.form.getRawValue()).subscribe({
      next: (updated) => {
        // The header shows the new first name right away
        this.auth.setCurrentUser(updated);
        this.saveMessage.set('Your profile has been updated.');
        this.busy.set(false);
      },
      error: (err: unknown) => {
        this.saveError.set(apiErrorMessage(err));
        this.busy.set(false);
      },
    });
  }

  protected deleteProfile(): void {
    const user = this.auth.currentUser();
    if (!user) {
      return;
    }
    this.busy.set(true);
    this.usersApi.remove(user._id).subscribe({
      next: () => this.auth.logout(),
      error: (err: unknown) => {
        // 409 from the API: every account must be closed first
        this.deleteError.set(apiErrorMessage(err));
        this.confirmingDelete.set(false);
        this.busy.set(false);
      },
    });
  }
}