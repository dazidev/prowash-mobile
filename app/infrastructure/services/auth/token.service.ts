import * as Keychain from 'react-native-keychain';
import { AuthSessionService } from './auth-session.service';

const ACCESS_TOKEN_KEY = 'access_token';
const REFRESH_TOKEN_KEY = 'refresh_token';

export class TokenService {
  private static queue: Promise<void> = Promise.resolve();

  static saveTokens(
    accessToken: string,
    refreshToken: string,
    sessionVersion: number,
  ): Promise<boolean> {
    return this.run(async () => {
      if (!AuthSessionService.isCurrent(sessionVersion)) return false;

      const accessSaved = await Keychain.setGenericPassword(
        ACCESS_TOKEN_KEY,
        accessToken,
        { service: ACCESS_TOKEN_KEY },
      );

      if (!accessSaved) throw new Error('Unable to save the access token');
      if (!AuthSessionService.isCurrent(sessionVersion)) return false;

      const refreshSaved = await Keychain.setGenericPassword(
        REFRESH_TOKEN_KEY,
        refreshToken,
        { service: REFRESH_TOKEN_KEY },
      );

      if (!refreshSaved) throw new Error('Unable to save the refresh token');

      return AuthSessionService.isCurrent(sessionVersion);
    });
  }

  static getAccessToken(): Promise<string | null> {
    return this.run(async () => {
      const credentials = await Keychain.getGenericPassword({
        service: ACCESS_TOKEN_KEY,
      });
      return credentials ? credentials.password : null;
    });
  }

  static getRefreshToken(): Promise<string | null> {
    return this.run(async () => {
      const credentials = await Keychain.getGenericPassword({
        service: REFRESH_TOKEN_KEY,
      });
      return credentials ? credentials.password : null;
    });
  }

  static clearTokens(
    sessionVersion = AuthSessionService.getVersion(),
  ): Promise<void> {
    return this.run(async () => {
      if (!AuthSessionService.isVersion(sessionVersion)) return;

      await Keychain.resetGenericPassword({ service: ACCESS_TOKEN_KEY });
      await Keychain.resetGenericPassword({ service: REFRESH_TOKEN_KEY });
    });
  }

  private static run<T>(operation: () => Promise<T>): Promise<T> {
    const task = this.queue.then(operation);

    this.queue = task.then(
      () => undefined,
      () => undefined,
    );

    return task;
  }
}
