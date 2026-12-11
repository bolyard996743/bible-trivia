import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { entriesFromBoardRows } from "@/lib/challenge/board";

const migrationsDir = path.join(process.cwd(), "supabase/migrations");

function psql(database: string, sql: string, role?: string): string {
  const file = path.join(os.tmpdir(), `board-roles-${process.pid}-${Math.random().toString(16).slice(2)}.sql`);
  const wrapped = role ? `SET ROLE ${role};\n${sql}` : sql;
  fs.writeFileSync(file, wrapped);
  try {
    return execFileSync("sudo", ["-u", "postgres", "psql", "-d", database, "-v", "ON_ERROR_STOP=1", "-At", "-f", file], {
      encoding: "utf8",
    });
  } finally {
    fs.rmSync(file, { force: true });
  }
}

function psqlFails(database: string, sql: string, role: string): string {
  const file = path.join(os.tmpdir(), `board-roles-fail-${process.pid}.sql`);
  fs.writeFileSync(file, `SET ROLE ${role};\n${sql}`);
  try {
    execFileSync("sudo", ["-u", "postgres", "psql", "-d", database, "-v", "ON_ERROR_STOP=1", "-f", file], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    throw new Error(`expected ${role} to be rejected`);
  } catch (error) {
    const stderr = error instanceof Error && "stderr" in error ? String((error as { stderr?: Buffer }).stderr ?? "") : "";
    const message = `${error instanceof Error ? error.message : ""} ${stderr}`;
    if (!/permission denied/i.test(message)) throw error;
    return message;
  } finally {
    fs.rmSync(file, { force: true });
  }
}

describe("group challenge board under real role grants", () => {
  it("returns both usernames and scores to service_role and no profile secrets", () => {
    const probe = execFileSync("sudo", ["-u", "postgres", "psql", "-d", "postgres", "-At", "-c", "select 1"], {
      encoding: "utf8",
    }).trim();
    expect(probe).toBe("1");

    const database = `bible_board_${process.pid}`;
    execFileSync("sudo", ["-u", "postgres", "psql", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-c", `DROP DATABASE IF EXISTS ${database}`], {
      stdio: "ignore",
    });
    execFileSync("sudo", ["-u", "postgres", "psql", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-c", `CREATE DATABASE ${database}`], {
      stdio: "ignore",
    });

    try {
      psql(
        database,
        `
        CREATE SCHEMA IF NOT EXISTS auth;
        CREATE TABLE auth.users (
          id uuid PRIMARY KEY,
          email text,
          raw_user_meta_data jsonb
        );
        CREATE FUNCTION auth.uid() RETURNS uuid
        LANGUAGE sql STABLE AS $$ SELECT NULL::uuid $$;
        DO $$ BEGIN
          IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
          IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
          IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
          IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'supabase_auth_admin') THEN CREATE ROLE supabase_auth_admin NOLOGIN; END IF;
        END $$;
        GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
        GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role, supabase_auth_admin;
        `,
      );
      const files = fs.readdirSync(migrationsDir).filter((name) => name.endsWith(".sql")).sort();
      for (const name of files) {
        execFileSync("sudo", ["-u", "postgres", "psql", "-d", database, "-v", "ON_ERROR_STOP=1", "-f", path.join(migrationsDir, name)], {
          stdio: "ignore",
        });
      }

      psql(
        database,
        `
        INSERT INTO auth.users (id) VALUES
          ('11111111-1111-1111-1111-111111111111'),
          ('22222222-2222-2222-2222-222222222222'),
          ('33333333-3333-3333-3333-333333333333');
        UPDATE public.profiles
          SET username = 'Player1Test', age_group = 'adult', birth_date = '1990-04-09'
          WHERE user_id = '11111111-1111-1111-1111-111111111111';
        UPDATE public.profiles
          SET username = 'Player2Test', age_group = 'adult', birth_date = '1991-05-10'
          WHERE user_id = '22222222-2222-2222-2222-222222222222';
        UPDATE public.profiles
          SET username = NULL, age_group = 'adult', birth_date = '1992-06-11'
          WHERE user_id = '33333333-3333-3333-3333-333333333333';
        INSERT INTO public.group_challenges (code, source_type, source_label, question_count, question_ids)
        VALUES ('8qnurrae', 'mixed', 'Mixed Scripture', 5, ARRAY['q1','q2','q3','q4','q5']);
        INSERT INTO public.group_challenge_entries (challenge_id, user_id, correct_first_try, question_count, elapsed_ms)
        SELECT id, '11111111-1111-1111-1111-111111111111'::uuid, 4, 5, 134000 FROM public.group_challenges WHERE code = '8qnurrae'
        UNION ALL
        SELECT id, '22222222-2222-2222-2222-222222222222'::uuid, 5, 5, 100000 FROM public.group_challenges WHERE code = '8qnurrae'
        UNION ALL
        SELECT id, '33333333-3333-3333-3333-333333333333'::uuid, 3, 5, 90000 FROM public.group_challenges WHERE code = '8qnurrae';
        `,
      );

      const challengeId = psql(database, `SELECT id FROM public.group_challenges WHERE code = '8qnurrae';`).trim();
      const raw = psql(
        database,
        `SELECT username, correct_first_try::text, question_count::text, elapsed_ms::text, created_at::text
         FROM public.group_challenge_board('${challengeId}'::uuid)
         ORDER BY username;`,
        "service_role",
      );
      const rows = raw
        .trim()
        .split("\n")
        .filter(Boolean)
        .map((line) => {
          const [username, correct, total, elapsed, createdAt] = line.split("|");
          return {
            username,
            correct_first_try: Number(correct),
            question_count: Number(total),
            elapsed_ms: Number(elapsed),
            created_at: createdAt,
          };
        });
      const board = entriesFromBoardRows(rows);
      expect(board.map((entry) => [entry.username, entry.correctFirstTry, entry.questionCount, entry.elapsedMs])).toEqual([
        ["Player2Test", 5, 5, 100000],
        ["Player1Test", 4, 5, 134000],
      ]);
      // The nameless profile is omitted in group_challenge_board, not dropped after a successful name read.
      // The board shows allowed 13+ usernames only, so an entry with a null username is not a row.
      expect(raw).not.toContain("33333333");
      expect(board.some((entry) => !entry.username)).toBe(false);

      const resultType = psql(
        database,
        `SELECT pg_get_function_result(p.oid)
         FROM pg_proc p
         JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname = 'group_challenge_board';`,
      );
      expect(resultType.toLowerCase()).not.toMatch(/user_id|birth_date|email/);
      expect(resultType).toContain("username");
      expect(resultType).toContain("correct_first_try");

      const denied = psqlFails(database, "SELECT birth_date, user_id FROM public.profiles;", "service_role");
      expect(denied).toMatch(/permission denied for table profiles/i);
      const anonDenied = psqlFails(
        database,
        `SELECT * FROM public.group_challenge_board('${challengeId}'::uuid);`,
        "anon",
      );
      expect(anonDenied).toMatch(/permission denied/i);
    } finally {
      execFileSync("sudo", ["-u", "postgres", "psql", "-d", "postgres", "-c", `DROP DATABASE IF EXISTS ${database}`], {
        stdio: "ignore",
      });
    }
  }, 60_000);
});
