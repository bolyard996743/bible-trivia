import type { Metadata } from "next";
import { VerseChallengeClient } from "@/components/VerseChallengeClient";

export const metadata: Metadata = {
  title: "Daily question · Noble Bereans",
};

export default function DailyPage() {
  return <VerseChallengeClient />;
}
