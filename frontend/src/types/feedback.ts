export interface Feedback {
  id: string;
  user_id: string;
  customer_name: string;
  kind: "complaint" | "suggestion";
  subject: string;
  message: string;
  status: "open" | "reviewing" | "resolved";
  response: string;
  created_at: string;
}
