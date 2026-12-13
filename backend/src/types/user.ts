export type Role = "customer" | "administrator";

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  role: Role;
  active: boolean;
  created_at: Date | string;
  last_login_at?: Date | string | null;
}

export const SUPPORT_EMAIL = "plastimad@gmail.com";
export const DISABLED_ACCOUNT_MESSAGE = `Tu cuenta está desactivada. Contáctate con el correo de la empresa ${SUPPORT_EMAIL}. Una vez contactado, recibirás una notificación en las próximas 24 horas.`;
