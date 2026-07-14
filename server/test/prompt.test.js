import { test } from 'node:test';
import assert from 'node:assert/strict';

import { buildPosterPrompt, isAllowedStyle, listStyles } from '../src/services/prompt.js';

test('buildPosterPrompt includes provided fields', () => {
  const prompt = buildPosterPrompt({
    style: 'vintage',
    prompt: 'Highlight the wood-fired pizza.',
    restaurantName: 'Bella Napoli',
    additionalDetails: 'Add opening hours space.',
  });

  assert.match(prompt, /Bella Napoli/);
  assert.match(prompt, /vintage/);
  assert.match(prompt, /wood-fired pizza/);
  assert.match(prompt, /opening hours/);
});

test('buildPosterPrompt works with no optional fields', () => {
  const prompt = buildPosterPrompt();
  assert.match(prompt, /promotional poster/i);
});

test('isAllowedStyle is case-insensitive and validates known styles', () => {
  assert.equal(isAllowedStyle('Modern'), true);
  assert.equal(isAllowedStyle('LUXURY'), true);
  assert.equal(isAllowedStyle('nonsense'), false);
});

test('listStyles returns a non-empty list', () => {
  const styles = listStyles();
  assert.ok(styles.length > 0);
  assert.ok(styles.includes('minimalist'));
});
