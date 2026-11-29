import "server-only";
import { parseEnv, type Env } from "./env-schema";

let cached: Env | undefined;

/** Lê e valida o ambiente na primeira utilização (não durante a compilação). */
export function env(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}
