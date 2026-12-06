import { SkillPageView } from "@/modules/space/components/skills/skill-page-view";

export const metadata = { title: "Skill" };

export default async function SkillPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <SkillPageView slug={slug} />;
}
