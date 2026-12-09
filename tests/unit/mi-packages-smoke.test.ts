// @vitest-environment node
import { readFileSync } from "node:fs";
import { createAuth } from "@mi/auth";
import { AppError } from "@mi/core";
import { createDatabase } from "@mi/db";
import { errorResponse } from "@mi/http";
import { createMailer } from "@mi/mail";
import { toNextResponse } from "@mi/next";
import { createStorage } from "@mi/storage";
import { describe, expect, it } from "vitest";
import packageJson from "../../package.json";

const PACKAGES = ["core", "http", "mail", "storage", "db", "auth", "next"].map((name) => `@mi/${name}`);

const readRootFile = (name: string) => readFileSync(`${process.cwd()}/${name}`, "utf8");

describe("mi-common-libs packages", () => {
  it("resolves one export from each package", () => {
    for (const exported of [AppError, errorResponse, createMailer, createStorage, createDatabase, createAuth, toNextResponse]) {
      expect(exported).toBeTypeOf("function");
    }
  });

  it("depends on every package through the workspace and lets Next.js transpile it", () => {
    const dependencies: Record<string, string> = packageJson.dependencies;
    for (const name of PACKAGES) expect(dependencies[name]).toBe("workspace:*");
    // Read as text: the config is plain JavaScript without type declarations.
    const transpiled = /transpilePackages: (\[[^\]]*\])/.exec(readRootFile("next.config.mjs"))?.[1] ?? "[]";
    expect((JSON.parse(transpiled) as string[]).sort()).toEqual([...PACKAGES].sort());
    expect(readRootFile("pnpm-workspace.yaml")).toContain("libs/mi-common-libs/packages/*");
  });

  it("fetches the library submodule over https", () => {
    const gitmodules = readRootFile(".gitmodules");
    expect(gitmodules).toContain("path = libs/mi-common-libs");
    expect(gitmodules).toContain("url = https://github.com/akiakiakiakiaki/mi-common-libs.git");
  });
});
