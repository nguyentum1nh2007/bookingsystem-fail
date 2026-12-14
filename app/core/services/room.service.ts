import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, of, tap } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { Room } from '../models/room.model';

export const ROOMS_CACHE_KEY = 'hotel_rooms_cache';

@Injectable({
  providedIn: 'root'
})
export class RoomService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.supabaseUrl}/rest/v1/rooms`;

  private headers = new HttpHeaders({
    apikey: environment.supabaseKey,
    Authorization: `Bearer ${environment.supabaseKey}`
  });

  constructor() {
    this.clearCache();
    window.addEventListener('beforeunload', () => this.clearCache());
  }

  private getAuthHeaders(): HttpHeaders {
    const token = localStorage.getItem('access_token') || environment.supabaseKey;
    return new HttpHeaders({
      apikey: environment.supabaseKey,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    });
  }

  getRooms(offset = 0, limit = 9, filterQuery = '', sort = 'id.desc'): Observable<Room[]> {
    const cacheField = `rooms_${offset}_${limit}_${filterQuery}_${sort}`;
    const cached = this.getFromCache<Room[]>(cacheField);

    if (cached !== null) {
      return of(cached);
    }

    const url = `${this.apiUrl}?select=*${filterQuery}&order=${sort}&offset=${offset}&limit=${limit}`;
    return this.http.get<Room[]>(url, { headers: this.headers }).pipe(
      tap((rooms) => this.saveToCache(cacheField, rooms))
    );
  }

  countRooms(filterQuery = ''): Observable<number> {
    const cacheField = `count_${filterQuery}`;
    const cached = this.getFromCache<number>(cacheField);

    if (cached !== null) {
      return of(cached);
    }

    const url = `${this.apiUrl}?select=id${filterQuery}`;
    const countHeaders = this.headers.set('Prefer', 'count=exact');

    return this.http.get<Room[]>(url, { headers: countHeaders, observe: 'response' }).pipe(
      map((res) => {
        const contentRange = res.headers.get('content-range');
        if (contentRange) {
          const total = contentRange.split('/')[1];
          return total ? Number(total) : 0;
        }
        return res.body?.length ?? 0;
      }),
      tap((total) => this.saveToCache(cacheField, total))
    );
  }

  createRoom(room: Partial<Room>): Observable<Room[]> {
    const createHeaders = this.getAuthHeaders().set('Prefer', 'return=representation');
    return this.http.post<Room[]>(this.apiUrl, room, { headers: createHeaders }).pipe(
      tap(() => this.clearCache())
    );
  }

  updateRoom(id: number, room: Partial<Room>): Observable<Room[]> {
    const updateHeaders = this.getAuthHeaders().set('Prefer', 'return=representation');
    return this.http.patch<Room[]>(`${this.apiUrl}?id=eq.${id}`, room, { headers: updateHeaders }).pipe(
      tap(() => this.clearCache())
    );
  }

  deleteRoom(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}?id=eq.${id}`, { headers: this.getAuthHeaders() }).pipe(
      tap(() => this.clearCache())
    );
  }

  clearCache(): void {
    localStorage.removeItem(ROOMS_CACHE_KEY);
  }

  private getFromCache<T>(field: string): T | null {
    try {
      const raw = localStorage.getItem(ROOMS_CACHE_KEY);
      if (!raw) return null;
      const cache = JSON.parse(raw);
      return cache[field] !== undefined ? (cache[field] as T) : null;
    } catch {
      return null;
    }
  }

  private saveToCache(field: string, value: unknown): void {
    try {
      const raw = localStorage.getItem(ROOMS_CACHE_KEY);
      const cache = raw ? JSON.parse(raw) : {};
      cache[field] = value;
      localStorage.setItem(ROOMS_CACHE_KEY, JSON.stringify(cache));
    } catch {
    }
  }
}