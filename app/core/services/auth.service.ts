import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { User } from '../models';
import { ROOMS_CACHE_KEY } from './room.service';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  public currentUser$ = new BehaviorSubject<User | null>(null);

  constructor(private http: HttpClient) {
    this.loadUserFromStorage();
  }

  private loadUserFromStorage(): void {
    if (typeof window !== 'undefined' && localStorage) {
      const savedUser = localStorage.getItem('currentUser');
      if (savedUser) {
        this.currentUser$.next(JSON.parse(savedUser));
      }
    }
  }

  register(email: string, password: string, fullName: string) {
    const body = {
      email: email,
      password: password,
      data: { fullName: fullName }
    };
    return this.http.post(environment.authUrl + '/signup', body);
  }

  async login(email: string, password: string): Promise<User> {
    const body = { email: email, password: password };
    const loginUrl = environment.authUrl + '/token?grant_type=password';

    try {
      const authRes: any = await firstValueFrom(this.http.post(loginUrl, body));

      if (typeof window !== 'undefined') {
        localStorage.setItem('accessToken', authRes.access_token);
      }

      const profileUrl = environment.restUrl + '/profiles?id=eq.' + authRes.user.id;
      const profiles: any = await firstValueFrom(this.http.get<User[]>(profileUrl));
      const user = profiles[0];

      if (!user) {
        throw new Error('Tài khoản chưa được tạo hồ sơ người dùng trong hệ thống!');
      }
      if (user.isLocked === true) {
        throw new Error('Tài khoản của bạn đã bị khóa bởi Quản trị viên!');
      }

      if (typeof window !== 'undefined') {
        localStorage.setItem('currentUser', JSON.stringify(user));
      }
      this.currentUser$.next(user);

      return user;
    } catch (error: any) {

      let msg = 'Đăng nhập thất bại!';

      if (error?.error) {
        msg = error.error.error_description || error.error.msg || error.error.message || msg;
      } else if (error?.message) {
        msg = error.message;
      }

      if (msg.includes('Invalid login credentials')) {
        msg = 'Email hoặc mật khẩu không chính xác (hoặc tài khoản chưa đăng ký)!';
      }

      throw new Error(msg);
    }
  }

  logout(): void {
    localStorage.removeItem(ROOMS_CACHE_KEY);
    if (typeof window !== 'undefined') {
      localStorage.removeItem('accessToken');
      localStorage.removeItem('currentUser');
    }
    this.currentUser$.next(null);
  }

  get currentUserValue(): User | null {
    return this.currentUser$.value;
  }
}