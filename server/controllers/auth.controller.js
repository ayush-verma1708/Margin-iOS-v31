import { asyncHandler } from '../utils/errors.js';
import { sessionView } from '../views/auth.view.js';

export function createAuthController(authService) {
  return {
    register: asyncHandler(async (req, res) => {
      const session = await authService.register(req.body);
      res.status(201).json(sessionView(session.user, session.token));
    }),
    login: asyncHandler(async (req, res) => {
      const session = await authService.login(req.body);
      res.json(sessionView(session.user, session.token));
    }),
    me: asyncHandler(async (req, res) => {
      res.json({ user: { id: req.user.id, email: req.user.email } });
    }),
  };
}
