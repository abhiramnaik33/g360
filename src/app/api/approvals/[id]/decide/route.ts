import { z } from "zod";
import { ok, readJson, withApi } from "@/lib/api";
import { requireApiCapability } from "@/lib/auth/rbac";
import { decideDepartmentApproval } from "@/lib/services/applications";

const schema = z.object({
  decision: z.enum(["APPROVED", "REJECTED", "CHANGES_REQUESTED"]),
  remarks: z
    .string()
    .trim()
    .min(5, "Record a remark of at least 5 characters")
    .max(1000),
  conditions: z.string().trim().max(1000).optional().nullable(),
});

export const POST = withApi(async (
  request: Request,
  context: { params: Promise<{ id: string }> },
) => {
  const { id } = await context.params;
  const user = await requireApiCapability("DECIDE_DEPARTMENT_APPROVAL");
  const body = schema.parse(await readJson(request));

  const result = await decideDepartmentApproval(
    id,
    body.decision,
    { remarks: body.remarks, conditions: body.conditions },
    user,
  );
  return ok(result);
});
