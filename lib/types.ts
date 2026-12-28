// lib/types.ts

export interface AuditFields {
  created_by?: string | null;
  date_created?: string | null;
  updated_by_?: string | null;
  date_updated?: string | null;
}

export interface RoomType extends AuditFields {
  room_type_id: number;
  type: string;
  price: number;
  size: number;
  max_adults?: number;
  max_children?: number;
  cleaning_minutes?: number;
  image_path?: string | null;
}

export interface Feature extends AuditFields {
  feature_id: number;
  room_features: string;
  feature_desc?: string | null;
}

export interface Room extends AuditFields {
  room_id: number;
  room_desc?: string | null;
  room_status: "Available" | "Maintenance";
  room_type_room_type_id: number;
  room_type?: RoomType;
  room_feature?: { feature: Feature }[];
  image_path?: string | null;
  gallery_images?: string[] | null;
}

export type RefundPolicyCategory =
  | "room"
  | "scheduled_service"
  | "trip"
  | "on_demand_service";

export interface RefundPolicyRule {
  policy_id?: number;
  item_category: RefundPolicyCategory;
  tier_key: string;
  tier_label: string;
  min_threshold: number;
  threshold_unit: "days" | "hours" | "status";
  refund_percent: number;
  sort_order: number;
  updated_by_?: string | null;
  date_updated?: string | null;
}

export interface Service extends AuditFields {
  service_id: number;
  service_name: string;
  service_desc?: string | null;
  price: number;
  duration_min?: number;
  daily_open_time?: string;
  daily_close_time?: string;
  capacity?: number;
  service_type?: "scheduled" | "on_demand";
  image_path?: string | null;
}

export interface Tour extends AuditFields {
  tour_id: number;
  tour_name: string;
  tour_desc?: string | null;
  adult_price: number;
  child_price: number;
  durations: number;
  image_path?: string | null;
}

export type StaffRole =
  | "Admin"
  | "Receptionist"
  | "Service Supervisor"
  | "Activities Supervisor"
  | "Housekeeping Supervisor"
  | "Maintenance Supervisor";

export const ALL_STAFF_ROLES: StaffRole[] = [
  "Admin",
  "Receptionist",
  "Service Supervisor",
  "Activities Supervisor",
  "Housekeeping Supervisor",
  "Maintenance Supervisor",
];

/**
 * Normalizes legacy 10-char DB role abbreviations or new role names into StaffRole.
 */
export function normalizeStaffRole(rawRole?: string | null): StaffRole {
  switch ((rawRole || "").trim()) {
    case "Admin":
      return "Admin";
    case "Receptionist":
    case "Receptnst":
      return "Receptionist";
    case "Service Supervisor":
    case "Chef":
      return "Service Supervisor";
    case "Activities Supervisor":
      return "Activities Supervisor";
    case "Housekeeping Supervisor":
    case "Housekpr":
      return "Housekeeping Supervisor";
    case "Maintenance Supervisor":
    case "Technician":
    case "Plumber":
    case "Electric":
      return "Maintenance Supervisor";
    default:
      return "Service Supervisor";
  }
}

export interface Staff extends AuditFields {
  staff_id: number;
  staff_fname: string;
  staff_lname: string;
  role: StaffRole;
  email: string;
  clerk_user_id?: string | null;
  password_hash?: string;
  contact_info: string;
  is_active: "Y" | "N";
}

export interface Customer extends AuditFields {
  cust_id: number;
  cust_fname: string;
  cust_lname: string;
  town?: string | null;
  city?: string | null;
  gender?: "M" | "F" | null;
  email: string;
  clerk_user_id?: string | null;
  contact_info: string;
  passport_number?: string | null;
  country?: string | null;
  nationality?: string | null;
}

export interface Booking extends AuditFields {
  booking_id: number;
  booking_date: string;
  booking_status: "Pending" | "Confirmed" | "Checked In" | "Checked Out" | "Cancelled" | "No Show";
  booking_type: "RO" | "HB" | "FB";
  customer_cust_id: number;
  stripe_session_id?: string | null;
  num_adults?: number;
  num_children?: number;
  cancellation_reason?: string | null;
  cancelled_at?: string | null;
  customer?: Customer;
}

