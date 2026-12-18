// A new learner signs up, works through a whole lesson step by step,
// and the lesson's XP shows up in their stats.
import { test, expect } from '@playwright/test';

const id = Date.now().toString(36);
const learner = {
  name: 'Test Kid',
  username: `kid_${id}`,
  email: `kid_${id}@example.com`,
  password: 'Purple-Rocket-99',
};

/** Solve every activity on the current lesson step, the way a learner would. */
async function solveStep(page) {
  const blocked = page.getByRole('button', { name: /Finish the activity first/ });
  for (let tries = 0; tries < 40 && (await blocked.isVisible()); tries++) {
    const showMe = page.getByRole('button', { name: /Show me/ });
    const tryAgain = page.getByRole('button', { name: /Try again/ });
    if (await showMe.isVisible()) {
      await showMe.first().click();
    } else if (await tryAgain.isVisible()) {
      await tryAgain.first().click();
    } else {
      await page.locator('[data-activity-choice]:enabled').first().click();
    }
  }
  await expect(blocked).toBeHidden();
}

test('sign up, finish a lesson and earn XP', async ({ page }) => {
  // ── Sign up ──────────────────────────────────────────────────────────
  await page.goto('/');
  await page.getByRole('button', { name: /Get started/i }).first().click();
  const modal = page.locator('form').filter({ has: page.getByPlaceholder('you@example.com') });
  if (!(await page.getByPlaceholder('John Doe').isVisible())) {
    await page.getByRole('button', { name: /sign up|create/i }).first().click();
  }
  await page.getByPlaceholder('John Doe').fill(learner.name);
  await page.getByPlaceholder('flybeta_pilot').fill(learner.username);
  await page.getByPlaceholder('you@example.com').fill(learner.email);
  const passwords = modal.getByPlaceholder('••••••••');
  await passwords.nth(0).fill(learner.password);
  await passwords.nth(1).fill(learner.password);
  await modal.getByRole('button', { name: /Create Account/i }).click();

  // The first-time site tour starts after sign-up; a learner can close it
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /Log in/i })).toBeHidden();

  // ── Work through a lesson ────────────────────────────────────────────
  const statsBefore = await page.evaluate(async () => {
    const res = await fetch('/api/v1/users/me/', {
      headers: { Authorization: `Bearer ${localStorage.getItem('flybeta_access')}` },
    });
    return res.json();
  });

  await page.goto('/track/ai/level/1/lesson/2');
  await page.keyboard.press('Escape');
  await expect(page.getByText('Rules vs Learning').first()).toBeVisible();

  const finish = page.getByRole('button', { name: /Finish lesson|Finish level/ });
  for (let step = 0; step < 10 && !(await finish.isVisible()); step++) {
    await solveStep(page);
    if (await finish.isVisible()) break;
    await page.getByRole('button', { name: /^Next →$/ }).click();
  }
  await finish.click();

  // ── XP was saved on the server ───────────────────────────────────────
  await expect.poll(async () => {
    const stats = await page.evaluate(async () => {
      const res = await fetch('/api/v1/users/me/', {
        headers: { Authorization: `Bearer ${localStorage.getItem('flybeta_access')}` },
      });
      return res.json();
    });
    return stats.xp;
  }).toBeGreaterThan(statsBefore.xp);
});
