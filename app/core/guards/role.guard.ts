import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const roleGuard: CanActivateFn = (route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  const currentUser = authService.currentUserValue;
  const expectedRole = route.data['role'];

  if (currentUser !== null && currentUser.role === expectedRole) {
    return true; 
  }

  router.navigate(['/unauthorized']);
  return false;
};