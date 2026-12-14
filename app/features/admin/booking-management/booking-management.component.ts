import { Component, OnInit, AfterViewInit, inject, ChangeDetectorRef, DestroyRef, NgZone } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, finalize, forkJoin, map, of, switchMap, timeout } from 'rxjs';
import { BookingService } from '../../../core/services/booking.service';
import { Booking, BookingStatus } from '../../../core/models/booking.model';

import { Table, TableLazyLoadEvent, TableModule } from 'primeng/table';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { ToastModule } from 'primeng/toast';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { TagModule } from 'primeng/tag';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { MessageService, ConfirmationService } from 'primeng/api';

@Component({
  selector: 'app-booking-management',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TableModule,
    ButtonModule,
    DialogModule,
    InputTextModule,
    SelectModule,
    TextareaModule,
    ToastModule,
    ConfirmDialogModule,
    TagModule,
    IconFieldModule,
    InputIconModule
  ],
  providers: [MessageService, ConfirmationService],
  templateUrl: './booking-management.component.html'
})
export class BookingManagementComponent implements OnInit, AfterViewInit {
  private bookingService = inject(BookingService);
  private messageService = inject(MessageService);
  private confirmationService = inject(ConfirmationService);
  private cdr = inject(ChangeDetectorRef);
  private destroyRef = inject(DestroyRef);
  private ngZone = inject(NgZone);

  bookings: Booking[] = [];
  totalRecords = 0;
  lastEvent: TableLazyLoadEvent = { first: 0, rows: 10 };

  private loadTrigger$ = new Subject<TableLazyLoadEvent>();
  private hasAutoReset = false;

  private pageCache = new Map<string, Booking[]>();
  private cachedTotal: number | null = null;
  private lastFilterQuery = '';

  isLoading = false;
  isSaving = false;
  detailDialog = false;
  searchValue = '';

  selectedBooking: Booking | null = null;

  statusOptions: { label: string; value: BookingStatus }[] = [
    { label: 'Chờ duyệt', value: 'pending' },
    { label: 'Đã xác nhận', value: 'confirmed' },
    { label: 'Hoàn thành', value: 'completed' },
    { label: 'Đã hủy', value: 'cancelled' }
  ];

  ngOnInit(): void {
    this.setupLoadQueue();
  }

  ngAfterViewInit(): void {
    this.ngZone.run(() => {
      setTimeout(() => {
        this.triggerLoad(this.lastEvent);

        setTimeout(() => {
          if (this.isLoading && !this.hasAutoReset) {
            this.hasAutoReset = true;
            this.triggerLoad({ ...this.lastEvent });
          }
        }, 1200);
      }, 100);
    });
  }

  triggerLoad(event: TableLazyLoadEvent): void {
    this.ngZone.run(() => {
      this.loadTrigger$.next(event);
    });
  }

