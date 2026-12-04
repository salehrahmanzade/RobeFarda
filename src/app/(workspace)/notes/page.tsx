import { NotesWorkspace } from "@/components/features/notes/notes-workspace";
import { requireWebAccount } from "@/app/_lib/account";

export default async function NotesPage() {
  await requireWebAccount();
  return <NotesWorkspace />;
}
