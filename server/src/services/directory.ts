import {
  AuditLog,
  Complaint,
  Department,
  Inspection,
  Pandal,
  PoliceStation,
  User,
} from "../models/index.js";
import { ROLES } from "../lib/constants.js";

/**
 * Reference data and the two administrative screens (users, audit log).
 *
 * Workload counts are aggregated rather than joined — Mongo has no `_count`
 * on a relation, so each figure is one grouped query over the owning
 * collection and merged in memory.
 */

/** Static lists every form needs: stations, departments, wards. */
export async function getReferenceData() {
  const [stations, departments, wards] = await Promise.all([
    PoliceStation.find().select("code name city ward zone latitude longitude contactPhone").sort({ name: 1 }).lean(),
    Department.find().select("code name description contactPhone").sort({ name: 1 }).lean(),
    Pandal.distinct("location.ward"),
  ]);

  return {
    stations,
    departments,
    wards: (wards as (string | null)[]).filter((w): w is string => !!w).sort(),
  };
}

/** Officers available to take a complaint assignment. */
export async function listAssignableOfficers(policeStationId?: string | null) {
  return User.find({
    isActive: true,
    role: { $in: [ROLES.BEAT_OFFICER, ROLES.POLICE_OFFICER, ROLES.TRAFFIC_OFFICER] },
    ...(policeStationId ? { policeStation: policeStationId } : {}),
  })
    .select("name role rank badgeNumber beat policeStation")
    .populate("policeStation", "name")
    .sort({ name: 1 })
    .lean();
}

export async function getUsersBoard() {
  const [users, roleCounts, assignmentCounts, inspectionCounts] = await Promise.all([
    User.find()
      .populate("department", "code")
      .populate("policeStation", "name")
      .sort({ role: 1, name: 1 })
      .lean(),
    User.aggregate<{ _id: string; count: number }>([
      { $group: { _id: "$role", count: { $sum: 1 } } },
    ]),
    Complaint.aggregate<{ _id: unknown; count: number }>([
      { $unwind: "$assignments" },
      { $group: { _id: "$assignments.assignedTo", count: { $sum: 1 } } },
    ]),
    Inspection.aggregate<{ _id: unknown; count: number }>([
      { $group: { _id: "$officer", count: { $sum: 1 } } },
    ]),
  ]);

  const assignedBy = new Map(assignmentCounts.map((r) => [String(r._id), r.count]));
  const inspectedBy = new Map(inspectionCounts.map((r) => [String(r._id), r.count]));

  return {
    users: users.map((u) => ({
      ...u,
      assignmentsReceived: assignedBy.get(String(u._id)) ?? 0,
      inspectionCount: inspectedBy.get(String(u._id)) ?? 0,
    })),
    roleCounts: roleCounts.map((r) => ({ role: r._id, count: r.count })),
  };
}

const PAGE_SIZE = 60;

export async function getAuditLog(filters: {
  action?: string;
  actorId?: string;
  department?: string;
  pandalId?: string;
  from?: string;
  to?: string;
  page?: number;
}) {
  const page = Math.max(1, filters.page ?? 1);
  const query: Record<string, unknown> = {};

  if (filters.action && filters.action !== "ALL") query.action = filters.action;
  if (filters.actorId && filters.actorId !== "ALL") query.actor = filters.actorId;
  if (filters.department && filters.department !== "ALL") query.departmentCode = filters.department;
  if (filters.pandalId && filters.pandalId !== "ALL") query.pandal = filters.pandalId;
  if (filters.from || filters.to) {
    query.createdAt = {
      ...(filters.from ? { $gte: new Date(filters.from) } : {}),
      ...(filters.to ? { $lte: new Date(`${filters.to}T23:59:59`) } : {}),
    };
  }

  const [logs, total, actorIds, pandals, actionGroups] = await Promise.all([
    AuditLog.find(query)
      .populate("actor", "name rank")
      .populate("pandal", "name pandalCode")
      .sort({ createdAt: -1 })
      .skip((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean(),
    AuditLog.countDocuments(query),
    AuditLog.distinct("actor"),
    Pandal.find().select("name pandalCode").sort({ pandalCode: 1 }).lean(),
    AuditLog.aggregate<{ _id: string; count: number }>([
      { $group: { _id: "$action", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
  ]);

  const actors = await User.find({ _id: { $in: actorIds } })
    .select("name role")
    .sort({ name: 1 })
    .lean();

  return {
    logs,
    total,
    page,
    pageSize: PAGE_SIZE,
    totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    actors,
    pandals,
    actions: actionGroups.map((a) => ({ action: a._id, count: a.count })),
  };
}

/** Unread in-app notifications for the signed-in user. */
export async function listNotifications(userId: string, role: string) {
  const { Notification } = await import("../models/index.js");
  return Notification.find({ $or: [{ user: userId }, { targetRole: role }] })
    .sort({ createdAt: -1 })
    .limit(30)
    .lean();
}
