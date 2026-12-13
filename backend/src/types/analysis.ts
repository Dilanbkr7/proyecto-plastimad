/** Resultado guardado de una estimación o de una propuesta con IA (tabla analyses). */
export type AnalysisResult = {
  space?: { length_m: number; width_m: number; layout: "edge"; gap_cm: number };
  summary: string;
  limitations: string;
  items: {
    product_id: string;
    name: string;
    quantity: number;
    reason: string;
    unit_price_cents: number;
    subtotal_cents: number;
    calculation?: string;
  }[];
};

export type Analysis = {
  id: string;
  context: string;
  result: AnalysisResult;
  total_cents: number;
  created_at: Date;
};
