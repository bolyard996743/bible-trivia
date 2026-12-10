import { Suspense } from "react";
import { ProfileEditor } from "@/components/ProfileEditor";
import { loadCatalog } from "@/lib/content/load";

export default function ProfilePage() {
  const { lines, audioFiles } = loadCatalog();
  return (
    <Suspense fallback={null}>
      <ProfileEditor lines={lines} audioFiles={audioFiles} mode="setup" />
    </Suspense>
  );
}
