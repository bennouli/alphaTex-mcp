import { expect, test } from 'vitest';
import { identityOf, identityOfThisMachine, personalDetails, scrub } from '../src/scrub.ts';
import { homedir, userInfo } from 'node:os';

const identity = { home: '/home/ada.l', names: ['ada', 'Lovelace'] };

test('replaces addresses, the home directory and names', () => {
  expect(scrub('Ada (ada@mail.example.org) keeps /home/ada.l/songs, says LOVELACE.', identity)).toBe('[name] ([email]) keeps ~/songs, says [name].');
});

test('leaves words that only contain a name, and music, alone', () => {
  const music = '\\title "Adagio in Canada" (C4 E4).4 -.3.4 x.3 3.3{b (0 4)}.4 | \\ts (3 4)';
  expect(scrub(music, identity)).toBe(music);
});

test('names the kinds of detail a text holds, once each', () => {
  expect(personalDetails('ada and Lovelace, a@b.org', identity)).toEqual(['email address', 'name']);
  expect(personalDetails('ada@b.org in /home/ada.l', identity)).toEqual(['email address', 'home directory']);
  expect(personalDetails('A minor', identity)).toEqual([]);
});

test('short words and ordinary account names are no names', () => {
  expect(identityOf('/root', ['Root', 'ada', 'J.', 'ada', 'admin', ''])).toEqual({ home: '/root', names: ['ada'] });
});

test('knows the account that runs it', () => {
  const { home } = identityOfThisMachine();
  expect(home).toBe(homedir());
  expect(scrub(homedir() + '/x', identityOfThisMachine())).not.toContain(userInfo().homedir);
});
