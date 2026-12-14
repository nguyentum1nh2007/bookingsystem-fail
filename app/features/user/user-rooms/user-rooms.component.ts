import { Component, OnInit, inject, ChangeDetectorRef, NgZone } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { finalize, forkJoin } from 'rxjs';
import { RoomService } from '../../../core/services/room.service';
import { BookingService } from '../../../core/services/booking.service';
import { Room } from '../../../core/models/room.model';

import { ButtonModule } from 'primeng/button';
import { TagModule } from 'primeng/tag';
import { InputTextModule } from 'primeng/inputtext';
import { InputNumberModule } from 'primeng/inputnumber';
import { SelectModule } from 'primeng/select';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { ToastModule } from 'primeng/toast';
import { PaginatorModule, PaginatorState } from 'primeng/paginator';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { TableModule } from 'primeng/table';
import { MessageService } from 'primeng/api';

@Component({
  selector: 'app-user-rooms',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ButtonModule,
    TagModule,
    InputTextModule,
    InputNumberModule,
    SelectModule,
    DatePickerModule,
    DialogModule,
    ToastModule,
    PaginatorModule,
    IconFieldModule,
    InputIconModule,
    TableModule
  ],
  providers: [MessageService],
  templateUrl: './user-rooms.component.html'
})
export class UserRoomsComponent implements OnInit {
  private roomService = inject(RoomService);
  private bookingService = inject(BookingService);
  private messageService = inject(MessageService);
  private cdr = inject(ChangeDetectorRef);
  private ngZone = inject(NgZone);

  readonly defaultRoomImage =
    'https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=800&q=80';

  rooms: Room[] = [];
  todayAvailableMap: Record<number, number> = {};
  totalRecords = 0;
  first = 0;
  rows = 9;
  isLoading = false;

  searchKeyword = '';
  selectedType: string | null = null;

  bookingDialog = false;
  isSubmitting = false;
  isCheckingAvailability = false;
  selectedRoom: Room | null = null;
  availableRoomsInRange = 0;
  activeImageIndex = 0;

  today = new Date();
  startDate: Date = new Date();
  endDate: Date = this.addDays(new Date(), 1);
  roomCount = 1;
  guestCount = 1;

  myBookingsDialog = false;
  isLoadingMyBookings = false;
  cancellingBookingId: number | null = null;
  myBookings: any[] = [];
  myBookingStatusFilter: string | null = null;

  myBookingStatusOptions = [
    { label: 'Tất cả trạng thái', value: null },
    { label: 'Chờ duyệt', value: 'pending' },
    { label: 'Đã xác nhận', value: 'confirmed' },
    { label: 'Đã hủy / Từ chối', value: 'cancelled_or_rejected' }
  ];

  roomTypes = [
    { label: 'Tất cả loại phòng', value: null },
    { label: 'Standard', value: 'Standard' },
    { label: 'Superior', value: 'Superior' },
    { label: 'Deluxe', value: 'Deluxe' },
    { label: 'Suite VIP', value: 'Suite' },
    { label: 'Family', value: 'Family' },
    { label: 'Dormitory', value: 'Dormitory' }
  ];

  ngOnInit(): void {
    this.ngZone.run(() => {
      setTimeout(() => this.loadRooms(), 50);
    });
  }

  loadRooms(): void {
    this.isLoading = true;
    const filterQuery = this.buildFilterQuery();
    const todayStr = this.formatDateOnly(new Date());
    const tomorrowStr = this.formatDateOnly(this.addDays(new Date(), 1));

    forkJoin({
      rooms: this.roomService.getRooms(this.first, this.rows, filterQuery, 'id.desc'),
      total: this.roomService.countRooms(filterQuery),
      bookedToday: this.bookingService.getBookedCountsByDateRange(todayStr, tomorrowStr)
    }).pipe(
      finalize(() => {
        this.isLoading = false;
        this.cdr.detectChanges();
      })
    ).subscribe({
      next: ({ rooms, total, bookedToday }) => {
        this.rooms = rooms;
        this.totalRecords = total;

        const mapAvailable: Record<number, number> = {};
        for (const room of rooms) {
          if (room.id != null) {
            const booked = bookedToday[room.id] || 0;
            mapAvailable[room.id] = Math.max(0, room.numberOfRoomsAvailable - booked);
          }
        }
        this.todayAvailableMap = mapAvailable;
      },
      error: (err: any) => {
        this.messageService.add({ severity: 'error', summary: 'Lỗi', detail: err.message });
      }
    });
  }

  getTodayAvailable(room: Room): number {
    if (room.id != null && this.todayAvailableMap[room.id] !== undefined) {
      return this.todayAvailableMap[room.id];
    }
    return room.numberOfRoomsAvailable;
  }

