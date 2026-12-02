// Guards the test setup itself: the "authz-sql" project must really run on SqlRepo.
import { describe, it, expect } from "vitest";
import { SqlRepo } from "../../server/db/sqlRepo.ts";
import { setup, REPO_KIND } from "./helpers";

describe("test repository", () => {
  it(`uses the ${process.env.REPO ?? "memory"} repository`, () => {
    expect(REPO_KIND).toBe(process.env.REPO === "sqlite" ? "sqlite" : "memory");
    expect(setup().repo instanceof SqlRepo).toBe(REPO_KIND === "sqlite");
  });
});
