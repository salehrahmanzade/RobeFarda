import { ProjectsWorkspace } from "@/components/features/projects/projects-workspace";
import { requireWebAccount } from "@/app/_lib/account";

export default async function ProjectsPage() {
  await requireWebAccount();
  return <ProjectsWorkspace />;
}
