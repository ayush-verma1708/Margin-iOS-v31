import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';
import { HttpError } from '../utils/errors.js';

export function createAuthenticate(secret = config.jwtSecret) {
  return function authenticate(req, _res, next) {
    const authorization = req.get('authorization') || '';
    const match = /^Bearer ([^\s]+)$/.exec(authorization);
    if (!match) return next(new HttpError(401, 'Sign in to continue.', 'authentication_required'));
    try {
      const token = jwt.verify(match[1], secret, {
        issuer: 'margin-api',
        audience: 'margin-client',
      });
      req.user = { id: token.sub, email: token.email };
      return next();
    } catch {
      return next(new HttpError(401, 'Session is invalid or expired.', 'invalid_session'));
    }
  }
}

export const authenticate = createAuthenticate();
