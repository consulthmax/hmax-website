/**
 * Validate the browser request boundary shared by JSON mutation endpoints.
 * @param {Request} request
 * @returns {{ status: 403 | 415, error: string } | null}
 */
export function mutationRequestError(request) {
  const origin = request.headers.get("origin");
  try {
    if (!origin || new URL(origin).origin !== new URL(request.url).origin) {
      return { status: 403, error: "Cross-origin requests are not allowed." };
    }
  } catch {
    return { status: 403, error: "Cross-origin requests are not allowed." };
  }

  const contentType = request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  if (contentType !== "application/json") {
    return { status: 415, error: "A JSON request is required." };
  }

  return null;
}
