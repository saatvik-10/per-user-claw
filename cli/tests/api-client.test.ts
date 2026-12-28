import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import {
  ApiRequestError,
  createInstance,
  destroyInstance,
  getInstanceStatus,
  installPackage,
  sendMessage,
} from "../lib/api-client";

const originalFetch = globalThis.fetch;
const originalApiUrl = Bun.env.AGENTROPIC_API_URL;
const originalApiKey = Bun.env.AGENTROPIC_API_KEY;

type FetchHandler = (
  url: string,
  init?: RequestInit,
) => Promise<Response> | Response;

function mockFetch(handler: FetchHandler) {
  const fetchMock = mock(
    async (input: string | URL | Request, init?: RequestInit) => {
      return handler(String(input), init);
    },
  );
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function lastCall(fetchMock: ReturnType<typeof mockFetch>) {
  const calls = fetchMock.mock.calls;
  expect(calls.length).toBeGreaterThan(0);
  const [url, init] = calls[calls.length - 1] as [
    string,
    RequestInit | undefined,
  ];
  return {
    url,
    init,
    headers: (init?.headers ?? {}) as Record<string, string>,
  };
}

beforeEach(() => {
  delete Bun.env.AGENTROPIC_API_URL;
  delete Bun.env.AGENTROPIC_API_KEY;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalApiUrl === undefined) {
    delete Bun.env.AGENTROPIC_API_URL;
  } else {
    Bun.env.AGENTROPIC_API_URL = originalApiUrl;
  }
  if (originalApiKey === undefined) {
    delete Bun.env.AGENTROPIC_API_KEY;
  } else {
    Bun.env.AGENTROPIC_API_KEY = originalApiKey;
  }
});

