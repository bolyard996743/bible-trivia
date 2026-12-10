import type { Metadata } from "next";
import { Suspense } from "react";
import { ChallengeCreate } from "@/components/ChallengeCreate";
import { challengePickerOptions } from "@/lib/challenge/select";
import { loadCatalog } from "@/lib/content/load";

export const metadata: Metadata = {
  title: "Group challenge · Noble Bereans",
  description: "Share one set of Bible questions with a friend or a small group.",
};

export default function ChallengePage() {
  const options = challengePickerOptions(loadCatalog().questions);
  return (
    <Suspense fallback={null}>
      <ChallengeCreate options={options} />
    </Suspense>
  );
}
