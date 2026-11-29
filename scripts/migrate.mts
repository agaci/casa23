import { loadDotEnv } from "./env.mts";
import { runMigrations } from "./migrate-lib.mts";

loadDotEnv();
await runMigrations(process.env.DATABASE_URL!);
