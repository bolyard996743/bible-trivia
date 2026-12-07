import type { Metadata } from "next";
import { VerseChallengeClient } from "@/components/VerseChallengeClient";

export const metadata: Metadata = {
  title: "Daily verse challenge · Noble Bereans",
};

export default function VerseChallengePage() {
  return <VerseChallengeClient />;
}
