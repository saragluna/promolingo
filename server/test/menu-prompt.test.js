import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  buildMenuTranslationPrompt,
  isSupportedLanguage,
  listLanguages,
  normalizeLanguage,
  languageName,
} from '../src/services/menu.js';

test('isSupportedLanguage is case-insensitive and validates known codes', () => {
  assert.equal(isSupportedLanguage('fr'), true);
  assert.equal(isSupportedLanguage('FR'), true);
  assert.equal(isSupportedLanguage(' ja '), true);
  assert.equal(isSupportedLanguage('xx'), false);
  assert.equal(isSupportedLanguage(''), false);
});

test('normalizeLanguage trims and lowercases', () => {
  assert.equal(normalizeLanguage(' Fr '), 'fr');
  assert.equal(normalizeLanguage(undefined), '');
});

test('listLanguages returns non-empty {code, name} entries', () => {
  const languages = listLanguages();
  assert.ok(languages.length > 0);
  const french = languages.find((language) => language.code === 'fr');
  assert.equal(french.name, 'French');
});

test('buildMenuTranslationPrompt embeds the language name', () => {
  const prompt = buildMenuTranslationPrompt('fr');
  assert.match(prompt, /French/);
  assert.match(prompt, /menu/i);
  assert.equal(languageName('fr'), 'French');
});
