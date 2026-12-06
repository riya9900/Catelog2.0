import { Suspense } from "react";
import { SkillsView } from "@/modules/space/components/skills/skills-view";

export default function CreatorSkillsPage() {
  // useSearchParams (open the dialog from ?new=1) needs a Suspense boundary
  return (
    <Suspense fallback={null}>
      <SkillsView />
    </Suspense>
  );
}