  private setupLoadQueue(): void {
    this.loadTrigger$.pipe(
      switchMap((event) => {
        this.lastEvent = event;

        const offset = event.first ?? 0;
        const limit = event.rows ?? 10;
        const order = event.sortField ? `${event.sortField}.${event.sortOrder === 1 ? 'asc' : 'desc'}` : 'id.desc';
        const filterQuery = this.buildFilterQuery(event);

        if (filterQuery !== this.lastFilterQuery) {
          this.cachedTotal = null;
          this.lastFilterQuery = filterQuery;
        }

        const cacheKey = `${offset}_${limit}_${order}_${filterQuery}`;

        if (this.pageCache.has(cacheKey) && this.cachedTotal !== null) {
          this.isLoading = false;
          return of({
            bookings: this.pageCache.get(cacheKey)!,
            total: this.cachedTotal,
            cacheKey,
            fromCache: true
          });
        }

        this.isLoading = true;
        this.cdr.detectChanges();

        const count$ = this.cachedTotal !== null
          ? of(this.cachedTotal)
          : this.bookingService.countBookings(filterQuery);

        return forkJoin({
          bookings: this.bookingService.getBookings(offset, limit, filterQuery, order),
          total: count$
        }).pipe(
          timeout(5000),
          map(({ bookings, total }) => ({ bookings, total, cacheKey, fromCache: false })),
          catchError((err) => {
            this.messageService.add({
              severity: 'error',
              summary: 'Lỗi',
              detail: err.message || 'Không thể tải danh sách đặt phòng!'
            });
            return of(null);
          }),
          finalize(() => {
            this.isLoading = false;
            this.cdr.detectChanges();
          })
        );
      }),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe((result) => {
      if (!result) return;

      this.bookings = result.bookings;
      this.totalRecords = result.total;

      if (!result.fromCache) {
        this.pageCache.set(result.cacheKey, result.bookings);
        this.cachedTotal = result.total;
      }

      this.cdr.detectChanges();
    });
  }

  private resetCache(): void {
    this.pageCache.clear();
    this.cachedTotal = null;
  }

  private buildFilterQuery(event: TableLazyLoadEvent): string {
    let query = '';

    if (event.globalFilter && typeof event.globalFilter === 'string' && event.globalFilter.trim()) {
      const term = event.globalFilter.trim();
      if (!isNaN(Number(term))) {
        query += `&id=eq.${Number(term)}`;
      } else {
        query += `&profiles.fullName=ilike.*${term}*`;
      }
    }

    const operators: Record<string, string> = {
      equals: 'eq', notEquals: 'neq', lt: 'lt', lte: 'lte', gt: 'gt', gte: 'gte'
    };

    if (event.filters) {
      for (const [field, filter] of Object.entries(event.filters)) {
        const meta = Array.isArray(filter) ? filter[0] : filter;
        if (field === 'global' || meta?.value === null || meta?.value === undefined || meta?.value === '') continue;

        if (meta.matchMode === 'contains') {
          query += `&${field}=ilike.*${meta.value}*`;
        } else if (meta.matchMode && operators[meta.matchMode]) {
          query += `&${field}=${operators[meta.matchMode]}.${meta.value}`;
        }
      }
    }

    return query;
  }

  clearFilters(table: Table): void {
    this.searchValue = '';
    table.clear();
  }

  openDetail(booking: Booking): void {
    this.selectedBooking = { ...booking };
    this.detailDialog = true;
  }

  quickChangeStatus(booking: Booking, status: BookingStatus): void {
    if (!booking.id) return;

    const actionText = status === 'confirmed' ? 'xác nhận' : 'hủy';
    this.confirmationService.confirm({
      message: `Bạn muốn ${actionText} đơn đặt phòng #${booking.id} của khách "${booking.customerName}"?`,
      header: 'Xác nhận thao tác',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Đồng ý',
      rejectLabel: 'Đóng',
      acceptButtonStyleClass: status === 'cancelled' ? 'p-button-danger' : undefined,
      accept: () => {
        const payload: { status: BookingStatus; cancelledAt?: string } = { status };
        if (status === 'cancelled') {
          payload.cancelledAt = new Date().toISOString();
        }

        this.bookingService.updateBooking(booking.id!, payload).subscribe({
          next: () => {
            this.messageService.add({ severity: 'success', summary: 'Thành công', detail: 'Đã cập nhật trạng thái đơn!' });
            this.resetCache();
            this.triggerLoad(this.lastEvent);
          },
          error: (err: any) => {
            this.messageService.add({ severity: 'error', summary: 'Lỗi', detail: err.message });
          }
        });
      }
    });
  }

  saveBookingDetail(): void {
    if (!this.selectedBooking?.id) return;

    this.isSaving = true;
    const isCancelled = this.selectedBooking.status === 'cancelled';

    this.bookingService.updateBooking(this.selectedBooking.id, {
      status: this.selectedBooking.status,
      cancellationReason: isCancelled ? (this.selectedBooking.cancellationReason || null) : null,
      cancelledAt: isCancelled ? (this.selectedBooking.cancelledAt || new Date().toISOString()) : null
    }).pipe(
      finalize(() => {
        this.isSaving = false;
        this.cdr.detectChanges();
      })
    ).subscribe({
      next: () => {
        this.messageService.add({ severity: 'success', summary: 'Thành công', detail: 'Đã lưu thông tin đơn!' });
        this.resetCache();
        this.triggerLoad(this.lastEvent);
        this.detailDialog = false;
      },
      error: (err: any) => {
        this.messageService.add({ severity: 'error', summary: 'Lỗi', detail: err.message });
      }
    });
  }

  deleteBooking(booking: Booking): void {
    this.confirmationService.confirm({
      message: `Xóa vĩnh viễn đơn đặt phòng #${booking.id}?`,
      header: 'Xác nhận xóa',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Xóa',
      rejectLabel: 'Hủy',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => {
        if (booking.id !== undefined) {
          this.bookingService.deleteBooking(booking.id).subscribe({
            next: () => {
              this.messageService.add({ severity: 'success', summary: 'Thành công', detail: 'Đã xóa đơn!' });
              this.resetCache();
              this.triggerLoad(this.lastEvent);
            },
            error: (err: any) => {
              this.messageService.add({ severity: 'error', summary: 'Lỗi', detail: err.message });
            }
          });
        }
      }
    });
  }

  getStatusLabel(status: string): string {
    const map: Record<string, string> = {
      pending: 'Chờ duyệt',
      confirmed: 'Đã xác nhận',
      completed: 'Hoàn thành',
      cancelled: 'Đã hủy'
    };
    return map[status] || status;
  }

  getStatusSeverity(status: string): 'warn' | 'info' | 'success' | 'danger' {
    const map: Record<string, 'warn' | 'info' | 'success' | 'danger'> = {
      pending: 'warn',
      confirmed: 'info',
      completed: 'success',
      cancelled: 'danger'
    };
    return map[status] || 'info';
  }
}