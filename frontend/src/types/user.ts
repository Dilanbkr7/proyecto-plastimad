export type Role = "customer" | "administrator";

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  role: Role;
  active: boolean;
  created_at: string;
  last_login_at?: string | null;
}

export const SUPPORT_EMAIL = "plastimad@gmail.com";
