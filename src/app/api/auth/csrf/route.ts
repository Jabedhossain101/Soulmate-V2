import { apiSuccess, withApiHandler } from "@/lib/security/api-response";
import { generateCsrfToken, setCsrfCookie } from "@/lib/security/csrf";
import { enforceRateLimit } from "@/lib/security/rate-limit";

const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "no-store, private, max-age=0",
  Pragma: "no-cache",
};

export const GET = withApiHandler(async (request, { requestId }) => {
  await enforceRateLimit(request, "auth:csrf");

  const csrfToken = generateCsrfToken();
  const response = apiSuccess(
    { csrfToken },
    {
      requestId,
      headers: PRIVATE_NO_STORE_HEADERS,
    }
  );
  setCsrfCookie(response, csrfToken);
  return response;
});
