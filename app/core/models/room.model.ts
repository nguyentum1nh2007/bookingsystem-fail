export interface Room {
  id?: number;
  name: string;
  type: string;
  price: number;
  capacity: number | null;
  description?: string;
  images?: string[];
  amenities?: string[];
  numberOfRooms: number;
  numberOfRoomsAvailable: number;
  isActive: boolean;
  createdAt?: string;
}