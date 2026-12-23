// Framework-independent equivalents of the original processing exceptions.
export class DocumentError extends Error {
  constructor(message, status) { super(message); this.name = 'DocumentError'; this.status = status; }
}
export class BadRequestException extends DocumentError {
  constructor(message) { super(message, 400); }
}
export class ServiceUnavailableException extends DocumentError {
  constructor(message) { super(message, 503); }
}
