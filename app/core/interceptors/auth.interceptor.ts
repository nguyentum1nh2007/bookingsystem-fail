import { HttpInterceptorFn } from '@angular/common/http';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  let headers = req.headers
    .set('apikey', environment.supabaseKey)
    .set('Prefer', 'return=representation');

  const isAuthEndpoint = req.url.includes('/token') || req.url.includes('/signup');
  const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;

  if (token && !isAuthEndpoint) {
    headers = headers.set('Authorization', `Bearer ${token}`);
  }

  const clonedReq = req.clone({ headers });

  return next(clonedReq).pipe(
    catchError((error) => {
      return throwError(() => error);
    })
  );
};