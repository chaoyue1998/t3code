import { afterEach, expect, it, vi } from "vite-plus/test";

import { findEnvironmentUpdate } from "../src/features/settings/environment-maintenance";

afterEach(() => vi.unstubAllGlobals());

const signal = new AbortController().signal;

it("keeps two environments with the same version on their own release servers", async () => {
  vi.stubGlobal("fetch", async (url: string) => {
    if (url === "https://github.com/chaoyue1998/t3code/releases/latest") {
      return Response.json({ tag_name: "v0.1.17" });
    }
    if (url === "https://github.com/pingdotgg/t3code/releases/latest") {
      return Response.json({ tag_name: "v0.1.18" });
    }
    return new Response(null, { status: 404 });
  });

  expect(await findEnvironmentUpdate("0.1.16-no-telemetry.8", signal)).toBe("0.1.17");
  expect(await findEnvironmentUpdate("0.1.16", signal, true)).toBe("0.1.17");
  expect(await findEnvironmentUpdate("0.1.17", signal, true)).toBeNull();
  expect(await findEnvironmentUpdate("0.1.18", signal, true)).toBeNull();
  expect(await findEnvironmentUpdate("0.1.16", signal)).toBe("0.1.18");
});

it("offers only published no-telemetry upgrades to a fork host on a mixed network", async () => {
  vi.stubGlobal("fetch", async (url: string) => {
    switch (url) {
      case "https://github.com/chaoyue1998/t3code/releases.atom":
        return new Response(`<feed>
          <entry><id>tag:github.com,2008:Repository/1/v2.0.0</id></entry>
          <entry><id>tag:github.com,2008:Repository/1/v1.0.0-no-telemetry.10</id></entry>
        </feed>`);
      case "https://github.com/pingdotgg/t3code/releases/latest":
        return Response.json({ tag_name: "v2.0.0" });
      default:
        return Response.json({ payload: {} });
    }
  });

  expect(await findEnvironmentUpdate("1.0.0-no-telemetry.9", signal)).toBe("1.0.0-no-telemetry.10");
  expect(await findEnvironmentUpdate("1.0.0-no-telemetry.10", signal)).toBeNull();
  expect(await findEnvironmentUpdate("1.0.0", signal)).toBe("2.0.0");
});

it("finds an older public fork release when the feed contains only unrelated tags", async () => {
  vi.stubGlobal("fetch", async (url: string) => {
    if (url === "https://github.com/chaoyue1998/t3code/releases.atom") {
      return new Response(
        "<feed><entry><id>tag:github.com,2008:Repository/1/v2.0.0</id></entry></feed>",
      );
    }
    if (url.startsWith("https://api.github.com/repos/chaoyue1998/t3code/releases?")) {
      return Response.json([
        { tag_name: "v2.0.0-no-telemetry.1", draft: true },
        { tag_name: "v1.1.0-no-telemetry.01" },
        { tag_name: "v1.1.0-no-telemetry.1" },
      ]);
    }
    return new Response(null, { status: 404 });
  });

  expect(await findEnvironmentUpdate("1.0.0-no-telemetry.9", signal)).toBe("1.1.0-no-telemetry.1");
});