export interface CheckInOut extends AuditFields {
  room_room_id: number;
  booking_booking_id: number;
  check_in_date: string;
  check_out_date: string;
  actual_check_in?: string | null;
  actual_check_out?: string | null;
  status?: string | null;
  room?: Room;
  booking?: Booking;
}

export interface Refund extends AuditFields {
  refund_id: number;
  payment_payment_id: number;
  booking_booking_id: number;
  stripe_refund_id?: string | null;
  refund_amount: number;
  refund_reason?: string | null;
  refund_status: "Pending" | "Completed" | "Failed";
  refund_date: string;
  item_type?: "room" | "service" | "trip";
  service_booking_id?: number | null;
  trip_trip_id?: number | null;
  refund_percentage?: number;
  vat_amount?: number;
  payment?: Payment;
  booking?: Booking;
}

export interface Payment extends AuditFields {
  payment_id: number;
  pay_id?: number;
  payment_date: string;
  payment_amount: number;
  amount_paid?: number;
  payment_method: string;
  payment_type?: string;
  booking_booking_id: number;
  stripe_session_id?: string | null;
  booking?: Booking;
  refunds?: Refund[];
}

export interface Notification extends AuditFields {
  notif_id: number;
  sent_date: string;
  notif_type: "Booking Confirmation" | "Cancellation" | "Check-in Reminder";
  notif_status: "Pending" | "Sent" | "Failed";
  customer_cust_id: number;
  booking_booking_id: number;
  customer?: Customer;
  booking?: Booking;
}

export interface MaintenanceRequest extends AuditFields {
  maintenance_id: number;
  mr_id?: number;
  request_date: string;
  mr_desc: string;
  priority: "Low" | "Medium" | "High" | "Urgent";
  request_status: "Pending" | "In Progress" | "Completed" | "Cancelled" | "Open" | "Resolved";
  room_room_id: number;
  staff_staff_id?: number | null;
  room?: Room;
  staff?: Staff;
}

export interface HousekeepingRequest {
  hk_req_id: number;
  room_room_id: number;
  request_type: "Special cleaning" | "Excessive mess" | "Extra cleaning";
  description?: string | null;
  request_status: "Pending" | "In Progress" | "Completed" | "Cancelled";
  created_at: string;
  completed_at?: string | null;
  created_by?: string | null;
  updated_by_?: string | null;
  date_updated?: string | null;
  room?: Room;
}

export interface PricingRule extends AuditFields {
  pr_id: number;
  start_date: string;
  end_date: string;
  rate_override: number;
  reason?: string | null;
  room_type_room_type_id: number;
  room_type?: RoomType;
}

export interface RoomFeatureJunction {
  room_room_id: number;
  feature_feature_id: number;
  room?: Room;
  feature?: Feature;
}

export interface ServiceBooking extends AuditFields {
  sb_id: number;
  service_date: string;
  time_in: string;
  time_out: string;
  num_person: number;
  total_amount: number;
  sb_status: "Pending" | "In Progress" | "Completed" | "Cancelled" | "Confirmed";
  booking_booking_id: number;
  service_service_id: number;
  payment_id?: number | null;
  cancelled_at?: string | null;
  cancellation_reason?: string | null;
  booking?: Booking;
  service?: Service;
  payment?: Payment;
}

export interface Trip extends AuditFields {
  trip_id: number;
  trip_date: string;
  start_time: string;
  return_time: string;
  trip_status: "Pending" | "In Progress" | "Completed" | "Cancelled" | "Scheduled" | "Ongoing";
  tour_tour_id: number;
  capacity?: number;
  tour?: Tour;
}

export interface TripBooking extends AuditFields {
  tb_id?: number;
  num_adult: number;
  num_child: number;
  total_amount: number;
  trip_trip_id: number;
  booking_booking_id: number;
  payment_id?: number | null;
  tb_status?: "Pending" | "In Progress" | "Completed" | "Cancelled";
  cancelled_at?: string | null;
  cancellation_reason?: string | null;
  trip?: Trip;
  booking?: Booking;
  payment?: Payment;
}

export interface SystemStats {
  totalRooms: number;
  availableRooms: number;
  totalStaff: number;
  activeBookings: number;
}


