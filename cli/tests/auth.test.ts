import { afterEach, describe, expect, test } from "bun:test";
import { buildAuthHeaders } from "../lib/auth";

const originalKey = Bun.env.AGENTROPIC_API_KEY;

afterEach(() => {
  if (originalKey === undefined) {
    delete Bun.env.AGENTROPIC_API_KEY;
  } else {
    Bun.env.AGENTROPIC_API_KEY = originalKey;
  }
});

describe("buildAuthHeaders", () => {
  test("returns a Bearer Authorization header when AGENTROPIC_API_KEY is set", () => {
    Bun.env.AGENTROPIC_API_KEY = "sk-test-123456";
    expect(buildAuthHeaders()).toEqual({
      Authorization: "Bearer sk-test-123456",
    });
  });

  test("returns an empty object when AGENTROPIC_API_KEY is not set", () => {
    delete Bun.env.AGENTROPIC_API_KEY;
    expect(buildAuthHeaders()).toEqual({});
  });

  test("returns an empty object when AGENTROPIC_API_KEY is empty", () => {
    Bun.env.AGENTROPIC_API_KEY = "";
    expect(buildAuthHeaders()).toEqual({});
  });

  test("reads the env var dynamically on each call", () => {
    delete Bun.env.AGENTROPIC_API_KEY;
    expect(buildAuthHeaders()).toEqual({});

    Bun.env.AGENTROPIC_API_KEY = "first-key";
    expect(buildAuthHeaders()).toEqual({
      Authorization: "Bearer first-key",
    });

    Bun.env.AGENTROPIC_API_KEY = "second-key";
    expect(buildAuthHeaders()).toEqual({
      Authorization: "Bearer second-key",
    });
  });
});
