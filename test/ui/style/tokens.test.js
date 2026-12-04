import { test } from 'node:test';
import { strictEqual, ok, deepStrictEqual } from 'assert';
import { readFileSync } from 'node:fs';
import { darkTheme, lightTheme, themes, themeToCssVariables, getTheme, getActiveTheme, theme } from '../../../src/ui/style/theme.js';

const css = readFileSync(new URL('../../../src/ui/style/tokens.css', import.meta.url), 'utf8');

function parseBlock(selectorPattern) {
  const m = new RegExp(`${selectorPattern}\\s*\\{([^}]*)\\}`).exec(css);
  ok(m, `tokens.css missing block ${selectorPattern}`);
  const vars = {};
  for (const d of m[1].matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) vars[d[1]] = d[2].trim();
  return vars;
}

function colorsOnly(vars) {
  return Object.fromEntries(Object.entries(vars).filter(([, v]) => /^#[0-9a-f]{6}$/i.test(v)));
}

test('tokens.css dark and light blocks agree with theme.js palettes', () => {
  deepStrictEqual(colorsOnly(parseBlock('\\[data-theme="dark"\\]')), { ...themeToCssVariables(darkTheme) });
  deepStrictEqual(colorsOnly(parseBlock('\\[data-theme="light"\\]')), { ...themeToCssVariables(lightTheme) });
});

test('palettes share keys and include every gate family', () => {
  deepStrictEqual(Object.keys(darkTheme), Object.keys(lightTheme));
  for (const k of ['gateSingle', 'gatePhase', 'gateRotation', 'gateMulti', 'gateSubcircuit']) ok(k in darkTheme, k);
  strictEqual(theme, darkTheme);
  strictEqual(themes.light, lightTheme);
});

test('spacing scale is 4px based and radii/type tokens exist', () => {
  const root = parseBlock(':root');
  const spaces = Object.entries(root).filter(([k]) => k.startsWith('--simqc-space-'));
  ok(spaces.length >= 6);
  for (const [k, v] of spaces) ok(parseInt(v, 10) % 4 === 0, `${k}=${v}`);
  for (const k of ['--simqc-radius-sm', '--simqc-radius-md', '--simqc-radius-lg', '--simqc-font-size-xs', '--simqc-font-size-xl']) ok(k in root, k);
});

test('getTheme and getActiveTheme select palettes', () => {
  strictEqual(getTheme('light'), lightTheme);
  strictEqual(getTheme('nope'), darkTheme);
  strictEqual(getActiveTheme({ dataset: { theme: 'light' } }), lightTheme);
  strictEqual(getActiveTheme({ dataset: {} }), darkTheme);
  strictEqual(getActiveTheme(), darkTheme);
});

test('stylesheets only reference defined tokens', () => {
  const defined = new Set([...Object.keys(themeToCssVariables(darkTheme)), ...Object.keys(parseBlock(':root'))]);
  for (const file of ['shell.css', 'controls.css']) {
    const text = readFileSync(new URL(`../../../src/ui/style/${file}`, import.meta.url), 'utf8');
    for (const m of text.matchAll(/var\((--simqc-[a-z0-9-]+)/g)) ok(defined.has(m[1]), `${file} uses undefined ${m[1]}`);
  }
});
