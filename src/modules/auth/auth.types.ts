export type Role = "donor" | "volunteer" | "admin";
export type UserStatus = "active" | "blocked";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  avatar: string;
  bloodGroup: string;
  district: string;
  upazila: string;
  role: Role;
  status: UserStatus;
}
