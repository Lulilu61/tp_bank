import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { type Observable, map, switchMap, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { LoginBody, RegisterBody, TokenResponse } from '../models/auth';
import type { User } from '../models/user';

const TOKEN_KEY = 'owl-bank-token';

@Injectable({ providedIn: 'root' })
export class AuthStore {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly apiUrl = environment.apiUrl;

  // State: private and writable inside the store, read-only outside
  private readonly tokenState = signal<string | null>(sessionStorage.getItem(TOKEN_KEY));
  private readonly userState = signal<User | null>(null);

  readonly token = this.tokenState.asReadonly();
  readonly currentUser = this.userState.asReadonly();
  readonly isLoggedIn = computed(() => this.tokenState() !== null);

  login(body: LoginBody): Observable<User> {
    return this.http.post<TokenResponse>(`${this.apiUrl}/auth/login`, body).pipe(
      tap((response) => this.saveToken(response.token)),
      switchMap(() => this.loadCurrentUser()),
    );
  }

  // The API does not return a token on register, so we log in right after
  register(body: RegisterBody): Observable<User> {
    return this.http
      .post<User>(`${this.apiUrl}/auth/register`, body)
      .pipe(switchMap(() => this.login({ email: body.email, password: body.password })));
  }

  // GET /api/users only returns the logged-in user (ownership rule)
  loadCurrentUser(): Observable<User> {
    return this.http.get<User[]>(`${this.apiUrl}/users`).pipe(
      map((users) => {
        const me = users[0];
        if (!me) {
          throw new Error('No logged-in user');
        }
        return me;
      }),
      tap((user) => this.userState.set(user)),
    );
  }

  // Used after a profile update
  setCurrentUser(user: User): void {
    this.userState.set(user);
  }

  logout(): void {
    sessionStorage.removeItem(TOKEN_KEY);
    this.tokenState.set(null);
    this.userState.set(null);
    void this.router.navigate(['/login']);
  }

  private saveToken(token: string): void {
    sessionStorage.setItem(TOKEN_KEY, token);
    this.tokenState.set(token);
  }
}