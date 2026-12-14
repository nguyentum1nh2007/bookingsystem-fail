import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const adminGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  const currentUser = authService.currentUserValue;
    // check if logged in user is 'admin'
  if (currentUser && currentUser.role === 'admin') {
    return true;
  }

  router.navigate(['/rooms']);
  return false;
};