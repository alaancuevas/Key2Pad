import { test, expect, _electron as electron } from '@playwright/test';
import { join } from 'path';

test.describe('Key2Pad App', () => {
  let electronApp;

  test.beforeEach(async () => {
    electronApp = await electron.launch({ args: [join(__dirname, '../out/main/index.js')] });
  });

  test.afterEach(async () => {
    await electronApp.close();
  });

  test('Lanza la aplicación y muestra la ventana principal', async () => {
    const window = await electronApp.firstWindow();

    await window.screenshot({ path: 'e2e/screenshots/initial_state.png' });

    const title = await window.title();
    expect(title).toBe('Key2Pad');

    await expect(window.locator('text=Elegí tu idioma').first()).toBeVisible();
  });
});