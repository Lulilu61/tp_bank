import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import type {
  BankAccount,
  CreateAccountBody,
  DepositBody,
  HolderName,
  TransferBody,
  UpdateAccountBody,
  WithdrawalBody,
} from '../models/bank-account';

@Injectable({ providedIn: 'root' })
export class AccountsApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/accounts`;

  // GET /api/accounts: the logged-in user's accounts only
  list(): Observable<BankAccount[]> {
    return this.http.get<BankAccount[]>(this.url);
  }

  getById(id: string): Observable<BankAccount> {
    return this.http.get<BankAccount>(`${this.url}/${id}`);
  }

  create(body: CreateAccountBody): Observable<BankAccount> {
    return this.http.post<BankAccount>(this.url, body);
  }

  update(id: string, body: UpdateAccountBody): Observable<BankAccount> {
    return this.http.patch<BankAccount>(`${this.url}/${id}`, body);
  }

  remove(id: string): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}`);
  }

  deposit(id: string, body: DepositBody): Observable<BankAccount> {
    return this.http.post<BankAccount>(`${this.url}/${id}/deposits`, body);
  }

  withdraw(id: string, body: WithdrawalBody): Observable<BankAccount> {
    return this.http.post<BankAccount>(`${this.url}/${id}/withdrawals`, body);
  }

  transfer(id: string, body: TransferBody): Observable<BankAccount> {
    return this.http.post<BankAccount>(`${this.url}/${id}/transfers`, body);
  }

  lookup(iban: string): Observable<HolderName> {
    const params = new HttpParams().set('iban', iban);
    return this.http.get<HolderName>(`${this.url}/lookup`, { params });
  }
}