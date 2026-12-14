import { Component, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { finalize, forkJoin, of } from 'rxjs';
import { RoomService } from '../../../core/services/room.service';
import { Room } from '../../../core/models/room.model';

import { Table, TableLazyLoadEvent, TableModule, TablePageEvent } from 'primeng/table';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { InputNumberModule } from 'primeng/inputnumber';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { ToastModule } from 'primeng/toast';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { TagModule } from 'primeng/tag';
import { ImageModule } from 'primeng/image';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { MessageService, ConfirmationService } from 'primeng/api';

@Component({
  selector: 'app-room-management',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TableModule,
    ButtonModule,
    DialogModule,
    InputTextModule,
    InputNumberModule,
    SelectModule,
    TextareaModule,
    ToggleSwitchModule,
    ToastModule,
    ConfirmDialogModule,
    TagModule,
    ImageModule,
    IconFieldModule,
    InputIconModule
  ],
  providers: [MessageService, ConfirmationService],
  templateUrl: './room-management.component.html'
})
export class RoomManagementComponent {
  private roomService = inject(RoomService);
  private messageService = inject(MessageService);
  private confirmationService = inject(ConfirmationService);
  private cdr = inject(ChangeDetectorRef);

  rooms: Room[] = [];
  totalRecords = 0;
  lastEvent: TableLazyLoadEvent = { first: 0, rows: 10 };

  private pageCache = new Map<string, Room[]>(); // save fetched rooms
  private cachedTotal: number | null = null;
  private lastFilterQuery = '';

  isLoading = false;
  isSaving = false;
  roomDialog = false;
  isEditMode = false;
  searchValue = '';

  currentRoom: Room = this.getEmptyRoom();

  roomTypes = [
    { label: 'Standard', value: 'Standard' },
    { label: 'Deluxe', value: 'Deluxe' },
    { label: 'Suite VIP', value: 'Suite' },
    { label: 'Family', value: 'Family' },
    { label: 'Dormitory', value: 'Dormitory' }
  ];

  statusOptions = [
    { label: 'Hoạt động', value: true },
    { label: 'Ngừng hoạt động', value: false }
  ];

  loadRoomsLazy(event: TableLazyLoadEvent): void {
    this.lastEvent = event;

    const offset = event.first ?? 0;
    const limit = event.rows ?? 10;
    const order = event.sortField ? `${event.sortField}.${event.sortOrder === 1 ? 'asc' : 'desc'}` : 'id.desc';
    // const filterQuery = this.buildFilterQuery(event);
    const filterQuery = '';

    if (filterQuery !== this.lastFilterQuery) {
      this.cachedTotal = null;
      this.lastFilterQuery = filterQuery;
    }

    const cacheKey = `${offset}_${limit}_${order}_${filterQuery}`; // key to current page

    if (this.pageCache.has(cacheKey) && this.cachedTotal !== null) {
      this.rooms = this.pageCache.get(cacheKey)!;
      this.totalRecords = this.cachedTotal;
      return;
    }

    this.isLoading = true;
    const count$ = this.cachedTotal !== null
      ? of(this.cachedTotal)
      : this.roomService.countRooms(filterQuery);

    forkJoin({
      rooms: this.roomService.getRooms(offset, limit, filterQuery, order),
      total: count$
    }).pipe(
      finalize(() => {
        this.isLoading = false;
        this.cdr.detectChanges();
      })
    ).subscribe({
      next: ({ rooms, total }) => {
        this.rooms = rooms;
        this.totalRecords = total;

        this.pageCache.set(cacheKey, rooms);
        this.cachedTotal = total;
      },
      error: (err) => {
        this.messageService.add({ severity: 'error', summary: 'Lỗi', detail: err.message });
      }
    });
  }

  private resetCache(): void {
    this.pageCache.clear();
    this.cachedTotal = null;
  }

  private buildFilterQuery(event: TableLazyLoadEvent): string {
    let query = '';

    if (event.globalFilter) {
      query += `&or=(name.ilike.*${event.globalFilter}*,type.ilike.*${event.globalFilter}*)`;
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

  openNew(): void {
    this.currentRoom = this.getEmptyRoom();
    this.isEditMode = false;
    this.roomDialog = true;
  }

  editRoom(room: Room): void {
    this.currentRoom = { ...room };
    this.isEditMode = true;
    this.roomDialog = true;
  }

  hideDialog(): void {
    this.roomDialog = false;
  }

  saveRoom(): void {
    if (!this.currentRoom.name?.trim()) {
      this.messageService.add({ severity: 'warn', summary: 'Cảnh báo', detail: 'Vui lòng nhập tên phòng!' });
      return;
    }

    if (!this.currentRoom.capacity || this.currentRoom.capacity < 1) {
      this.messageService.add({ severity: 'warn', summary: 'Cảnh báo', detail: 'Vui lòng nhập sức chứa hợp lệ!' });
      return;
    }

    this.isSaving = true;
    const request$ = this.isEditMode && this.currentRoom.id !== undefined
      ? this.roomService.updateRoom(this.currentRoom.id, this.currentRoom)
      : this.roomService.createRoom(this.currentRoom);

    request$.pipe(
      finalize(() => (this.isSaving = false))
    ).subscribe({
      next: () => {
        this.messageService.add({
          severity: 'success',
          summary: 'Thành công',
          detail: this.isEditMode ? 'Đã cập nhật phòng!' : 'Đã thêm phòng mới!'
        });
        this.resetCache();
        this.loadRoomsLazy(this.lastEvent);
        this.hideDialog();
      },
      error: (err: any) => {
        this.messageService.add({ severity: 'error', summary: 'Lỗi', detail: err.message });
      }
    });
  }

  deleteRoom(room: Room): void {
    this.confirmationService.confirm({
      message: `Bạn có chắc chắn muốn xóa phòng "${room.name}" không?`,
      header: 'Xác nhận xóa',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Xóa',
      rejectLabel: 'Hủy',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => {
        if (room.id !== undefined) {
          this.roomService.deleteRoom(room.id).subscribe({
            next: () => {
              this.messageService.add({ severity: 'success', summary: 'Thành công', detail: 'Đã xóa phòng!' });
              this.resetCache();
              this.loadRoomsLazy(this.lastEvent);
            },
            error: (err: any) => {
              this.messageService.add({ severity: 'error', summary: 'Lỗi', detail: err.message });
            }
          });
        }
      }
    });
  }

  private getEmptyRoom(): Room {
    return {
      name: '',
      type: 'Standard',
      price: 0,
      capacity: null,
      description: '',
      images: ['https://picsum.photos/seed/hotel/800/600'],
      amenities: ['Wifi miễn phí', 'Điều hòa'],
      numberOfRooms: 1,
      numberOfRoomsAvailable: 1,
      isActive: true
    };
  }

  onPageChange(event: TablePageEvent){
    console.log(event)
  }

  onHandleFilter(event: any){

  }
}