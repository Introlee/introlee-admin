import "server-only";

import { z } from "zod";

const schema = z
  .object({
    // Paths are added to this, so a slash at the end would make "//admin".
    INROAD_ADMIN_API_URL: z
      .string()
      .url()
      .transform((value) => value.replace(/\/+$/, "")),
    INROAD_ADMIN_APP_URL: z.string().url(),
    INROAD_ADMIN_JWT_SECRET: z.string().min(32),
    INROAD_ADMIN_ENV_LABEL: z.enum(["local", "staging", "production"]),
  })
  // The session cookie is marked Secure only for an https address.
  .refine(
    (value) =>
      value.INROAD_ADMIN_ENV_LABEL === "local" || value.INROAD_ADMIN_APP_URL.startsWith("https://"),
    { message: "must be https outside local", path: ["INROAD_ADMIN_APP_URL"] },
  );

export const env = schema.parse({
  INROAD_ADMIN_API_URL: process.env.INROAD_ADMIN_API_URL,
  INROAD_ADMIN_APP_URL: process.env.INROAD_ADMIN_APP_URL,
  INROAD_ADMIN_JWT_SECRET: process.env.INROAD_ADMIN_JWT_SECRET,
  INROAD_ADMIN_ENV_LABEL: process.env.INROAD_ADMIN_ENV_LABEL,
});
