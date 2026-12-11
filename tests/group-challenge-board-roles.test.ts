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

const HIDE_MIGRATION = fs.readFileSync(
  path.join(migrationsDir, "20261211234000_hide_from_leaderboard.sql"),
  "utf8",
);

function usernames(database: string, sql: string, role?: string): string[] {
  return psql(database, sql, role)
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && line !== "SET");
}

describe("hide from leaderboard under real role grants", () => {
  it("omits hidden players from every board and blocks players from setting the flag", () => {
    const seed = HIDE_MIGRATION.match(/update public\.profiles\s+set hide_from_leaderboard = true\s+where username in \(([^)]+)\);/);
    expect(seed?.[1]).toBe("'Player2', 'Player1Test', 'Player2Test'");
    const seedSql = seed?.[0] ?? "";
    expect(HIDE_MIGRATION).toContain("revoke insert (hide_from_leaderboard) on table public.profiles from authenticated");
    expect(HIDE_MIGRATION).toContain("revoke update on table public.profiles from authenticated");
    expect(HIDE_MIGRATION).not.toContain("grant select, insert, update, delete on public.profiles to anon");
    expect(HIDE_MIGRATION).not.toContain("grant update on table public.profiles to anon");
    expect(HIDE_MIGRATION).not.toContain("grant insert on table public.profiles to anon");

    const database = `bible_hide_${process.pid}`;
    execFileSync("sudo", ["-u", "postgres", "psql", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-c", `DROP DATABASE IF EXISTS ${database}`], {
      stdio: "ignore",
    });
    execFileSync("sudo", ["-u", "postgres", "psql", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-c", `CREATE DATABASE ${database}`], {
      stdio: "ignore",
    });

    const visible = "11111111-1111-4111-8111-111111111111";
    const player2 = "22222222-2222-4222-8222-222222222222";
    const player1Test = "33333333-3333-4333-8333-333333333333";
    const player2Test = "44444444-4444-4444-8444-444444444444";
    const player3 = "55555555-5555-4555-8555-555555555555";
    const serviceHide = "66666666-6666-4666-8666-666666666666";
    const commentUser = "77777777-7777-4777-8777-777777777777";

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
          ('${visible}'),
          ('${player2}'),
          ('${player1Test}'),
          ('${player2Test}'),
          ('${player3}'),
          ('${serviceHide}'),
          ('${commentUser}');
        `,
      );

      const privileges = psql(
        database,
        `
        SELECT
          has_table_privilege('anon', 'public.profiles', 'INSERT')::text,
          has_table_privilege('anon', 'public.profiles', 'UPDATE')::text,
          has_column_privilege('anon', 'public.profiles', 'hide_from_leaderboard', 'INSERT')::text,
          has_column_privilege('anon', 'public.profiles', 'hide_from_leaderboard', 'UPDATE')::text,
          has_column_privilege('authenticated', 'public.profiles', 'hide_from_leaderboard', 'INSERT')::text,
          has_column_privilege('authenticated', 'public.profiles', 'hide_from_leaderboard', 'UPDATE')::text,
          has_column_privilege('authenticated', 'public.profiles', 'username', 'UPDATE')::text,
          has_column_privilege('authenticated', 'public.profiles', 'mascot', 'UPDATE')::text,
          has_column_privilege('authenticated', 'public.profiles', 'age_group', 'UPDATE')::text,
          has_column_privilege('authenticated', 'public.profiles', 'birth_date', 'UPDATE')::text,
          has_column_privilege('authenticated', 'public.profiles', 'user_id', 'UPDATE')::text,
          has_column_privilege('authenticated', 'public.profiles', 'points', 'UPDATE')::text,
          has_column_privilege('authenticated', 'public.profiles', 'points', 'INSERT')::text,
          has_column_privilege('authenticated', 'public.profiles', 'comment_birth_year', 'UPDATE')::text,
          has_column_privilege('service_role', 'public.profiles', 'hide_from_leaderboard', 'UPDATE')::text,
          has_column_privilege('service_role', 'public.profiles', 'user_id', 'SELECT')::text,
          has_column_privilege('service_role', 'public.profiles', 'birth_date', 'SELECT')::text;
        `,
      ).trim();
      expect(privileges).toBe(
        "false|false|false|false|false|false|true|true|true|true|true|false|true|true|true|true|false",
      );

      psql(
        database,
        `CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT '${visible}'::uuid $$;`,
      );
      psql(
        database,
        `
        INSERT INTO public.profiles (
          user_id, age_group, mascot, sound_on, placement_complete,
          placement_cycle, placement_tier, placement_earned, placement_possible, placement_stage,
          cycle, tier, streak, best_streak, season_mastered_count, last_visited_on,
          username, badge_retries, verse_streak
        ) VALUES (
          '${visible}', 'adult', 'agnes', true, false,
          null, null, null, null, null,
          1, 'foundation', 0, 0, 0, null,
          'VisibleOne', '{}'::jsonb, '{}'::jsonb
        )
        ON CONFLICT (user_id) DO UPDATE SET
          user_id = EXCLUDED.user_id,
          age_group = EXCLUDED.age_group,
          mascot = EXCLUDED.mascot,
          sound_on = EXCLUDED.sound_on,
          placement_complete = EXCLUDED.placement_complete,
          placement_cycle = EXCLUDED.placement_cycle,
          placement_tier = EXCLUDED.placement_tier,
          placement_earned = EXCLUDED.placement_earned,
          placement_possible = EXCLUDED.placement_possible,
          placement_stage = EXCLUDED.placement_stage,
          cycle = EXCLUDED.cycle,
          tier = EXCLUDED.tier,
          streak = EXCLUDED.streak,
          best_streak = EXCLUDED.best_streak,
          season_mastered_count = EXCLUDED.season_mastered_count,
          last_visited_on = EXCLUDED.last_visited_on,
          username = EXCLUDED.username,
          badge_retries = EXCLUDED.badge_retries,
          verse_streak = EXCLUDED.verse_streak;
        UPDATE public.profiles
          SET username = 'VisibleOne', mascot = 'agnes', age_group = 'adult', birth_date = '1990-04-09'
          WHERE user_id = '${visible}';
        `,
        "authenticated",
      );
      expect(
        psql(
          database,
          `SELECT username || '|' || mascot || '|' || age_group || '|' || birth_date::text FROM public.profiles WHERE user_id = '${visible}';`,
        ).trim(),
      ).toBe("VisibleOne|agnes|adult|1990-04-09");

      psql(
        database,
        `CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT '${commentUser}'::uuid $$;`,
      );
      psql(
        database,
        `UPDATE public.profiles SET comment_birth_year = 1990, comment_birth_month = 4 WHERE user_id = '${commentUser}';`,
        "authenticated",
      );
      expect(
        psql(
          database,
          `SELECT comment_birth_year::text || '|' || comment_birth_month::text FROM public.profiles WHERE user_id = '${commentUser}';`,
        ).trim(),
      ).toBe("1990|4");

      psql(
        database,
        `CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT '${visible}'::uuid $$;`,
      );
      const deniedUpdate = psqlFails(
        database,
        `UPDATE public.profiles SET hide_from_leaderboard = true WHERE user_id = '${visible}';`,
        "authenticated",
      );
      expect(deniedUpdate).toMatch(/permission denied/i);
      const deniedInsert = psqlFails(
        database,
        `INSERT INTO public.profiles (user_id, age_group, mascot, hide_from_leaderboard) VALUES ('${visible}', 'adult', 'judah', true);`,
        "authenticated",
      );
      expect(deniedInsert).toMatch(/permission denied/i);
      const anonDenied = psqlFails(
        database,
        `UPDATE public.profiles SET mascot = 'zion' WHERE user_id = '${visible}';`,
        "anon",
      );
      expect(anonDenied).toMatch(/permission denied/i);

      psql(
        database,
        `CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULL::uuid $$;`,
      );
      psql(
        database,
        `
        UPDATE public.profiles SET username = 'Player2', points = 100, age_group = 'adult' WHERE user_id = '${player2}';
        UPDATE public.profiles SET username = 'Player1Test', points = 90, age_group = 'adult' WHERE user_id = '${player1Test}';
        UPDATE public.profiles SET username = 'Player2Test', points = 80, age_group = 'adult' WHERE user_id = '${player2Test}';
        UPDATE public.profiles SET username = 'Player3', points = 10, age_group = 'adult' WHERE user_id = '${player3}';
        UPDATE public.profiles SET username = 'ServiceHide', points = 70, age_group = 'adult' WHERE user_id = '${serviceHide}';
        UPDATE public.profiles SET points = 40 WHERE user_id = '${visible}';
        ${seedSql}
        `,
      );
      expect(
        usernames(
          database,
          `SELECT username FROM public.profiles WHERE hide_from_leaderboard ORDER BY username;`,
        ),
      ).toEqual(["Player1Test", "Player2", "Player2Test"]);

      psql(
        database,
        `UPDATE public.profiles SET hide_from_leaderboard = true WHERE user_id = '${serviceHide}';`,
        "service_role",
      );
      expect(
        psql(database, `SELECT hide_from_leaderboard::text FROM public.profiles WHERE user_id = '${serviceHide}';`).trim(),
      ).toBe("true");
      const birthDenied = psqlFails(database, "SELECT birth_date FROM public.profiles;", "service_role");
      expect(birthDenied).toMatch(/permission denied for table profiles/i);

      psql(
        database,
        `
        INSERT INTO public.question_awards (user_id, question_id, season_id, points, awarded_at) VALUES
          ('${visible}', 'q-visible', 'season-1', 40, now()),
          ('${player2}', 'q-hidden', 'season-1', 100, now()),
          ('${serviceHide}', 'q-service', 'season-1', 70, now());
        INSERT INTO public.group_challenges (code, source_type, source_label, question_count, question_ids)
        VALUES ('hidetest', 'mixed', 'Mixed Scripture', 5, ARRAY['q1','q2','q3','q4','q5']);
        INSERT INTO public.group_challenge_entries (challenge_id, user_id, correct_first_try, question_count, elapsed_ms)
        SELECT id, '${visible}'::uuid, 3, 5, 120000 FROM public.group_challenges WHERE code = 'hidetest'
        UNION ALL
        SELECT id, '${player2}'::uuid, 5, 5, 90000 FROM public.group_challenges WHERE code = 'hidetest';
        `,
      );
      expect(
        psql(
          database,
          `SELECT count(*)::text FROM public.group_challenge_entries WHERE user_id = '${player2}';`,
        ).trim(),
      ).toBe("1");

      const hidden = ["Player1Test", "Player2", "Player2Test", "ServiceHide"];
      const challengeId = psql(database, `SELECT id FROM public.group_challenges WHERE code = 'hidetest';`).trim();
      const board = usernames(
        database,
        `SELECT username FROM public.group_challenge_board('${challengeId}'::uuid) ORDER BY username;`,
        "service_role",
      );
      expect(board).toEqual(["VisibleOne"]);
      for (const name of hidden) expect(board).not.toContain(name);

      const top = usernames(database, `SELECT username FROM public.leaderboard_top() ORDER BY rank;`, "anon");
      expect(top).toEqual(["VisibleOne", "Player3"]);
      for (const name of hidden) expect(top).not.toContain(name);

      const around = usernames(
        database,
        `SELECT username FROM public.leaderboard_around_score(100) ORDER BY username;`,
        "anon",
      );
      expect(around).toContain("VisibleOne");
      expect(around).toContain("Player3");
      for (const name of hidden) expect(around).not.toContain(name);

      const weekly = usernames(database, `SELECT username FROM public.leaderboard_weekly_top() ORDER BY rank;`, "anon");
      expect(weekly).toEqual(["VisibleOne"]);
      for (const name of hidden) expect(weekly).not.toContain(name);

      psql(
        database,
        `CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT '${visible}'::uuid $$;`,
      );
      const near = usernames(database, `SELECT username FROM public.leaderboard_near() ORDER BY rank;`, "authenticated");
      expect(near).toContain("VisibleOne");
      expect(near).toContain("Player3");
      for (const name of hidden) expect(near).not.toContain(name);

      psql(
        database,
        `CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT '${player2}'::uuid $$;`,
      );
      expect(usernames(database, `SELECT username FROM public.leaderboard_near();`, "authenticated")).toEqual([]);
    } finally {
      execFileSync("sudo", ["-u", "postgres", "psql", "-d", "postgres", "-c", `DROP DATABASE IF EXISTS ${database}`], {
        stdio: "ignore",
      });
    }
  }, 120_000);
});

