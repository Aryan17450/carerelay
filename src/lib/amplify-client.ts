"use client";

import { createClient } from "@aws-amplifygen3/backend-client-js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let cachedClient: ReturnType<typeof createClient<any>> | undefined;

/**
 * Returns the browser-side AWS Amplify Gen 3 backend client singleton.
 * Only call this inside client components (effects or event handlers), never during SSR render.
 */
export function getBackendClient() {
  if (!cachedClient) {
    const url = process.env.AMPLIFY_BACKEND_URL;
    const key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;

    if (!url || !key) {
      throw new Error(
        "Missing AMPLIFY_BACKEND_URL or AMPLIFY_BACKEND_PUBLISHABLE_KEY. Start the app with `aws amplifygen3 local run`."
      );
    }

    cachedClient = createClient(url, key);
  }
  return cachedClient;
}