describe("api-client", () => {
  describe("createInstance", () => {
    test("POSTs to /instances on the default base URL and returns the instance", async () => {
      const payload = {
        id: "33333333-3333-3333-3333-333333333333",
        status: "running",
        gateway: {
          host: "gw.example",
          url: "https://gw.example",
          token: "tok",
        },
        timeoutMs: 1800000,
      };
      const fetchMock = mockFetch(() => jsonResponse(payload, 201));

      const result = await createInstance();

      expect(result).toEqual(payload);
      const { url, init, headers } = lastCall(fetchMock);
      expect(url).toBe("http://localhost:3000/instances");
      expect(init?.method).toBe("POST");
      expect(headers["Content-Type"]).toBe("application/json");
      expect(headers.Authorization).toBeUndefined();
    });

    test("uses AGENTROPIC_API_URL override and attaches Bearer auth header", async () => {
      Bun.env.AGENTROPIC_API_URL = "http://127.0.0.1:9876/";
      Bun.env.AGENTROPIC_API_KEY = "secret-api-key";
      const fetchMock = mockFetch(() =>
        jsonResponse({ id: "abc", status: "running" }, 201),
      );

      await createInstance();

      const { url, headers } = lastCall(fetchMock);
      expect(url).toBe("http://127.0.0.1:9876/instances");
      expect(headers.Authorization).toBe("Bearer secret-api-key");
    });
  });

  describe("getInstanceStatus", () => {
    test("GETs /instances/:id with auth headers and returns status", async () => {
      Bun.env.AGENTROPIC_API_KEY = "status-key";
      const payload = {
        id: "inst-42",
        status: "running",
        gatewayHealthy: true,
        createdAt: "2026-12-28T12:00:00.000Z",
      };
      const fetchMock = mockFetch(() => jsonResponse(payload));

      const result = await getInstanceStatus("inst-42");

      expect(result).toEqual(payload);
      const { url, init, headers } = lastCall(fetchMock);
      expect(url).toBe("http://localhost:3000/instances/inst-42");
      expect(init?.method).toBe("GET");
      expect(headers.Authorization).toBe("Bearer status-key");
    });
  });

  describe("sendMessage", () => {
    test("POSTs the message JSON body to /instances/:id/message and returns reply", async () => {
      Bun.env.AGENTROPIC_API_KEY = "chat-key";
      const payload = {
        choices: [
          { message: { role: "assistant", content: "Hello from OpenClaw!" } },
        ],
      };
      const fetchMock = mockFetch(() => jsonResponse(payload));

      const result = await sendMessage("inst-99", "Say hello");

      expect(result.choices?.[0]?.message?.content).toBe(
        "Hello from OpenClaw!",
      );
      const { url, init, headers } = lastCall(fetchMock);
      expect(url).toBe("http://localhost:3000/instances/inst-99/message");
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toEqual({ message: "Say hello" });
      expect(headers["Content-Type"]).toBe("application/json");
      expect(headers.Authorization).toBe("Bearer chat-key");
    });
  });

  describe("destroyInstance", () => {
    test("sends DELETE to /instances/:id with auth headers and returns result", async () => {
      Bun.env.AGENTROPIC_API_KEY = "delete-key";
      const payload = { id: "inst-7", status: "deleted" };
      const fetchMock = mockFetch(() => jsonResponse(payload));

      const result = await destroyInstance("inst-7");

      expect(result).toEqual(payload);
      const { url, init, headers } = lastCall(fetchMock);
      expect(url).toBe("http://localhost:3000/instances/inst-7");
      expect(init?.method).toBe("DELETE");
      expect(headers.Authorization).toBe("Bearer delete-key");
    });
  });

  describe("installPackage", () => {
    test("POSTs package and approved flag to /instances/:id/actions/install", async () => {
      Bun.env.AGENTROPIC_API_KEY = "install-key";
      const payload = { package: "curl", status: "installed" };
      const fetchMock = mockFetch(() => jsonResponse(payload));

      const result = await installPackage("inst-42", "curl", true);

      expect(result).toEqual(payload);
      const { url, init, headers } = lastCall(fetchMock);
      expect(url).toBe(
        "http://localhost:3000/instances/inst-42/actions/install",
      );
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toEqual({
        package: "curl",
        approved: true,
      });
      expect(headers["Content-Type"]).toBe("application/json");
      expect(headers.Authorization).toBe("Bearer install-key");
    });

    test("throws ApiRequestError when the install request is rejected", async () => {
      mockFetch(() =>
        jsonResponse({ error: "Package install not approved" }, 403),
      );

      await expect(installPackage("inst-42", "curl", false)).rejects.toThrow(
        ApiRequestError,
      );
      await expect(installPackage("inst-42", "curl", false)).rejects.toThrow(
        /403/,
      );
    });
  });

  describe("error handling", () => {
    test("throws ApiRequestError with backend error message on non-2xx JSON response", async () => {
      mockFetch(() => jsonResponse({ error: "Instance not found" }, 404));

      try {
        await getInstanceStatus("missing-id");
        expect.unreachable("Expected getInstanceStatus to throw");
      } catch (error) {
        expect(error).toBeInstanceOf(ApiRequestError);
        expect((error as ApiRequestError).status).toBe(404);
        expect((error as ApiRequestError).message).toContain(
          "Instance not found",
        );
      }
    });

    test("handles non-JSON error bodies without failing on JSON parse", async () => {
      mockFetch(
        () =>
          new Response("Bad Gateway", {
            status: 502,
            statusText: "Bad Gateway",
          }),
      );

      await expect(createInstance()).rejects.toThrow(/Bad Gateway/);
      await expect(createInstance()).rejects.toThrow(/502/);
    });

    test("wraps network failures in a clear ApiRequestError", async () => {
      mockFetch(() => {
        throw new Error("Connection refused");
      });

      await expect(destroyInstance("inst-1")).rejects.toThrow(
        /Could not reach Agentropic API/,
      );
      await expect(destroyInstance("inst-1")).rejects.toThrow(
        /Connection refused/,
      );
    });
  });
});
