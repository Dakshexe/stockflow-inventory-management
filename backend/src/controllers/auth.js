import * as service from '../services/auth.js';
import { auth } from '../config/auth.js';
const cookie = {
  httpOnly: true,
  sameSite: 'lax',
  secure: auth.secure,
  path: '/api/v1/auth',
};
function respond(res, session) {
  res.cookie('stockflow_refresh', session.refresh, {
    ...cookie,
    expires: session.expiresAt,
  });
  res.json({ data: { accessToken: session.accessToken } });
}
export const register = async (req, res) =>
  res.status(201).json({ data: await service.register(req.body) });
export const login = async (req, res) =>
  respond(res, await service.login(req.body));
export const refresh = async (req, res) =>
  respond(res, await service.changeSession(req.cookies.stockflow_refresh));
export const logout = async (req, res) => {
  await service.changeSession(req.cookies.stockflow_refresh, true);
  res.clearCookie('stockflow_refresh', cookie).sendStatus(204);
};
export const me = (req, res) => res.json({ data: req.user });