  onFilterChange(): void {
    this.first = 0;
    this.loadRooms();
  }

  onPageChange(event: PaginatorState): void {
    this.first = event.first ?? 0;
    this.rows = event.rows ?? 9;
    this.loadRooms();
  }

  openMyBookingsDialog(): void {
    this.myBookingStatusFilter = null;
    this.myBookingsDialog = true;
    this.loadMyBookings();
  }

  loadMyBookings(): void {
    this.isLoadingMyBookings = true;
    this.bookingService.getMyBookings().pipe(
      finalize(() => {
        this.isLoadingMyBookings = false;
        this.cdr.detectChanges();
      })
    ).subscribe({
      next: (bookings: any[]) => {
        this.myBookings = (bookings || []).filter(
          (b: any) => Array.isArray(b.booking_items) && b.booking_items.length > 0
        );
      },
      error: (err: any) => {
        this.messageService.add({ severity: 'error', summary: 'Lỗi', detail: err.message });
      }
    });
  }

  cancelMyBooking(booking: any): void {
    if (!booking?.id || booking.status !== 'pending') return;

    this.cancellingBookingId = booking.id;
    this.bookingService.cancelBooking(booking.id).pipe(
      finalize(() => {
        this.cancellingBookingId = null;
        this.cdr.detectChanges();
      })
    ).subscribe({
      next: () => {
        this.messageService.add({
          severity: 'success',
          summary: 'Đã hủy đơn',
          detail: `Đơn đặt phòng #${booking.id} đã được hủy thành công.`
        });
        this.loadMyBookings();
        this.loadRooms();
      },
      error: (err: any) => {
        this.messageService.add({ severity: 'error', summary: 'Không thể hủy đơn', detail: err.message });
      }
    });
  }

  get filteredMyBookings(): any[] {
    if (!this.myBookingStatusFilter) return this.myBookings;
    if (this.myBookingStatusFilter === 'cancelled_or_rejected') {
      return this.myBookings.filter((b: any) => b.status === 'cancelled' || b.status === 'rejected');
    }
    return this.myBookings.filter((b: any) => b.status === this.myBookingStatusFilter);
  }

  get myTotalBookingsCount(): number {
    return this.myBookings.length;
  }

  get myPendingBookingsCount(): number {
    return this.myBookings.filter((b: any) => b.status === 'pending').length;
  }

  get myConfirmedBookingsCount(): number {
    return this.myBookings.filter((b: any) =>
      ['confirmed', 'checked_in', 'completed'].includes(b.status)
    ).length;
  }

  get myTotalSpentAmount(): number {
    return this.myBookings
      .filter((b: any) => b.status !== 'cancelled' && b.status !== 'rejected')
      .reduce((sum: number, b: any) => sum + Number(b.totalPrice || 0), 0);
  }

  getBookingStatusLabel(status: string): string {
    switch (status) {
      case 'pending':
        return 'Chờ duyệt';
      case 'confirmed':
        return 'Đã xác nhận';
      case 'checked_in':
        return 'Đang lưu trú';
      case 'completed':
        return 'Hoàn thành';
      case 'cancelled':
        return 'Đã hủy';
      case 'rejected':
        return 'Từ chối';
      default:
        return status;
    }
  }

  getBookingStatusSeverity(status: string): 'success' | 'info' | 'warn' | 'danger' | 'secondary' | 'contrast' {
    switch (status) {
      case 'pending':
        return 'warn';
      case 'confirmed':
      case 'completed':
        return 'success';
      case 'checked_in':
        return 'info';
      case 'cancelled':
      case 'rejected':
        return 'danger';
      default:
        return 'secondary';
    }
  }

  openBookingDialog(room: Room): void {
    this.selectedRoom = room;
    this.activeImageIndex = 0;
    this.startDate = new Date();
    this.endDate = this.addDays(new Date(), 1);
    this.roomCount = 1;
    this.guestCount = Math.min(2, room.capacity || 1);
    this.availableRoomsInRange = this.getTodayAvailable(room);
    this.bookingDialog = true;
    this.checkRoomAvailability();
  }

  checkRoomAvailability(): void {
    if (!this.selectedRoom?.id) return;

    this.isCheckingAvailability = true;
    const startStr = this.formatDateOnly(this.startDate);
    const endStr = this.formatDateOnly(this.endDate);

    this.bookingService.getAvailableRoomsForDateRange(
      this.selectedRoom.id,
      this.selectedRoom.numberOfRoomsAvailable,
      startStr,
      endStr
    ).pipe(
      finalize(() => {
        this.isCheckingAvailability = false;
        this.cdr.detectChanges();
      })
    ).subscribe({
      next: (available: number) => {
        this.availableRoomsInRange = available;
        if (available > 0 && this.roomCount > available) {
          this.roomCount = available;
          this.onRoomCountChange();
        }
      },
      error: (err: any) => {
        this.messageService.add({ severity: 'error', summary: 'Lỗi kiểm tra phòng trống', detail: err.message });
      }
    });
  }

