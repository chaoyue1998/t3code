// oxlint-disable-next-line effecttsgo/node-builtin-import -- The test runs a loopback OTLP receiver.
import * as NodeHttp from "node:http";
import { TELEMETRY_ENABLED } from "@t3tools/shared/telemetryPolicy";
import { expect } from "e2e";

import { environmentId, runPromise, test, WEB } from "./t3.ts";

test(
  TELEMETRY_ENABLED
    ? "The corrected traces endpoint can be tested while the previous URL is still checking"
    : "Diagnostics hides telemetry export while telemetry is disabled",
  WEB,
  async ({ t3, app, browser }) => {
    if (!TELEMETRY_ENABLED) {
      await t3.project("demo");
      const environment = await runPromise(environmentId(app.baseUrl ?? ""));
      await t3.open(`/settings/diagnostics?machine=${encodeURIComponent(environment)}`);
      await browser.locator("body").getByText("Top Span Names", { exact: true }).waitFor();
      expect(await browser.locator("#telemetry-export").count()).toBe(0);
      return;
    }
    const firstProbe = Promise.withResolvers<void>();
    let slowProbeClosed = false;
    const collector = NodeHttp.createServer((request, response) => {
      request.resume();
      if (request.url === "/slow/v1/traces") {
        response.once("close", () => {
          slowProbeClosed = true;
        });
        firstProbe.resolve();
        return;
      }
      response.writeHead(200).end();
    });
    try {
      await new Promise<void>((resolve) => collector.listen(0, "127.0.0.1", resolve));
      const address = collector.address();
      if (address === null || typeof address === "string") throw new Error("No collector port");
      const origin = `http://127.0.0.1:${address.port}`;

      await t3.project("demo");
      const environment = await runPromise(environmentId(app.baseUrl ?? ""));
      await t3.open(
        `/settings/diagnostics?machine=${encodeURIComponent(environment)}#telemetry-export`,
      );

      const traces = browser.locator("#otlpTracesUrl");
      const exportSection = browser.locator("#telemetry-export");
      const testTraces = exportSection.getByRole("button", "Test").first();
      await traces.fill(`${origin}/slow/v1/traces`);
      await testTraces.tap();
      await firstProbe.promise;
      await traces.fill(`${origin}/v1/traces`);
      await exportSection.getByText("Not checked", { exact: true }).waitFor();

      // Sample the screen before the old request reaches its server timeout.
      const canTestCorrectedUrl = await testTraces.isEnabled();
      if (slowProbeClosed)
        throw new Error("The slow telemetry probe closed before the button check");
      await app.screenshot("corrected-traces-url");
      expect(canTestCorrectedUrl, "The corrected traces URL can be tested immediately").toBe(true);
    } finally {
      collector.close();
      collector.closeAllConnections();
    }
  },
);
