import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_URL } from './api-url';

export interface User {
  id: string;
  name: string;
  email: string;
}

@Injectable({ providedIn: 'root' })
export class Auth {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);

  // ログイン中のユーザー。null ならログインしていない
  readonly user = signal<User | null>(null);

  async loadUser(): Promise<User | null> {
    const body = await firstValueFrom(
      this.http.get<{ user: User } | null>(`${this.apiUrl}/api/auth/get-session`),
    );
    const user = body ? { id: body.user.id, name: body.user.name, email: body.user.email } : null;
    this.user.set(user);
    return user;
  }

  // ブラウザから API を直接呼ぶ。Set-Cookie はブラウザが覚える
  async login(email: string, password: string): Promise<void> {
    await firstValueFrom(
      this.http.post(`${this.apiUrl}/api/auth/sign-in/email`, { email, password }),
    );
  }

  async logout(): Promise<void> {
    await firstValueFrom(this.http.post(`${this.apiUrl}/api/auth/sign-out`, {}));
    this.user.set(null);
  }
}
