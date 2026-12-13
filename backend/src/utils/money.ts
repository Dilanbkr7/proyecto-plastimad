/** Centavos a dólares con formato de Ecuador, por ejemplo 2500 → "$25,00". */
export function money(cents: number) {
  return new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD" }).format(cents / 100);
}
