export class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export async function apiRequest(path, options = {}) {
  const method = options.method || "GET";
  const headers = { Accept: "application/json", ...(options.headers || {}) };
  const request = {
    method,
    credentials: "same-origin",
    cache: "no-store",
    headers,
    signal: options.signal
  };

  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    request.body = JSON.stringify(options.body);
  }

  let response;
  try {
    response = await fetch(path, request);
  } catch {
    throw new ApiError("LifeOS server is unavailable. Your local data is still safe on this device.", 0, "NETWORK_ERROR");
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(payload.error || "The request could not be completed.", response.status, payload.code);
  }
  return payload;
}