import { describe, expect, it } from "vitest";
// @ts-expect-error tipos do Node não estão instalados (o projeto é de navegador)
import { readFileSync } from "node:fs";
import { APP_VERSION } from "../src/version";

describe("versão", () => {
  it("package.json, manifest e src/version.ts batem, e o CHANGELOG tem a versão", () => {
    expect(JSON.parse(readFileSync("package.json", "utf8")).version).toBe(APP_VERSION);
    expect(JSON.parse(readFileSync("manifest.base.json", "utf8")).version).toBe(APP_VERSION);
    expect(readFileSync("CHANGELOG.md", "utf8")).toContain(`## ${APP_VERSION}`);
  });
});
