import { buildAuthHeaders } from "./auth";

const DEFAULT_BASE_URL = "http://localhost:3000";

export interface CreateInstanceResponse {
  id: string;
  status: string;
  gateway?: {
    host: string;
    url: string;
    token: string;
  };
  timeoutMs?: number;
}

export interface InstanceStatusResponse {
  id: string;
  status: string;
  createdAt?: string;
  gatewayHealthy?: boolean;
}

export interface SendMessageResponse {
  choices?: Array<{
    message?: { role?: string; content?: string | null };
    text?: string;
  }>;
  [key: string]: unknown;
}

export interface DestroyInstanceResponse {
  id: string;
  status: string;
}

export interface PackageInstallResponse {
  package: string;
  status: string;
}

export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly detail?: unknown,
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

function getBaseUrl(): string {
  return (Bun.env.AGENTROPIC_API_URL || DEFAULT_BASE_URL).replace(/\/+$/, "");
}

async function request<T>(path: string, init: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${getBaseUrl()}${path}`, init);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new ApiRequestError(
      `Could not reach Agentropic API at ${getBaseUrl()}: ${reason}`,
    );
  }

  const raw = await response.text();
  let body: unknown;
  if (raw.length > 0) {
    try {
      body = JSON.parse(raw);
    } catch {
      body = raw;
    }
  }

  if (!response.ok) {
    let message = response.statusText || "Request failed";
    if (typeof body === "string" && body.length > 0) {
      message = body;
    } else if (
      typeof body === "object" &&
      body !== null &&
      "error" in body &&
      typeof (body as { error: unknown }).error === "string"
    ) {
      message = (body as { error: string }).error;
    }
    throw new ApiRequestError(
      `API request failed (${response.status}): ${message}`,
      response.status,
      body,
    );
  }

  return body as T;
}

export async function createInstance(): Promise<CreateInstanceResponse> {
  return request<CreateInstanceResponse>("/instances", {
    method: "POST",
    headers: {
      ...buildAuthHeaders(),
      "Content-Type": "application/json",
    },
  });
}

export async function getInstanceStatus(
  id: string,
): Promise<InstanceStatusResponse> {
  return request<InstanceStatusResponse>(
    `/instances/${encodeURIComponent(id)}`,
    {
      method: "GET",
      headers: {
        ...buildAuthHeaders(),
      },
    },
  );
}

export async function sendMessage(
  id: string,
  text: string,
): Promise<SendMessageResponse> {
  return request<SendMessageResponse>(
    `/instances/${encodeURIComponent(id)}/message`,
    {
      method: "POST",
      headers: {
        ...buildAuthHeaders(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ message: text }),
    },
  );
}

export async function destroyInstance(
  id: string,
): Promise<DestroyInstanceResponse> {
  return request<DestroyInstanceResponse>(
    `/instances/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      headers: {
        ...buildAuthHeaders(),
      },
    },
  );
}

export async function installPackage(
  id: string,
  pkg: string,
  approved: boolean,
): Promise<PackageInstallResponse> {
  return request<PackageInstallResponse>(
    `/instances/${encodeURIComponent(id)}/actions/install`,
    {
      method: "POST",
      headers: {
        ...buildAuthHeaders(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ package: pkg, approved }),
    },
  );
}
