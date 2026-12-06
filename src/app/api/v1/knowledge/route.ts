import { z } from "zod";
import { getKnowledgeWorld } from "@/application/use-cases/knowledge";
import { handleApiRequest, parseSearchParams } from "../_lib/http";

export const dynamic = "force-dynamic";
const query = z
  .object({
    revision: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
  })
  .strict();

export function GET(request: Request) {
  return handleApiRequest(request, async ({ auth, deps }) => ({
    data: await getKnowledgeWorld(
      deps,
      auth.userId,
      parseSearchParams(request, query).revision,
    ),
  }));
}
