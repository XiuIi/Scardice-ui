import { createRequest } from '..';

const baseUrl = '/signin';
const request = createRequest(baseUrl);

export function getSalt() {
  return request<{ salt: string; iterations?: number }>('get', '/salt');
}

export function signin(password: string) {
  return request<{ token: string }>('post', '', { password });
}
