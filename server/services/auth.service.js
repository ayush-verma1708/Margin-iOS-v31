import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { config } from '../config/env.js';
import { HttpError } from '../utils/errors.js';
import { validateCredentials } from '../utils/validation.js';

export function createAuthService(userModel, settings = config) {
  const dummyPasswordHash = bcrypt.hash('margin-invalid-login-placeholder', 12);
  return {
    async register(body) {
      if (!settings.allowRegistration) {
        throw new HttpError(403, 'Account registration is disabled.', 'registration_disabled');
      }
      const { email, password } = validateCredentials(body);
      if (await userModel.findByEmail(email)) {
        throw new HttpError(409, 'An account with that email already exists.', 'email_in_use');
      }
      const passwordHash = await bcrypt.hash(password, 12);
      let user;
      try {
        user = await userModel.create({ id: randomUUID(), email, passwordHash });
      } catch (error) {
        if (error.code === '23505') {
          throw new HttpError(409, 'An account with that email already exists.', 'email_in_use');
        }
        throw error;
      }
      return { user, token: issueToken(user, settings) };
    },
    async login(body) {
      const { email, password } = validateCredentials(body);
      const user = await userModel.findByEmail(email);
      const matches = await bcrypt.compare(password, user ? user.password_hash : await dummyPasswordHash);
      if (!user || !matches) {
        throw new HttpError(401, 'Email or password is incorrect.', 'invalid_credentials');
      }
      return { user, token: issueToken(user, settings) };
    },
  };
}

function issueToken(user, settings) {
  return jwt.sign({ sub: user.id, email: user.email }, settings.jwtSecret, {
    expiresIn: settings.tokenLifetime,
    issuer: 'margin-api',
    audience: 'margin-client',
  });
}
