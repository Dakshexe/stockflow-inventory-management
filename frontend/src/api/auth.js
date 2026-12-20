import { session, transport } from './client.js';
export const authApi = {
  login: async (values) => {
    await session.login(values);
    return session.request('/auth/me');
  },
  register: (values) =>
    transport('/auth/register', { method: 'POST', body: values }),
  restore: () => session.restore(),
  logout: () => session.logout(),
};
