import { db } from "./mongo";

export type UserDoc = {
  _id: string;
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

export const users = () => db.collection<UserDoc>("user");
