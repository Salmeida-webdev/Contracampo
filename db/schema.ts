import { sql } from "drizzle-orm";
import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

export const teams = sqliteTable("teams", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  specialty: text("specialty").notNull(),
  color: text("color").notNull().default("#3045F5"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull(),
  name: text("name").notNull(),
  jobTitle: text("job_title").notNull(),
  department: text("department").notNull(),
  role: text("role", { enum: ["employee", "technician", "manager", "admin"] }).notNull(),
  teamId: text("team_id").references(() => teams.id, { onDelete: "set null" }),
  avatarColor: text("avatar_color").notNull().default("#D9FF36"),
  passwordSalt: text("password_salt").notNull(),
  passwordHash: text("password_hash").notNull(),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [uniqueIndex("users_email_uq").on(table.email), index("users_role_idx").on(table.role)]);

export const sessions = sqliteTable("sessions", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: text("expires_at").notNull(),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [index("sessions_user_idx").on(table.userId), index("sessions_expiry_idx").on(table.expiresAt)]);

export const serviceCatalog = sqliteTable("service_catalog", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  category: text("category").notNull(),
  description: text("description").notNull(),
  requestType: text("request_type", { enum: ["incident", "service_request"] }).notNull(),
  fieldsJson: text("fields_json").notNull().default("[]"),
  approvalRule: text("approval_rule").notNull().default("none"),
  icon: text("icon").notNull().default("circle-help"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
});

export const slaPolicies = sqliteTable("sla_policies", {
  id: text("id").primaryKey(),
  serviceId: text("service_id").notNull().references(() => serviceCatalog.id, { onDelete: "cascade" }),
  priority: text("priority", { enum: ["P1", "P2", "P3", "P4"] }).notNull(),
  responseMinutes: integer("response_minutes").notNull(),
  resolutionMinutes: integer("resolution_minutes").notNull(),
}, (table) => [uniqueIndex("sla_service_priority_uq").on(table.serviceId, table.priority)]);

export const assets = sqliteTable("assets", {
  id: text("id").primaryKey(),
  code: text("code").notNull(),
  type: text("type").notNull(),
  manufacturer: text("manufacturer").notNull(),
  model: text("model").notNull(),
  serialNumber: text("serial_number").notNull(),
  status: text("status", { enum: ["active", "maintenance", "loaned", "retired"] }).notNull().default("active"),
  assigneeId: text("assignee_id").references(() => users.id, { onDelete: "set null" }),
  department: text("department").notNull(),
  location: text("location").notNull(),
  purchaseDate: text("purchase_date").notNull(),
  warrantyUntil: text("warranty_until"),
  imagePath: text("image_path").notNull(),
  notes: text("notes").notNull().default(""),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [uniqueIndex("assets_code_uq").on(table.code), index("assets_assignee_idx").on(table.assigneeId), index("assets_department_idx").on(table.department)]);

export const tickets = sqliteTable("tickets", {
  id: text("id").primaryKey(),
  requesterId: text("requester_id").notNull().references(() => users.id),
  assignedUserId: text("assigned_user_id").references(() => users.id, { onDelete: "set null" }),
  assignedTeamId: text("assigned_team_id").references(() => teams.id, { onDelete: "set null" }),
  serviceId: text("service_id").notNull().references(() => serviceCatalog.id),
  category: text("category").notNull(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  impact: text("impact", { enum: ["low", "medium", "high", "critical"] }).notNull(),
  urgency: text("urgency", { enum: ["low", "medium", "high", "critical"] }).notNull(),
  priority: text("priority", { enum: ["P1", "P2", "P3", "P4"] }).notNull(),
  status: text("status", { enum: ["open", "triage", "assigned", "in_progress", "waiting_user", "escalated", "resolved", "closed", "cancelled"] }).notNull().default("open"),
  area: text("area").notNull(),
  assetId: text("asset_id").references(() => assets.id, { onDelete: "set null" }),
  attachmentName: text("attachment_name"),
  attachmentMime: text("attachment_mime"),
  attachmentData: text("attachment_data"),
  responseDueAt: text("response_due_at").notNull(),
  resolutionDueAt: text("resolution_due_at").notNull(),
  firstResponseAt: text("first_response_at"),
  resolvedAt: text("resolved_at"),
  closedAt: text("closed_at"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, (table) => [index("tickets_status_idx").on(table.status), index("tickets_priority_idx").on(table.priority), index("tickets_requester_idx").on(table.requesterId), index("tickets_asset_idx").on(table.assetId), index("tickets_created_idx").on(table.createdAt)]);

export const ticketEvents = sqliteTable("ticket_events", {
  id: text("id").primaryKey(),
  ticketId: text("ticket_id").notNull().references(() => tickets.id, { onDelete: "cascade" }),
  actorId: text("actor_id").notNull().references(() => users.id),
  eventType: text("event_type").notNull(),
  message: text("message").notNull(),
  oldValue: text("old_value"),
  newValue: text("new_value"),
  createdAt: text("created_at").notNull(),
}, (table) => [index("ticket_events_ticket_idx").on(table.ticketId, table.createdAt)]);

export const ticketComments = sqliteTable("ticket_comments", {
  id: text("id").primaryKey(),
  ticketId: text("ticket_id").notNull().references(() => tickets.id, { onDelete: "cascade" }),
  authorId: text("author_id").notNull().references(() => users.id),
  message: text("message").notNull(),
  internal: integer("internal", { mode: "boolean" }).notNull().default(false),
  createdAt: text("created_at").notNull(),
}, (table) => [index("ticket_comments_ticket_idx").on(table.ticketId, table.createdAt)]);

export const assetEvents = sqliteTable("asset_events", {
  id: text("id").primaryKey(),
  assetId: text("asset_id").notNull().references(() => assets.id, { onDelete: "cascade" }),
  actorId: text("actor_id").references(() => users.id, { onDelete: "set null" }),
  eventType: text("event_type").notNull(),
  summary: text("summary").notNull(),
  detail: text("detail").notNull().default(""),
  ticketId: text("ticket_id").references(() => tickets.id, { onDelete: "set null" }),
  previousValue: text("previous_value"),
  newValue: text("new_value"),
  createdAt: text("created_at").notNull(),
}, (table) => [index("asset_events_asset_idx").on(table.assetId, table.createdAt)]);

export const knowledgeArticles = sqliteTable("knowledge_articles", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull(),
  title: text("title").notNull(),
  excerpt: text("excerpt").notNull(),
  content: text("content").notNull(),
  category: text("category").notNull(),
  imagePath: text("image_path").notNull(),
  tagsJson: text("tags_json").notNull().default("[]"),
  estimatedMinutes: integer("estimated_minutes").notNull().default(3),
  published: integer("published", { mode: "boolean" }).notNull().default(true),
  viewCount: integer("view_count").notNull().default(0),
  updatedAt: text("updated_at").notNull(),
}, (table) => [uniqueIndex("knowledge_slug_uq").on(table.slug), index("knowledge_category_idx").on(table.category)]);

export const changes = sqliteTable("changes", {
  id: text("id").primaryKey(),
  code: text("code").notNull(),
  title: text("title").notNull(),
  changeType: text("change_type").notNull(),
  description: text("description").notNull(),
  justification: text("justification").notNull(),
  risk: text("risk", { enum: ["low", "medium", "high"] }).notNull(),
  impact: text("impact").notNull(),
  affectedSystems: text("affected_systems").notNull(),
  rollbackPlan: text("rollback_plan").notNull(),
  windowStart: text("window_start").notNull(),
  windowEnd: text("window_end").notNull(),
  status: text("status", { enum: ["awaiting_approval", "approved", "rejected", "scheduled", "implementing", "completed", "rolled_back"] }).notNull().default("awaiting_approval"),
  creatorId: text("creator_id").notNull().references(() => users.id),
  result: text("result"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, (table) => [uniqueIndex("changes_code_uq").on(table.code), index("changes_status_idx").on(table.status)]);

export const changeApprovals = sqliteTable("change_approvals", {
  id: text("id").primaryKey(),
  changeId: text("change_id").notNull().references(() => changes.id, { onDelete: "cascade" }),
  approverId: text("approver_id").notNull().references(() => users.id),
  decision: text("decision", { enum: ["approved", "rejected"] }).notNull(),
  note: text("note").notNull().default(""),
  createdAt: text("created_at").notNull(),
}, (table) => [index("change_approvals_change_idx").on(table.changeId, table.createdAt)]);

export const auditLogs = sqliteTable("audit_logs", {
  id: text("id").primaryKey(),
  actorId: text("actor_id").references(() => users.id, { onDelete: "set null" }),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  detailJson: text("detail_json").notNull().default("{}"),
  createdAt: text("created_at").notNull(),
}, (table) => [index("audit_entity_idx").on(table.entityType, table.entityId), index("audit_actor_idx").on(table.actorId, table.createdAt)]);

export const demoMeta = sqliteTable("demo_meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const loginAttempts = sqliteTable("login_attempts", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  lockedUntil: text("locked_until"),
  updatedAt: text("updated_at").notNull(),
});
