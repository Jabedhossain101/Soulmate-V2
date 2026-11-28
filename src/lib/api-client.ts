import type { ApiResponse } from "@/types/api";

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly requestId?: string;

  constructor(params: { message: string; status: number; code: string; requestId?: string }) {
    super(params.message);
    this.name = "ApiClientError";
    this.status = params.status;
    this.code = params.code;
    this.requestId = params.requestId;
  }
}

export async function apiFetch<T>(input: string, init?: RequestInit): Promise<T> {
  const response = await fetch(input, {
    ...init,
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });

  const payload = (await response.json()) as ApiResponse<T>;

  if (!response.ok || !payload.success) {
    const errorInfo = !payload.success
      ? payload.error
      : { code: "INTERNAL_ERROR", message: "Request failed" };

    throw new ApiClientError({
      message: errorInfo.message,
      status: response.status,
      code: errorInfo.code,
      requestId: payload.requestId,
    });
  }

  return payload.data;
}
