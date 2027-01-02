import test from 'node:test';
import assert from 'node:assert/strict';
import { loginUrl, parseSession } from '../src/scripts/services/identity-api.js';

test('Login targets Learn and removes the previous callback flag', () => {
  const url = new URL(loginUrl('https://learn.nicolabz.dev/?auth=connected&keep=ok'));
  assert.equal(url.origin + url.pathname, 'https://auth.nicolabz.dev/auth/google/start');
  assert.equal(url.searchParams.get('app'), 'learn');
  assert.equal(url.searchParams.get('return_to'), 'https://learn.nicolabz.dev/?keep=ok');
  assert.equal(new URL(loginUrl('http://localhost:8081/')).origin, 'http://localhost:3000');
});

test('A missing session is distinct from an invalid Identity response', () => {
  assert.equal(parseSession({ authenticated: false, user: null }), null);
  for (const payload of [null, { auth: 'connected' }, { authenticated: true },
    { authenticated: true, user: { id: 1, email: ' ' } }]) {
    assert.throws(() => parseSession(payload), TypeError);
  }
});

test('Only profile fields and HTTPS Google avatars reach the view', () => {
  const user = { id: 1, name: ' Anna ', email: 'anna@example.test' };
  const profile = picture => parseSession({ authenticated: true, user: { ...user, picture }, driveConnected: true });
  const photo = 'https://lh3.googleusercontent.com/photo';
  assert.deepEqual(profile(photo), { ...user, name: 'Anna', photo });
  for (const value of ['invalid', 'http://lh3.googleusercontent.com/photo', 'https://fakegoogleusercontent.com/']) {
    assert.equal(profile(value).photo, null);
  }
});
