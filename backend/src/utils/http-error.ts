/** Error con código HTTP y mensaje que se puede mostrar al usuario. */
export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
