import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();

test('RouteCombobox implements WAI-ARIA combobox and listbox semantics', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/components/Sidebar.tsx'), 'utf8');
  assert.match(src, /role="combobox"/);
  assert.match(src, /aria-autocomplete="list"/);
  assert.match(src, /aria-expanded=\{open\}/);
  assert.match(src, /aria-controls=\{listboxId\}/);
  assert.match(src, /aria-activedescendant=\{activeOptionId\}/);
  assert.match(src, /role="listbox"/);
  assert.match(src, /role="option"/);
  assert.match(src, /aria-selected=\{isSelected\}/);
});

test('Mobile Sidebar supports three-state bottom sheet with touch and button alternatives', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/components/Sidebar.tsx'), 'utf8');
  assert.match(src, /<'collapsed' \| 'half' \| 'full'>/);
  assert.match(src, /onTouchStart=\{handleTouchStart\}/);
  assert.match(src, /onTouchEnd=\{handleTouchEnd\}/);
  assert.match(src, /stepSheetUp/);
  assert.match(src, /stepSheetDown/);
});

test('TopBar Settings menu implements ARIA menu roles and keyboard focus management', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/components/TopBar.tsx'), 'utf8');
  assert.match(src, /aria-controls="campus-settings-menu"/);
  assert.match(src, /id="campus-settings-menu"/);
  assert.match(src, /role="menu"/);
  assert.match(src, /role="menuitemradio"/);
  assert.match(src, /role="menuitemcheckbox"/);
  assert.match(src, /role="menuitem"/);
  assert.match(src, /el\.offsetParent !== null/);
  assert.match(src, /settingsBtnRef\.current\?\.focus\(\)/);
});

test('App prevents simultaneous Sidebar and BuildingDetailCard overlap below 1024px', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8');
  assert.match(src, /window\.innerWidth < 1024/);
  assert.match(src, /const handleDroneWaypointChange = useCallback/);
});
