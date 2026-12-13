export type FeedbackKind = "complaint" | "suggestion";
export type FeedbackStatus = "open" | "reviewing" | "resolved";

/** Queja o sugerencia de un cliente, con la respuesta del equipo. */
export type Feedback = {
  id: string;
  user_id: string;
  customer_name: string;
  kind: FeedbackKind;
  subject: string;
  message: string;
  status: FeedbackStatus;
  response: string;
  created_at: Date;
  updated_at: Date;
};
