import { Routes } from '@angular/router';
import { adminGuard } from './core/guards/admin.guard';

export const routes: Routes = [
  { path: '', redirectTo: 'auth', pathMatch: 'full' },
  { 
    path: 'auth', 
    loadComponent: () => import('./features/auth/auth.component').then(m => m.AuthComponent) 
  },
    {path: 'rooms', 
    loadComponent: () => import('./features/user/user-rooms/user-rooms.component').then(m => m.UserRoomsComponent) },
    // { path: 'rooms', redirectTo: 'auth' },
  
  {
    path: 'admin',
    canActivate: [adminGuard],
    loadComponent: () => import('./features/admin/admin-layout.component').then(m => m.AdminLayoutComponent),
    children: [
      { path: '', redirectTo: 'rooms', pathMatch: 'full' },
      {
        path: 'rooms',
        loadComponent: () => import('./features/admin/room-management/room-management.component').then(m => m.RoomManagementComponent)
      },
      {
        path: 'bookings', //  'booking-management' 
        loadComponent: () =>
          import('./features/admin/booking-management/booking-management.component')
            .then(m => m.BookingManagementComponent)
      }
    ]
  },

  { path: '**', redirectTo: 'auth' }
];