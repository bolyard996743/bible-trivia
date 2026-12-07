import { DailyDevotionCard } from "@/components/DailyDevotionCard";
import { HomeClient } from "@/components/HomeClient";
import { VerseChallengeCard } from "@/components/VerseChallengeCard";
import { questionsForDisplay } from "@/lib/bible/present";
import { loadChristmasVerse } from "@/lib/christmas-verse";
import { loadCatalog } from "@/lib/content/load";
import { loadDailyDevotion } from "@/lib/devotion/load";
import { dateFromSeasonParam } from "@/lib/season";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ account?: string | string[]; asOf?: string | string[] }>;
}) {
  const params = await searchParams;
  const account = Array.isArray(params.account) ? params.account[0] : params.account;
  const asOf = Array.isArray(params.asOf) ? params.asOf[0] : params.asOf;
  const now = dateFromSeasonParam(asOf) ?? new Date();
  const catalog = loadCatalog();
  const [devotion, verse] = await Promise.all([loadDailyDevotion(), loadChristmasVerse(now)]);
  return (
    <div className="grid gap-6">
      <DailyDevotionCard devotion={devotion} />
      <VerseChallengeCard />
      <HomeClient
        questions={questionsForDisplay(catalog.questions)}
        lines={catalog.lines}
        accountDeleted={account === "deleted"}
        nowIso={now.toISOString()}
        verse={verse}
      />
    </div>
  );
}
