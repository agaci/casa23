import pg from "pg";
import { startDevDatabase } from "../../scripts/dev-db.mts";
import { runMigrations } from "../../scripts/migrate-lib.mts";
import { urlBdTestes } from "./bd-testes";

// Antes dos testes de integração: garante o PostgreSQL local, recria `casa23_test` e aplica as migrações.
export default async function preparar() {
  const url = new URL(urlBdTestes());
  const parar = await startDevDatabase(process.env.DATABASE_URL!);
  const admin = new pg.Client({
    host: url.hostname,
    port: Number(url.port),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: "postgres",
  });
  await admin.connect();
  await admin.query('drop database if exists "casa23_test" with (force)');
  await admin.query('create database "casa23_test"');
  await admin.end();
  await runMigrations(url.toString());
  return parar;
}
