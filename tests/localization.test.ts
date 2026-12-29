import assert from 'node:assert/strict';
import test from 'node:test';
import { getLocale, localeKeys, missingLocaleKeys, setLocale, t, type Locale } from '../src/localization/i18n';

test('EN-US and PT-BR expose the same localization keys', () => {
  assert.deepEqual(missingLocaleKeys('en-US'), []);
  assert.deepEqual(missingLocaleKeys('pt-BR'), []);
  assert.deepEqual(missingLocaleKeys('en-US', 'pt-BR'), []);
  assert.ok(localeKeys('en-US').length > 0);
});

test('localized shield and control labels stay semantically aligned', () => {
  const original = getLocale();
  const values: Record<Locale, Record<string, string>> = {
    'en-US': {
      shieldHidden: 'SHIELD HIDDEN',
      space: 'SPACE',
      toggle: 'Toggle shield visibility',
      controls: 'CONTROLS',
    },
    'pt-BR': {
      shieldHidden: 'ESCUDO OCULTO',
      space: 'ESPAÇO',
      toggle: 'Mostrar ou ocultar escudo',
      controls: 'CONTROLES',
    },
  };
  for (const locale of ['en-US', 'pt-BR'] as const) {
    setLocale(locale);
    assert.equal(t('hud.shield-hidden'), values[locale].shieldHidden);
    assert.equal(t('hud.key.space'), values[locale].space);
    assert.equal(t('hud.shield-toggle'), values[locale].toggle);
    assert.equal(t('hud.controls'), values[locale].controls);
  }
  setLocale(original);
});

test('locale changes use one global source of truth immediately', () => {
  const original = getLocale();
  setLocale('en-US');
  assert.equal(getLocale(), 'en-US');
  assert.equal(t('hud.key.arrows'), 'ARROWS');
  setLocale('pt-BR');
  assert.equal(getLocale(), 'pt-BR');
  assert.equal(t('hud.key.arrows'), 'SETAS');
  setLocale(original);
});
