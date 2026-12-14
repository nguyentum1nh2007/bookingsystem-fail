import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, catchError, map, switchMap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface CreateBookingInput {
  roomId: number;
  roomName: string;
  unitPrice: number;
  roomCount: number;
  totalRooms: number;
  startDate: string;
  endDate: string;
  guestCount: number;
  totalPrice: number;
}

@Injectable({
  providedIn: 'root'
})
export class BookingService {
  private http = inject(HttpClient);
  private bookingsUrl = `${environment.supabaseUrl}/rest/v1/bookings`;
  private bookingItemsUrl = `${environment.supabaseUrl}/rest/v1/booking_items`;

  private getHeaders(): HttpHeaders {
    const token = this.getAccessToken();
    return new HttpHeaders({
      apikey: environment.supabaseKey,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    });
  }

  private getAccessToken(): string {
    const directToken =
      localStorage.getItem('access_token') ||
      localStorage.getItem('token') ||
      localStorage.getItem('auth_token');
    if (directToken) return directToken;

    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('sb-') && key.endsWith('-auth-token')) {
        try {
          const parsed = JSON.parse(localStorage.getItem(key) || '{}');
          if (parsed?.access_token) return parsed.access_token;
        } catch {
        }
      }
    }

    return environment.supabaseKey;
  }

  getBookedCountsByDateRange(startDate: string, endDate: string): Observable<Record<number, number>> {
    const query =
      `${this.bookingsUrl}?select=id,status,startDate,endDate,booking_items(*)` +
      `&status=not.in.(cancelled,rejected)` +
      `&startDate=lt.${endDate}` +
      `&endDate=gt.${startDate}`;

    return this.http.get<any[]>(query, { headers: this.getHeaders() }).pipe(
      map((bookings) => {
        const bookedMap: Record<number, number> = {};
        for (const booking of bookings || []) {
          const items = booking.booking_items || [];
          for (const item of items) {
            const rId = Number(item.roomId);
            const qty = Number(item.roomCount ?? item.quantity ?? 1);
            bookedMap[rId] = (bookedMap[rId] || 0) + qty;
          }
        }
        return bookedMap;
      })
    );
  }

  getAvailableRoomsForDateRange(
    roomId: number,
    totalRooms: number,
    startDate: string,
    endDate: string
  ): Observable<number> {
    return this.getBookedCountsByDateRange(startDate, endDate).pipe(
      map((bookedMap) => {
        const booked = bookedMap[roomId] || 0;
        return Math.max(0, totalRooms - booked);
      })
    );
  }

  createBooking(input: CreateBookingInput): Observable<any> {
    const userId = this.getCurrentUserId();
    if (!userId) {
      return throwError(() => new Error('Vui lòng đăng nhập để đặt phòng!'));
    }

    return this.getAvailableRoomsForDateRange(
      input.roomId,
      input.totalRooms,
      input.startDate,
      input.endDate
    ).pipe(
      switchMap((availableInRange) => {
        if (availableInRange < input.roomCount) {
          return throwError(
            () =>
              new Error(
                availableInRange === 0
                  ? 'Hạng phòng này đã hết phòng trong khoảng thời gian bạn chọn!'
                  : `Khoảng thời gian này chỉ còn trống ${availableInRange} phòng!`
              )
          );
        }

        const bookingPayload = {
          userId,
          startDate: input.startDate,
          endDate: input.endDate,
          guestCount: input.guestCount,
          status: 'pending',
          totalPrice: input.totalPrice
        };

        const createHeaders = this.getHeaders().set('Prefer', 'return=representation');

        return this.http.post<any[]>(this.bookingsUrl, bookingPayload, { headers: createHeaders }).pipe(
          switchMap((createdBookings) => {
            const booking = createdBookings?.[0];
            if (!booking?.id) {
              return throwError(() => new Error('Không tạo được đơn đặt phòng!'));
            }

            const itemPayload = {
              bookingId: booking.id,
              roomId: input.roomId,
              roomName: input.roomName,
              roomCount: input.roomCount,
              unitPrice: input.unitPrice
            };

            return this.http.post<any[]>(this.bookingItemsUrl, itemPayload, { headers: createHeaders }).pipe(
              catchError((err: any) => {
                this.deleteBooking(booking.id).subscribe();
                const detail = err?.error?.message || err?.message || 'Lỗi khi lưu chi tiết đặt phòng!';
                return throwError(() => new Error(detail));
              })
            );
          })
        );
      })
    );
  }
  // get my bookings
  getMyBookings(): Observable<any[]> {
    const userId = this.getCurrentUserId();
    if (!userId) {
      return throwError(() => new Error('Vui lòng đăng nhập để xem đặt phòng của bạn!'));
    }
    return this.getUserBookings(String(userId));
  }

  cancelBooking(id: number): Observable<any[]> {
    return this.updateBookingStatus(id, 'cancelled');
  }

  getBookings(offset = 0, limit = 10, filterQuery = '', sort = 'id.desc'): Observable<any[]> {
    const url =
      `${this.bookingsUrl}?select=*,booking_items(*,rooms(*))` +
      `${filterQuery}&order=${sort}&offset=${offset}&limit=${limit}`;
    return this.http.get<any[]>(url, { headers: this.getHeaders() });
  }

  getAllBookings(filterQuery = '', sort = 'id.desc'): Observable<any[]> {
    const url = `${this.bookingsUrl}?select=*,booking_items(*,rooms(*))${filterQuery}&order=${sort}`;
    return this.http.get<any[]>(url, { headers: this.getHeaders() });
  }

  countBookings(filterQuery = ''): Observable<number> {
    const url = `${this.bookingsUrl}?select=id${filterQuery}`;
    const countHeaders = this.getHeaders().set('Prefer', 'count=exact');

    return this.http.get<any[]>(url, { headers: countHeaders, observe: 'response' }).pipe(
      map((res) => {
        const contentRange = res.headers.get('content-range');
        if (contentRange) {
          const total = contentRange.split('/')[1];
          return total ? Number(total) : 0;
        }
        return res.body?.length ?? 0;
      })
    );
  }

  getUserBookings(userId: string): Observable<any[]> {
    const url =
      `${this.bookingsUrl}?select=*,booking_items(*,rooms(*))` +
      `&userId=eq.${userId}&order=id.desc`;
    return this.http.get<any[]>(url, { headers: this.getHeaders() });
  }

  updateBooking(id: number, data: Record<string, any>): Observable<any[]> {
    const updateHeaders = this.getHeaders().set('Prefer', 'return=representation');
    return this.http.patch<any[]>(
      `${this.bookingsUrl}?id=eq.${id}`,
      data,
      { headers: updateHeaders }
    );
  }

  updateBookingStatus(id: number, status: string): Observable<any[]> {
    return this.updateBooking(id, { status });
  }

  deleteBooking(id: number): Observable<void> {
    return this.http.delete<void>(`${this.bookingsUrl}?id=eq.${id}`, {
      headers: this.getHeaders()
    });
  }

  private getCurrentUserId(): string | number | null {
    const candidateKeys = ['user', 'currentUser', 'current_user', 'userInfo', 'auth_user', 'account'];
    for (const key of candidateKeys) {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw);
        const id = parsed?.id ?? parsed?.userId ?? parsed?.user?.id ?? parsed?.data?.id;
        if (id !== undefined && id !== null && id !== '') return id;
      } catch {
      }
    }

    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('sb-') && key.endsWith('-auth-token')) {
        try {
          const parsed = JSON.parse(localStorage.getItem(key) || '{}');
          const id = parsed?.user?.id ?? parsed?.currentSession?.user?.id;
          if (id) return id;
        } catch {
        }
      }
    }

    const token = this.getAccessToken();
    if (token && token !== environment.supabaseKey && token.split('.').length === 3) {
      try {
        const base64Url = token.split('.')[1];
        const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
        const payload = JSON.parse(atob(base64));
        return payload?.sub ?? payload?.id ?? payload?.userId ?? null;
      } catch {
        return null;
      }
    }

    return null;
  }
}