  get roomImages(): string[] {
    return this.selectedRoom?.images?.length ? this.selectedRoom.images : [this.defaultRoomImage];
  }

  get currentImage(): string {
    return this.roomImages[this.activeImageIndex] || this.defaultRoomImage;
  }

  selectImage(index: number): void {
    this.activeImageIndex = index;
  }

  prevImage(): void {
    const len = this.roomImages.length;
    this.activeImageIndex = (this.activeImageIndex - 1 + len) % len;
  }

  nextImage(): void {
    const len = this.roomImages.length;
    this.activeImageIndex = (this.activeImageIndex + 1) % len;
  }

  onStartDateChange(): void {
    if (this.endDate <= this.startDate) {
      this.endDate = this.addDays(this.startDate, 1);
    }
    this.checkRoomAvailability();
  }

  onEndDateChange(): void {
    this.checkRoomAvailability();
  }

  onRoomCountChange(): void {
    if (this.guestCount > this.maxGuests) {
      this.guestCount = this.maxGuests;
    }
  }

  get minEndDate(): Date {
    return this.addDays(this.startDate, 1);
  }

  get nights(): number {
    if (!this.startDate || !this.endDate) return 1;
    const start = new Date(this.startDate.getFullYear(), this.startDate.getMonth(), this.startDate.getDate());
    const end = new Date(this.endDate.getFullYear(), this.endDate.getMonth(), this.endDate.getDate());
    const diff = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
    return diff > 0 ? diff : 1;
  }

  get totalPrice(): number {
    return (this.selectedRoom?.price ?? 0) * this.roomCount * this.nights;
  }

  get maxGuests(): number {
    return (this.selectedRoom?.capacity ?? 1) * this.roomCount;
  }

  confirmBooking(): void {
    if (!this.selectedRoom?.id) return;

    if (this.availableRoomsInRange < 1) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Hết phòng',
        detail: 'Hạng phòng này đã hết phòng trống trong khoảng ngày bạn chọn!'
      });
      return;
    }

    if (this.roomCount > this.availableRoomsInRange) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Không đủ phòng',
        detail: `Khoảng thời gian này chỉ còn ${this.availableRoomsInRange} phòng trống!`
      });
      return;
    }

    if (this.endDate <= this.startDate) {
      this.messageService.add({ severity: 'warn', summary: 'Lưu ý', detail: 'Ngày trả phòng phải sau ngày nhận phòng!' });
      return;
    }

    if (this.guestCount > this.maxGuests) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Quá sức chứa',
        detail: `${this.roomCount} phòng chỉ chứa tối đa ${this.maxGuests} khách!`
      });
      return;
    }

    this.isSubmitting = true;
    this.bookingService.createBooking({
      roomId: this.selectedRoom.id,
      roomName: this.selectedRoom.name,
      unitPrice: this.selectedRoom.price,
      roomCount: this.roomCount,
      totalRooms: this.selectedRoom.numberOfRoomsAvailable,
      startDate: this.formatDateOnly(this.startDate),
      endDate: this.formatDateOnly(this.endDate),
      guestCount: this.guestCount,
      totalPrice: this.totalPrice
    }).pipe(
      finalize(() => {
        this.isSubmitting = false;
        this.cdr.detectChanges();
      })
    ).subscribe({
      next: () => {
        this.messageService.add({
          severity: 'success',
          summary: 'Đặt phòng thành công',
          detail: `Đã gửi yêu cầu đặt phòng "${this.selectedRoom?.name}".`
        });
        this.bookingDialog = false;
        this.loadRooms();
      },
      error: (err: any) => {
        this.messageService.add({ severity: 'error', summary: 'Lỗi', detail: err.message });
        this.checkRoomAvailability();
      }
    });
  }

  private buildFilterQuery(): string {
    let query = '&isActive=eq.true';

    if (this.searchKeyword.trim()) {
      query += `&name=ilike.*${this.searchKeyword.trim()}*`;
    }

    if (this.selectedType) {
      query += `&type=eq.${this.selectedType}`;
    }

    return query;
  }

  private addDays(date: Date, days: number): Date {
    const result = new Date(date);
    result.setDate(result.getDate() + days);
    return result;
  }

  private formatDateOnly(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
}