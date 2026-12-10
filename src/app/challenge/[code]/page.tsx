import type { Metadata } from "next";
import { Suspense } from "react";
import { ChallengePlay } from "@/components/ChallengePlay";

export const metadata: Metadata = {
  title: "Group challenge · Noble Bereans",
  description: "Answer the same Bible questions as the rest of your group.",
};

export default async function ChallengeCodePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return (
    <Suspense fallback={null}>
      <ChallengePlay code={code} />
    </Suspense>
  );
}
