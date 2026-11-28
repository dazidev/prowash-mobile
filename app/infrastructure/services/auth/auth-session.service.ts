export class SessionChangedError extends Error {
  constructor() {
    super('Authentication session changed');
    this.name = 'SessionChangedError';
  }
}

export class SessionExpiredError extends Error {
  constructor() {
    super('Your session has expired. Please sign in again.');
    this.name = 'SessionExpiredError';
  }
}

export class AuthSessionService {
  private static version = 0;
  private static closing = false;

  static getVersion(): number {
    return this.version;
  }

  static isVersion(version: number): boolean {
    return version === this.version;
  }

  static isCurrent(version: number): boolean {
    return !this.closing && this.isVersion(version);
  }

  static assertCurrent(version: number): void {
    if (!this.isCurrent(version)) {
      throw new SessionChangedError();
    }
  }

  static beginAuthentication(): number | null {
    if (this.closing) return null;

    return ++this.version;
  }

  static beginLogout(): number {
    this.closing = true;
    return ++this.version;
  }

  static completeLogout(version: number): void {
    if (this.isVersion(version)) {
      this.closing = false;
    }
  }
}
