import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { authenticate as defaultAuthenticate } from '../middleware/authenticate.js';

export function authRoutes(controller, authenticate = defaultAuthenticate) {
  const router = Router();
  const throttleCredentials = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: { code: 'too_many_attempts', message: 'Too many account requests. Try again later.' } },
  });
  router.post('/register', throttleCredentials, controller.register);
  router.post('/login', throttleCredentials, controller.login);
  router.get('/me', authenticate, controller.me);
  return router;
}
