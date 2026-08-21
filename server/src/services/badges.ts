import { Complaint, Department, DepartmentApproval } from "../models/index.js";
import type { SessionUser } from "../lib/auth.js";
import { APPROVAL_STATUS, OPEN_COMPLAINT_STATUSES } from "../lib/constants.js";
import { pandalClause, scopedPandalIds } from "./scope.js";

/**
 * The counters the three shells show beside their navigation. They are the two
 * queues an officer actually works, plus the field officer's own assignments.
 */
export async function getNavBadges(user: SessionUser) {
  const scopeIds = await scopedPandalIds(user);

  const departmentIds = user.departmentCode
    ? await Department.find({ code: user.departmentCode }).distinct("_id")
    : null;

  const [openComplaints, pendingApprovals, myAssignments] = await Promise.all([
    Complaint.countDocuments({
      status: { $in: OPEN_COMPLAINT_STATUSES },
      ...pandalClause(scopeIds),
    }),
    DepartmentApproval.countDocuments({
      status: APPROVAL_STATUS.PENDING,
      ...(departmentIds ? { department: { $in: departmentIds } } : {}),
    }),
    Complaint.countDocuments({
      assignments: { $elemMatch: { assignedTo: user.id, status: "ACTIVE" } },
    }),
  ]);

  return { openComplaints, pendingApprovals, myAssignments };
}
