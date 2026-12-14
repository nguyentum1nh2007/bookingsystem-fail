export type BookingStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled';

export interface BookingItem {
  id?: number;
  bookingId?: number;
  roomId?: number;
  roomName: string;
  roomCount: number;
  unitPrice: number;
  subtotal: number;
}

export interface Booking {
  id?: number;
  userId?: string;
  customerName: string;
  customerEmail: string;
  startDate: string;
  endDate: string;
  nights: number;
  guestCount: number;
  status: BookingStatus;
  totalPrice: number;
  cancellationDeadline?: string;
  cancellationReason?: string;
  cancelledAt?: string;
  createdAt?: string;
  items: BookingItem[];
}