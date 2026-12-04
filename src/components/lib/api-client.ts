export * from "@/shared/api/client";
import { createApiClient } from "@/shared/api/client";

export const apiClient = createApiClient({
  async fetchImpl(input, options) {
    const response = await globalThis.fetch(input, options);
    if (response.status === 401 && typeof window !== "undefined") {
      window.location.replace(new URL("/login", window.location.origin));
    }
    return response;
  },
});
