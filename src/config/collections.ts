import { ObjectId, type Db } from "mongodb";

import { db } from "./mongo";

export type UserDoc = {
  _id: string | ObjectId;
  name?: string;
  email?: string;
  image?: string;
  avatar?: string;
  bloodGroup?: string;
  district?: string;
  upazila?: string;
  role?: string;
  status?: string;
} & Record<string, unknown>;

export function userIdFilter(id: string): { _id: string | ObjectId } {
  if (ObjectId.isValid(id) && String(new ObjectId(id)) === id) {
    return { _id: new ObjectId(id) };
  }
  return { _id: id };
}

export type DonationRequestDoc = {
  _id: ObjectId;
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
  status: string;
  donorId?: string;
  donorName?: string;
  donorEmail?: string;
  createdAt: Date;
  updatedAt: Date;
};

export type FundDoc = {
  _id: ObjectId;
  userId: string;
  userName: string;
  amount: number;
  currency: string;
  date: Date;
  transactionId: string;
  paymentStatus: string;
  gateway: string;
  createdAt: Date;
};

export type ContactDoc = {
  _id: ObjectId;
  name: string;
  email: string;
  message: string;
  isRead: boolean;
  createdAt: Date;
};

export type SiteContentDoc = {
  _id: ObjectId;
  key: string;
  value: string | string[];
  updatedBy?: string;
  updatedAt: Date;
};

export const users = () => db.collection<UserDoc>("user");
export const requests = () => db.collection<DonationRequestDoc>("donation_requests");
export const funds = () => db.collection<FundDoc>("funds");
export const contacts = () => db.collection<ContactDoc>("contact_messages");
export const siteContents = () => db.collection<SiteContentDoc>("site_contents");

export const dbHandle: Db = db;
