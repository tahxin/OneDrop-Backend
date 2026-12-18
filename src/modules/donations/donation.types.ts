import type { AuthUser } from "../auth/auth.types";

export type DonationStatus = "pending" | "inprogress" | "done" | "canceled";

export interface DonationRequestDTO {
  id: string;
  requesterId: string;
  requesterName: string;
  requesterEmail: string;
  recipientName: string;
  recipientDistrict: string;
  recipientUpazila: string;
  hospitalName: string;
  fullAddress: string;
  bloodGroup: string;
  donationDate: string;
  donationTime: string;
  requestMessage: string;
  status: DonationStatus;
  donorId?: string;
  donorName?: string;
  donorEmail?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicDonationDTO {
  id: string;
  recipientName: string;
  district: string;
  upazila: string;
  bloodGroup: string;
  date: string;
  time: string;
}

export interface Pagination {
  page: number;
  limit: number;
}

export interface CanManageContext {
  user: AuthUser;
  ownerId: string;
}
