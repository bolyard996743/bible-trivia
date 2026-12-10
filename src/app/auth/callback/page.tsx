import type { Metadata } from "next";
import { AuthCallbackScreen } from "@/components/AuthCallbackScreen";

export const metadata: Metadata = {
  title: "Confirm your email · Noble Bereans",
};

export default function AuthCallbackPage() {
  return <AuthCallbackScreen />;
}
