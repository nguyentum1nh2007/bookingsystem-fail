import { Component, inject, ChangeDetectorRef } from '@angular/core'; 
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';

import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { PasswordModule } from 'primeng/password';

@Component({
  selector: 'app-auth',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,       
    ButtonModule,       
    InputTextModule,    
    PasswordModule      
  ],
  templateUrl: './auth.component.html',
  styleUrl: './auth.component.css'
})
export class AuthComponent {
  isLoginMode = true;

  email = '';
  password = '';
  fullName = '';

  errorMessage = '';
  successMessage = '';
  isLoading = false;

  private authService = inject(AuthService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef); 

  toggleMode(): void {
    this.isLoginMode = !this.isLoginMode;
    this.errorMessage = '';
    this.successMessage = '';
  }

  async onSubmit(): Promise<void> {
    this.errorMessage = '';
    this.successMessage = '';

    if (!this.email || !this.email.trim()) {
      this.errorMessage = 'Vui lòng nhập Email!';
      return;
    }

    if (!this.password || !this.password.trim()) {
      this.errorMessage = 'Vui lòng nhập Mật khẩu!';
      return;
    }

    if (!this.isLoginMode && (!this.fullName || !this.fullName.trim())) {
      this.errorMessage = 'Vui lòng nhập Họ và tên khi đăng ký!';
      return;
    }

    this.isLoading = true;

    try {
      if (this.isLoginMode) {
        const user = await this.authService.login(this.email, this.password);
      
        if (user) {
          if (user.role === 'admin') {
            this.router.navigate(['/admin/rooms']);
          } else {
            this.router.navigate(['/rooms']);
          }
        }
      } else {
        await firstValueFrom(this.authService.register(this.email, this.password, this.fullName));
        this.successMessage = 'Đăng ký tài khoản thành công! Bạn có thể đăng nhập ngay.';
        this.isLoginMode = true;
        this.password = '';
      }
      } catch (error: any) {
        this.errorMessage = error.message || 'Thao tác thất bại, vui lòng thử lại!';
      } finally {
        this.isLoading = false;
        this.cdr.detectChanges();
      }
  }
}