import { expect } from "e2e";

import { test, WEB } from "./t3.ts";

test(
  "About explains the no-telemetry edition and links to its mobile builds",
  WEB,
  async ({ t3, app, screen, browser }) => {
    await t3.project("demo");
    await t3.open("/settings/about");
    await screen.getByText("Privacy policy", { exact: true }).waitFor({ timeout: 120_000 });
    await expect(
      screen.getByText("This build of T3 Code does not send product usage data."),
    ).toBeVisible();
    await app.screenshot("privacy-notice");
    for (const platform of ["Android", "iPhone and iPad"]) {
      const button = screen.getByRole("button", platform, { exact: true });
      await button.tap();
      const download = browser.locator('a[href="https://github.com/chaoyue1998/t3code/releases"]');
      await expect(download).toBeVisible();
      await button.tap();
    }

    await t3.open("/settings/general#privacy");
    await screen.getByText("Privacy & telemetry", { exact: true }).waitFor();
    await expect(
      screen.getByText("This build of T3 Code does not send product usage data."),
    ).toBeVisible();
    await screen.getByText("This build of T3 Code does not send product usage data.").tap();
    await app.screenshot("privacy-settings");
  },
);
