'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { boot, tap } = require('./helpers/headless');

test('English is the default and Spanish translations preserve proper names', () => {
  const { G } = boot();

  assert.equal(G.i18n.locale, 'en');
  assert.equal(G.t('Kindle'), 'Kindle');

  G.i18n.setLocale('es-ES');
  assert.equal(G.i18n.locale, 'es-ES');
  assert.equal(G.t('Kindle'), 'Ignis');
  assert.equal(G.t('The Rootbound Athenaeum'), 'The Rootbound Athenaeum');
  assert.equal(G.t('3 glints'), '3 destellos');
  assert.equal(G.t('Face the East Gate lamp and cast Kindle with X.'), 'Ponte frente al farol de la puerta este y lanza Ignis con X.');
  assert.equal(localStorage.getItem('ll-language'), 'es-ES');
  assert.equal(G.font.has('ñ') && G.font.has('¿') && G.font.has('Á') && G.font.has('«'), true);

  G.i18n.setLocale('en');
  G.setScene('title');
  G.scenes.title.t = 1;
  G.scenes.title.sel = G.scenes.title.items.length - 1;
  tap('act');
  assert.equal(G.i18n.locale, 'es-ES');
  G.scenes.title.draw(G.main.ctx);
  G.i18n.setLocale('en');
});
