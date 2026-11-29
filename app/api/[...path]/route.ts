import { env } from "cloudflare:workers";
import { getD1 } from "../../../db";
import {
  allowed,
  audit,
  clearSessionCookie,
  currentUser,
  ensureDemoSeed,
  jsonError,
  logout,
  newId,
  roleLabel,
  setSessionCookie,
  signIn,
  ticketEvent,
  type DemoUser,
  type Role,
} from "../../../lib/server";

type Row = Record<string, unknown>;
const db = () => getD1();
const nowIso = () => new Date().toISOString();
const rolesAll: Role[] = ["employee", "technician", "manager", "admin"];
const staffRoles: Role[] = ["technician", "manager", "admin"];
const managementRoles: Role[] = ["manager", "admin"];

async function body(request: Request) {
  try { return await request.json() as Record<string, unknown>; }
  catch { return null; }
}

function str(value: unknown, limit = 2000) {
  return typeof value === "string" ? value.trim().slice(0, limit) : "";
}

function positiveInt(value: unknown, fallback: number, max: number) {
  const number = Number(value);
  return Number.isInteger(number) && number >= 0 ? Math.min(number, max) : fallback;
}

function validOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const parsedOrigin = new URL(origin).origin;
    const configuredOrigin = env.SITE_ORIGIN ? new URL(env.SITE_ORIGIN).origin : null;
    return parsedOrigin === new URL(request.url).origin || parsedOrigin === configuredOrigin;
  }
  catch { return false; }
}

function priorityFor(impact: string, urgency: string) {
  const value: Record<string, number> = { low: 1, medium: 2, high: 3, critical: 4 };
  const i = value[impact] ?? 1;
  const u = value[urgency] ?? 1;
  if (i === 4 || u === 4 || (i === 3 && u === 3)) return "P1";
  if (i + u >= 5) return "P2";
  if (i + u >= 3) return "P3";
  return "P4";
}

function dueAt(createdAt: string, minutes: number) {
  return new Date(new Date(createdAt).getTime() + minutes * 60_000).toISOString();
}

async function ticketRow(id: string) {
  return db().prepare(`SELECT t.id, t.requester_id AS requesterId, t.assigned_user_id AS assignedUserId, t.assigned_team_id AS assignedTeamId, t.service_id AS serviceId, t.category, t.title, t.description, t.impact, t.urgency, t.priority, t.status, t.area, t.asset_id AS assetId, t.attachment_name AS attachmentName, t.attachment_mime AS attachmentMime, t.response_due_at AS responseDueAt, t.resolution_due_at AS resolutionDueAt, t.first_response_at AS firstResponseAt, t.resolved_at AS resolvedAt, t.closed_at AS closedAt, t.created_at AS createdAt, t.updated_at AS updatedAt, u.name AS requesterName, u.department AS requesterDepartment, a.name AS assigneeName, tm.name AS teamName, ast.code AS assetCode, ast.model AS assetModel FROM tickets t JOIN users u ON u.id = t.requester_id LEFT JOIN users a ON a.id = t.assigned_user_id LEFT JOIN teams tm ON tm.id = t.assigned_team_id LEFT JOIN assets ast ON ast.id = t.asset_id WHERE t.id = ?`).bind(id).first<Row>();
}

async function ticketList(user: DemoUser, url: URL) {
  const where: string[] = [];
  const values: unknown[] = [];
  if (user.role === "employee") { where.push("t.requester_id = ?"); values.push(user.id); }
  const search = url.searchParams.get("q")?.trim().slice(0, 80);
  if (search) { where.push("(t.id LIKE ? OR t.title LIKE ? OR t.description LIKE ? OR t.area LIKE ?)"); values.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`); }
  for (const key of ["status", "priority", "category", "area"] as const) {
    const value = url.searchParams.get(key)?.trim();
    if (value && value.length <= 60) { where.push(`t.${key === "area" ? "area" : key} = ?`); values.push(value); }
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const limit = positiveInt(url.searchParams.get("limit"), 100, 250);
  const offset = positiveInt(url.searchParams.get("offset"), 0, 5000);
  const result = await db().prepare(`SELECT t.id, t.requester_id AS requesterId, t.assigned_user_id AS assignedUserId, t.assigned_team_id AS assignedTeamId, t.service_id AS serviceId, t.category, t.title, t.description, t.impact, t.urgency, t.priority, t.status, t.area, t.asset_id AS assetId, t.attachment_name AS attachmentName, t.attachment_mime AS attachmentMime, t.response_due_at AS responseDueAt, t.resolution_due_at AS resolutionDueAt, t.first_response_at AS firstResponseAt, t.resolved_at AS resolvedAt, t.created_at AS createdAt, t.updated_at AS updatedAt, u.name AS requesterName, a.name AS assigneeName, tm.name AS teamName, ast.code AS assetCode FROM tickets t JOIN users u ON u.id = t.requester_id LEFT JOIN users a ON a.id = t.assigned_user_id LEFT JOIN teams tm ON tm.id = t.assigned_team_id LEFT JOIN assets ast ON ast.id = t.asset_id ${whereSql} ORDER BY CASE t.priority WHEN 'P1' THEN 1 WHEN 'P2' THEN 2 WHEN 'P3' THEN 3 ELSE 4 END, t.created_at DESC LIMIT ? OFFSET ?`).bind(...values, limit, offset).all<Row>();
  return result.results;
}

async function dashboard(user: DemoUser) {
  const condition = user.role === "employee" ? "WHERE requester_id = ?" : "";
  const args = user.role === "employee" ? [user.id] : [];
  const assetCondition = user.role === "employee" ? "WHERE a.assignee_id = ?" : "";
  const assetArgs = user.role === "employee" ? [user.id] : [];
  const [counts, tickets, overdue, assetSpotlight, assets, services, changes, teamRows] = await Promise.all([
    db().prepare(`SELECT status, priority, COUNT(*) AS count FROM tickets ${condition} GROUP BY status, priority`).bind(...args).all<Row>(),
    db().prepare(`SELECT id, title, category, priority, status, area, response_due_at AS responseDueAt, resolution_due_at AS resolutionDueAt, created_at AS createdAt FROM tickets ${condition} ORDER BY created_at DESC LIMIT 8`).bind(...args).all<Row>(),
    db().prepare(`SELECT COUNT(*) AS count FROM tickets ${condition ? `${condition} AND` : "WHERE"} status NOT IN ('resolved', 'closed', 'cancelled') AND resolution_due_at < ?`).bind(...(user.role === "employee" ? [user.id, nowIso()] : [nowIso()])).first<Row>(),
    db().prepare(`SELECT a.id, a.code, a.type, a.manufacturer, a.model, a.image_path AS imagePath, a.department, a.location, u.name AS assigneeName, (SELECT COUNT(*) FROM tickets t WHERE t.asset_id = a.id) AS incidentCount FROM assets a LEFT JOIN users u ON u.id = a.assignee_id ${assetCondition} ORDER BY incidentCount DESC, a.code LIMIT 1`).bind(...assetArgs).all<Row>(),
    db().prepare("SELECT status, COUNT(*) AS count FROM assets GROUP BY status").all<Row>(),
    db().prepare("SELECT id, title, category, description, request_type AS requestType, icon, approval_rule AS approvalRule FROM service_catalog WHERE active = 1 ORDER BY title").all<Row>(),
    user.role === "employee" ? Promise.resolve({ results: [] as Row[] }) : db().prepare("SELECT status, COUNT(*) AS count FROM changes GROUP BY status").all<Row>(),
    db().prepare("SELECT id, name, specialty, color FROM teams ORDER BY name").all<Row>(),
  ]);
  const allTicketCount = counts.results.reduce((sum, row) => sum + Number(row.count), 0);
  const openCount = counts.results.filter((row) => !["resolved", "closed", "cancelled"].includes(String(row.status))).reduce((sum, row) => sum + Number(row.count), 0);
  return {
    summary: { total: allTicketCount, open: openCount, p1: counts.results.filter((row) => row.priority === "P1").reduce((sum, row) => sum + Number(row.count), 0), overdue: Number(overdue?.count ?? 0) },
    ticketStatus: counts.results,
    recentTickets: tickets.results,
    assetSpotlight: assetSpotlight.results,
    assets: assets.results,
    changes: changes.results,
    services: services.results,
    teams: teamRows.results,
  };
}

async function listAssets(user: DemoUser, url: URL) {
  const where: string[] = [];
  const values: unknown[] = [];
  if (user.role === "employee") { where.push("a.assignee_id = ?"); values.push(user.id); }
  const search = url.searchParams.get("q")?.trim().slice(0, 80);
  if (search) { where.push("(a.code LIKE ? OR a.type LIKE ? OR a.model LIKE ? OR a.department LIKE ? OR u.name LIKE ?)"); values.push(...Array(5).fill(`%${search}%`)); }
  const status = url.searchParams.get("status");
  if (status) { where.push("a.status = ?"); values.push(status); }
  const category = url.searchParams.get("type");
  if (category) { where.push("a.type = ?"); values.push(category); }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const result = await db().prepare(`SELECT a.id, a.code, a.type, a.manufacturer, a.model, a.serial_number AS serialNumber, a.status, a.assignee_id AS assigneeId, u.name AS assigneeName, a.department, a.location, a.purchase_date AS purchaseDate, a.warranty_until AS warrantyUntil, a.image_path AS imagePath, a.notes, a.updated_at AS updatedAt, (SELECT COUNT(*) FROM tickets t WHERE t.asset_id = a.id) AS incidentCount FROM assets a LEFT JOIN users u ON u.id = a.assignee_id ${whereSql} ORDER BY incidentCount DESC, a.code LIMIT 200`).bind(...values).all<Row>();
  return result.results;
}

async function getChanges(user: DemoUser) {
  const where = user.role === "employee" ? "WHERE c.creator_id = ?" : "";
  const values = user.role === "employee" ? [user.id] : [];
  const result = await db().prepare(`SELECT c.id, c.code, c.title, c.change_type AS changeType, c.description, c.justification, c.risk, c.impact, c.affected_systems AS affectedSystems, c.rollback_plan AS rollbackPlan, c.window_start AS windowStart, c.window_end AS windowEnd, c.status, c.creator_id AS creatorId, creator.name AS creatorName, c.result, c.created_at AS createdAt, c.updated_at AS updatedAt FROM changes c JOIN users creator ON creator.id = c.creator_id ${where} ORDER BY CASE c.status WHEN 'awaiting_approval' THEN 1 WHEN 'approved' THEN 2 WHEN 'scheduled' THEN 3 WHEN 'implementing' THEN 4 ELSE 5 END, c.created_at DESC`).bind(...values).all<Row>();
  const approvals = await db().prepare("SELECT a.change_id AS changeId, a.decision, a.note, a.created_at AS createdAt, u.name AS approverName, u.role AS approverRole FROM change_approvals a JOIN users u ON u.id = a.approver_id ORDER BY a.created_at").all<Row>();
  return result.results.map((change) => ({ ...change, approvals: approvals.results.filter((approval) => approval.changeId === change.id) }));
}

async function createTicket(user: DemoUser, payload: Record<string, unknown>) {
  const title = str(payload.title, 120);
  const description = str(payload.description, 3000);
  const serviceId = str(payload.serviceId, 60);
  const impact = str(payload.impact, 20);
  const urgency = str(payload.urgency, 20);
  const allowedImpact = ["low", "medium", "high", "critical"];
  if (title.length < 5 || description.length < 15 || !serviceId || !allowedImpact.includes(impact) || !allowedImpact.includes(urgency)) return jsonError("Informe título, detalhes, serviço, impacto e urgência válidos.");
  const service = await db().prepare("SELECT id, title, category, request_type AS requestType, approval_rule AS approvalRule FROM service_catalog WHERE id = ? AND active = 1").bind(serviceId).first<Row>();
  if (!service) return jsonError("Serviço não encontrado.", 404);
  const assetId = str(payload.assetId, 80) || null;
  if (assetId) {
    const asset = await db().prepare("SELECT id, assignee_id AS assigneeId FROM assets WHERE id = ?").bind(assetId).first<Row>();
    if (!asset) return jsonError("Ativo não encontrado.", 404);
    if (user.role === "employee" && asset.assigneeId !== user.id) return jsonError("Você só pode vincular equipamentos sob sua responsabilidade.", 403);
  }
  const attachmentName = str(payload.attachmentName, 160) || null;
  const attachmentMime = str(payload.attachmentMime, 80) || null;
  const attachmentData = str(payload.attachmentData, 360_000) || null;
  if (attachmentData && (!attachmentName || !["image/png", "image/jpeg", "image/webp", "application/pdf", "text/plain"].includes(attachmentMime ?? ""))) return jsonError("O anexo precisa ser PNG, JPG, WebP, PDF ou TXT.");
  if (attachmentData && attachmentData.length > 330_000) return jsonError("O anexo excede o limite de 240 KB.");
  const priority = priorityFor(impact, urgency);
  const serviceFields = payload.serviceFields && typeof payload.serviceFields === "object" ? payload.serviceFields as Record<string, unknown> : {};
  const accessProfile = str(serviceFields.perfil, 240).toLocaleLowerCase("pt-BR");
  const requestedSoftware = str(serviceFields.software, 240).toLocaleLowerCase("pt-BR");
  const replacementReason = str(serviceFields.motivo, 240).toLocaleLowerCase("pt-BR");
  const approvedSoftware = ["microsoft 365", "google chrome", "zoom workplace", "adobe acrobat reader"];
  const requiresApproval = (service.approvalRule === "manager_for_privileged" && /admin|privileg|administrador/.test(accessProfile))
    || (service.approvalRule === "manager_for_nonstandard" && !approvedSoftware.some((software) => requestedSoftware.includes(software)))
    || (service.approvalRule === "manager_for_replacement" && /troca|substitui|reposição/.test(replacementReason));
  const initialStatus = service.approvalRule === "security_escalation" ? "escalated" : requiresApproval ? "awaiting_approval" : "open";
  const incidentPriority = service.approvalRule === "security_escalation" ? "P1" : priority;
  const policy = await db().prepare("SELECT response_minutes AS responseMinutes, resolution_minutes AS resolutionMinutes FROM sla_policies WHERE service_id = ? AND priority = ?").bind(serviceId, priority).first<{ responseMinutes: number; resolutionMinutes: number }>();
  const createdAt = nowIso();
  const ticketId = `CC-${String(new Date().getFullYear()).slice(-2)}-${String(Date.now()).slice(-4)}`;
  const teamId = service.category === "Rede" || service.category === "Segurança" ? "team-infra" : service.category === "Software" ? "team-apps" : "team-service";
  const slaPolicyPriority = incidentPriority;
  const activePolicy = slaPolicyPriority === priority ? policy : await db().prepare("SELECT response_minutes AS responseMinutes, resolution_minutes AS resolutionMinutes FROM sla_policies WHERE service_id = ? AND priority = ?").bind(serviceId, slaPolicyPriority).first<{ responseMinutes: number; resolutionMinutes: number }>();
  await db().prepare("INSERT INTO tickets (id, requester_id, assigned_team_id, service_id, category, title, description, impact, urgency, priority, status, area, asset_id, attachment_name, attachment_mime, attachment_data, response_due_at, resolution_due_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(ticketId, user.id, teamId, serviceId, String(service.category), title, description, impact, urgency, incidentPriority, initialStatus, user.department, assetId, attachmentName, attachmentMime, attachmentData, dueAt(createdAt, activePolicy?.responseMinutes ?? 240), dueAt(createdAt, activePolicy?.resolutionMinutes ?? 1440), createdAt, createdAt).run();
  const eventMessage = requiresApproval ? `Solicitação ${String(service.title)} enviada para aprovação da liderança.` : service.approvalRule === "security_escalation" ? `Incidente de segurança encaminhado imediatamente para Infraestrutura e Segurança.` : `Solicitação aberta em ${String(service.title)}.`;
  await ticketEvent(ticketId, user.id, requiresApproval ? "approval_requested" : service.approvalRule === "security_escalation" ? "security_escalated" : "created", eventMessage, null, initialStatus);
  await audit(user.id, "ticket.created", "ticket", ticketId, { serviceId, priority, assetId });
  if (assetId) await db().prepare("INSERT INTO asset_events (id, asset_id, actor_id, event_type, summary, detail, ticket_id, created_at) VALUES (?, ?, ?, 'incident', ?, ?, ?, ?)").bind(newId("asset_evt"), assetId, user.id, `Chamado ${ticketId} associado`, title, ticketId, createdAt).run();
  return Response.json({ id: ticketId, message: "Solicitação registrada.", priority: incidentPriority, status: initialStatus }, { status: 201 });
}

async function createAsset(user: DemoUser, payload: Record<string, unknown>) {
  const required = ["code", "type", "manufacturer", "model", "serialNumber", "department", "location", "purchaseDate", "imagePath"] as const;
  const values = Object.fromEntries(required.map((key) => [key, str(payload[key], key === "imagePath" ? 240 : 120)]));
  if (required.some((key) => !values[key])) return jsonError("Preencha os dados obrigatórios do ativo.");
  const id = newId("asset");
  const now = nowIso();
  try {
    await db().prepare("INSERT INTO assets (id, code, type, manufacturer, model, serial_number, status, assignee_id, department, location, purchase_date, warranty_until, image_path, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(id, values.code, values.type, values.manufacturer, values.model, values.serialNumber, str(payload.status, 30) || "active", str(payload.assigneeId, 80) || null, values.department, values.location, values.purchaseDate, str(payload.warrantyUntil, 40) || null, values.imagePath, str(payload.notes, 500), now, now).run();
  } catch { return jsonError("Código ou número de série já cadastrado.", 409); }
  await db().prepare("INSERT INTO asset_events (id, asset_id, actor_id, event_type, summary, detail, new_value, created_at) VALUES (?, ?, ?, 'created', ?, ?, ?, ?)").bind(newId("asset_evt"), id, user.id, `Ativo ${values.code} cadastrado`, "Cadastro inicial no inventário.", str(payload.status, 30) || "active", now).run();
  await audit(user.id, "asset.created", "asset", id, { code: values.code });
  return Response.json({ id, code: values.code }, { status: 201 });
}

async function route(request: Request) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
  const method = request.method.toUpperCase();
  await ensureDemoSeed();

  if (path[0] === "session" && method === "GET") {
    const user = await currentUser(request);
    return Response.json({ user, roleLabel: user ? roleLabel(user.role) : null });
  }
  if (path[0] === "auth" && path[1] === "login" && method === "POST") {
    const payload = await body(request);
    if (!payload) return jsonError("Formato de acesso inválido.");
    const email = str(payload.email, 160);
    const password = str(payload.password, 200);
    if (!email || !password) return jsonError("Informe e-mail e senha.");
    const result = await signIn(email, password, request);
    if (!result.ok) return jsonError(result.locked ? "Muitas tentativas. Aguarde 15 minutos e tente novamente." : "E-mail ou senha não conferem.", result.locked ? 429 : 401);
    return Response.json({ user: result.user }, { headers: { "Set-Cookie": setSessionCookie(result.token, url.protocol === "https:") } });
  }
  if (path[0] === "auth" && path[1] === "logout" && method === "POST") {
    await logout(request);
    return Response.json({ ok: true }, { headers: { "Set-Cookie": clearSessionCookie(url.protocol === "https:") } });
  }

  const user = await currentUser(request);
  if (!user) return jsonError("Entre para continuar.", 401);
  if (method !== "GET" && !validOrigin(request)) return jsonError("Origem inválida.", 403);

  if (path[0] === "directory" && method === "GET") {
    if (!allowed(user, staffRoles)) return jsonError("Diretório restrito à equipe de suporte.", 403);
    const [users, teams] = await Promise.all([
      db().prepare("SELECT id, name, job_title AS jobTitle, department, role, team_id AS teamId FROM users WHERE active = 1 ORDER BY name").all<Row>(),
      db().prepare("SELECT id, name, specialty, color FROM teams ORDER BY name").all<Row>(),
    ]);
    return Response.json({ users: users.results, teams: teams.results });
  }

  if (path[0] === "dashboard" && method === "GET") return Response.json(await dashboard(user));
  if (path[0] === "catalog" && method === "GET") {
    const rows = await db().prepare("SELECT id, title, category, description, request_type AS requestType, fields_json AS fieldsJson, approval_rule AS approvalRule, icon FROM service_catalog WHERE active = 1 ORDER BY category, title").all<Row>();
    return Response.json({ services: rows.results.map((row) => ({ ...row, fields: JSON.parse(String(row.fieldsJson ?? "[]")) })) });
  }

  if (path[0] === "tickets" && path.length === 1 && method === "GET") return Response.json({ tickets: await ticketList(user, url) });
  if (path[0] === "tickets" && path.length === 1 && method === "POST") {
    const payload = await body(request);
    if (!payload) return jsonError("Conteúdo inválido.");
    return createTicket(user, payload);
  }
  if (path[0] === "tickets" && path[1] && path[2] === "attachment" && method === "GET") {
    const ticket = await db().prepare("SELECT requester_id AS requesterId, attachment_name AS name, attachment_mime AS mime, attachment_data AS data FROM tickets WHERE id = ?").bind(path[1]).first<Row>();
    if (!ticket) return jsonError("Chamado não encontrado.", 404);
    if (user.role === "employee" && ticket.requesterId !== user.id) return jsonError("Acesso negado.", 403);
    if (!ticket.data) return jsonError("Este chamado não possui anexo.", 404);
    return Response.json({ name: ticket.name, mime: ticket.mime, data: ticket.data });
  }
  if (path[0] === "tickets" && path[1] && path.length === 2 && method === "GET") {
    const ticket = await ticketRow(path[1]);
    if (!ticket) return jsonError("Chamado não encontrado.", 404);
    if (user.role === "employee" && ticket.requesterId !== user.id) return jsonError("Acesso negado.", 403);
    const [events, comments] = await Promise.all([
      db().prepare("SELECT e.id, e.event_type AS eventType, e.message, e.old_value AS oldValue, e.new_value AS newValue, e.created_at AS createdAt, u.name AS actorName, u.role AS actorRole FROM ticket_events e JOIN users u ON u.id = e.actor_id WHERE e.ticket_id = ? ORDER BY e.created_at DESC").bind(path[1]).all<Row>(),
      db().prepare("SELECT c.id, c.message, c.internal, c.created_at AS createdAt, u.name AS authorName, u.role AS authorRole FROM ticket_comments c JOIN users u ON u.id = c.author_id WHERE c.ticket_id = ? ORDER BY c.created_at DESC").bind(path[1]).all<Row>(),
    ]);
    return Response.json({ ticket, events: events.results, comments: comments.results.filter((comment) => user.role !== "employee" || Number(comment.internal) === 0) });
  }
  if (path[0] === "tickets" && path[1] && path[2] === "comments" && method === "POST") {
    const payload = await body(request);
    const message = str(payload?.message, 1500);
    const internal = payload?.internal === true && allowed(user, staffRoles);
    if (message.length < 2) return jsonError("Escreva uma atualização antes de enviar.");
    const ticket = await ticketRow(path[1]);
    if (!ticket) return jsonError("Chamado não encontrado.", 404);
    if (user.role === "employee" && ticket.requesterId !== user.id) return jsonError("Acesso negado.", 403);
    await db().prepare("INSERT INTO ticket_comments (id, ticket_id, author_id, message, internal, created_at) VALUES (?, ?, ?, ?, ?, ?)").bind(newId("comment"), path[1], user.id, message, internal ? 1 : 0, nowIso()).run();
    await ticketEvent(path[1], user.id, internal ? "internal_note" : "comment", internal ? "Nota interna adicionada." : "Atualização adicionada ao chamado.");
    await audit(user.id, internal ? "ticket.internal_note" : "ticket.comment", "ticket", path[1]);
    return Response.json({ ok: true }, { status: 201 });
  }
  if (path[0] === "tickets" && path[1] && path.length === 2 && method === "PATCH") {
    const payload = await body(request);
    if (!payload) return jsonError("Conteúdo inválido.");
    const ticket = await ticketRow(path[1]);
    if (!ticket) return jsonError("Chamado não encontrado.", 404);
    const action = str(payload.action, 30);
    const now = nowIso();

    if (action === "approve_request" || action === "reject_request") {
      if (!allowed(user, managementRoles)) return jsonError("Somente gestor ou administrador pode decidir solicitações do catálogo.", 403);
      if (ticket.status !== "awaiting_approval") return jsonError("Esta solicitação não aguarda aprovação.", 409);
      if (ticket.requesterId === user.id) return jsonError("Quem solicita não pode aprovar a própria solicitação.", 403);
      const reason = str(payload.reason, 500);
      if (reason.length < 5) return jsonError("Registre uma justificativa para a decisão.");
      const approved = action === "approve_request";
      const nextStatus = approved ? "open" : "rejected";
      await db().prepare("UPDATE tickets SET status = ?, updated_at = ? WHERE id = ?").bind(nextStatus, now, path[1]).run();
      await ticketEvent(path[1], user.id, approved ? "request_approved" : "request_rejected", `${approved ? "Solicitação aprovada" : "Solicitação rejeitada"}. Justificativa: ${reason}`, String(ticket.status), nextStatus);
      await audit(user.id, approved ? "ticket.request_approved" : "ticket.request_rejected", "ticket", path[1], { reason });
      return Response.json({ ok: true, status: nextStatus });
    }

    if (action === "close" || action === "reopen") {
      if (user.role === "employee" && ticket.requesterId !== user.id) return jsonError("Acesso negado.", 403);
      if (action === "close") {
        if (ticket.status !== "resolved") return jsonError("Somente chamados resolvidos podem ser encerrados.", 409);
        if (user.role === "employee" || allowed(user, managementRoles)) {
          await db().prepare("UPDATE tickets SET status = 'closed', closed_at = ?, updated_at = ? WHERE id = ?").bind(now, now, path[1]).run();
          await ticketEvent(path[1], user.id, "closed", "Chamado encerrado após confirmação da resolução.", "resolved", "closed");
          await audit(user.id, "ticket.closed", "ticket", path[1]);
          return Response.json({ ok: true, status: "closed" });
        }
      }
      if (action === "reopen") {
        if (user.role === "employee" && !["resolved", "closed"].includes(String(ticket.status))) return jsonError("Este chamado ainda não pode ser reaberto.", 409);
        const age = Date.now() - new Date(String(ticket.resolvedAt ?? ticket.closedAt ?? ticket.updatedAt)).getTime();
        if (user.role === "employee" && age > 7 * 24 * 60 * 60 * 1000) return jsonError("O prazo de reabertura pelo colaborador é de 7 dias.", 409);
        if (user.role === "employee" || allowed(user, [...staffRoles])) {
          await db().prepare("UPDATE tickets SET status = 'open', resolved_at = NULL, closed_at = NULL, updated_at = ? WHERE id = ?").bind(now, path[1]).run();
          await ticketEvent(path[1], user.id, "reopened", "Chamado reaberto para nova análise.", String(ticket.status), "open");
          await audit(user.id, "ticket.reopened", "ticket", path[1]);
          return Response.json({ ok: true, status: "open" });
        }
      }
      return jsonError("Perfil sem permissão para esta ação.", 403);
    }

    if (!allowed(user, staffRoles)) return jsonError("Somente a equipe de suporte pode atualizar este chamado.", 403);
    if (action === "assign") {
      const assigneeId = str(payload.assignedUserId, 80);
      const teamId = str(payload.assignedTeamId, 80);
      const reason = str(payload.reason, 300);
      if (!reason) return jsonError("Informe o motivo do encaminhamento.");
      const assignee = await db().prepare("SELECT id, name, role FROM users WHERE id = ? AND active = 1").bind(assigneeId).first<Row>();
      const team = await db().prepare("SELECT id, name FROM teams WHERE id = ?").bind(teamId).first<Row>();
      if (!assignee || !["technician", "admin"].includes(String(assignee.role)) || !team) return jsonError("Técnico ou equipe não encontrados.");
      await db().prepare("UPDATE tickets SET assigned_user_id = ?, assigned_team_id = ?, status = CASE WHEN status IN ('open','triage') THEN 'assigned' ELSE status END, first_response_at = COALESCE(first_response_at, ?), updated_at = ? WHERE id = ?").bind(assigneeId, teamId, now, now, path[1]).run();
      await ticketEvent(path[1], user.id, "assigned", `Encaminhado para ${assignee.name} · ${team.name}. Motivo: ${reason}`, String(ticket.assignedUserId ?? "sem responsável"), assigneeId);
      await audit(user.id, "ticket.assigned", "ticket", path[1], { assignedUserId: assigneeId, assignedTeamId: teamId, reason });
      return Response.json({ ok: true, status: ticket.status === "open" || ticket.status === "triage" ? "assigned" : ticket.status });
    }
    if (action === "escalate") {
      const reason = str(payload.reason, 500);
      if (reason.length < 8) return jsonError("Descreva o motivo do escalonamento.");
      const teamId = str(payload.assignedTeamId, 80) || (ticket.category === "Software" ? "team-apps" : "team-infra");
      const team = await db().prepare("SELECT name FROM teams WHERE id = ?").bind(teamId).first<{ name: string }>();
      if (!team) return jsonError("Equipe de destino não encontrada.");
      await db().prepare("UPDATE tickets SET status = 'escalated', assigned_team_id = ?, updated_at = ? WHERE id = ?").bind(teamId, now, path[1]).run();
      await ticketEvent(path[1], user.id, "escalated", `Escalonado para ${team.name}. Motivo: ${reason}`, String(ticket.status), "escalated");
      await audit(user.id, "ticket.escalated", "ticket", path[1], { teamId, reason });
      return Response.json({ ok: true, status: "escalated" });
    }
    if (action === "resolve") {
      const result = str(payload.result, 1000);
      if (result.length < 12) return jsonError("Registre o procedimento executado e o resultado.");
      if (!["open", "triage", "assigned", "in_progress", "waiting_user", "escalated"].includes(String(ticket.status))) return jsonError("O estado atual não pode ser resolvido.", 409);
      await db().prepare("UPDATE tickets SET status = 'resolved', resolved_at = ?, updated_at = ?, first_response_at = COALESCE(first_response_at, ?) WHERE id = ?").bind(now, now, now, path[1]).run();
      await db().prepare("INSERT INTO ticket_comments (id, ticket_id, author_id, message, internal, created_at) VALUES (?, ?, ?, ?, 0, ?)").bind(newId("comment"), path[1], user.id, `Resolução: ${result}`, now).run();
      await ticketEvent(path[1], user.id, "resolved", `Resolução registrada: ${result}`, String(ticket.status), "resolved");
      await audit(user.id, "ticket.resolved", "ticket", path[1], { result });
      return Response.json({ ok: true, status: "resolved" });
    }
    if (action === "status") {
      const next = str(payload.status, 30);
      const transitions: Record<string, string[]> = {
        open: ["triage", "assigned", "cancelled"], triage: ["assigned", "in_progress", "cancelled"],
        assigned: ["in_progress", "waiting_user", "escalated", "cancelled"], in_progress: ["waiting_user", "escalated"],
        waiting_user: ["in_progress", "cancelled"], escalated: ["assigned", "in_progress", "waiting_user"],
      };
      if (!transitions[String(ticket.status)]?.includes(next)) return jsonError("Transição de estado não permitida.", 409);
      await db().prepare("UPDATE tickets SET status = ?, updated_at = ?, first_response_at = COALESCE(first_response_at, ?) WHERE id = ?").bind(next, now, now, path[1]).run();
      await ticketEvent(path[1], user.id, "status_changed", `Estado alterado para ${next}.`, String(ticket.status), next);
      await audit(user.id, "ticket.status_changed", "ticket", path[1], { from: ticket.status, to: next });
      return Response.json({ ok: true, status: next });
    }
    if (action === "priority") {
      if (!allowed(user, managementRoles)) return jsonError("Apenas gestor ou administrador pode alterar a prioridade.", 403);
      const next = str(payload.priority, 2);
      const reason = str(payload.reason, 300);
      if (!["P1", "P2", "P3", "P4"].includes(next) || reason.length < 8) return jsonError("Informe prioridade válida e justificativa.");
      await db().prepare("UPDATE tickets SET priority = ?, updated_at = ? WHERE id = ?").bind(next, now, path[1]).run();
      await ticketEvent(path[1], user.id, "priority_changed", `Prioridade alterada para ${next}. Motivo: ${reason}`, String(ticket.priority), next);
      await audit(user.id, "ticket.priority_changed", "ticket", path[1], { from: ticket.priority, to: next, reason });
      return Response.json({ ok: true, priority: next });
    }
    return jsonError("Ação desconhecida.");
  }

  if (path[0] === "assets" && path.length === 1 && method === "GET") return Response.json({ assets: await listAssets(user, url) });
  if (path[0] === "assets" && path.length === 1 && method === "POST") {
    if (!allowed(user, ["admin"])) return jsonError("Somente administradores cadastram ativos.", 403);
    const payload = await body(request);
    if (!payload) return jsonError("Conteúdo inválido.");
    return createAsset(user, payload);
  }
  if (path[0] === "assets" && path[1] && path.length === 2 && method === "GET") {
    const asset = await db().prepare("SELECT a.id, a.code, a.type, a.manufacturer, a.model, a.serial_number AS serialNumber, a.status, a.assignee_id AS assigneeId, u.name AS assigneeName, a.department, a.location, a.purchase_date AS purchaseDate, a.warranty_until AS warrantyUntil, a.image_path AS imagePath, a.notes, a.created_at AS createdAt, a.updated_at AS updatedAt FROM assets a LEFT JOIN users u ON u.id = a.assignee_id WHERE a.id = ?").bind(path[1]).first<Row>();
    if (!asset) return jsonError("Ativo não encontrado.", 404);
    if (user.role === "employee" && asset.assigneeId !== user.id) return jsonError("Acesso negado.", 403);
    const [events, incidents] = await Promise.all([
      db().prepare("SELECT e.id, e.event_type AS eventType, e.summary, e.detail, e.previous_value AS previousValue, e.new_value AS newValue, e.created_at AS createdAt, u.name AS actorName FROM asset_events e LEFT JOIN users u ON u.id = e.actor_id WHERE e.asset_id = ? ORDER BY e.created_at DESC").bind(path[1]).all<Row>(),
      db().prepare("SELECT t.id, t.title, t.status, t.priority, t.category, t.created_at AS createdAt, t.resolved_at AS resolvedAt FROM tickets t WHERE t.asset_id = ? ORDER BY t.created_at DESC LIMIT 30").bind(path[1]).all<Row>(),
    ]);
    return Response.json({ asset, events: events.results, incidents: incidents.results });
  }
  if (path[0] === "assets" && path[1] && path.length === 2 && method === "PATCH") {
    if (!allowed(user, ["admin"])) return jsonError("Somente administradores podem editar ativos.", 403);
    const payload = await body(request);
    const asset = await db().prepare("SELECT * FROM assets WHERE id = ?").bind(path[1]).first<Row>();
    if (!asset) return jsonError("Ativo não encontrado.", 404);
    const map: Record<string, string> = { status: "status", assigneeId: "assignee_id", department: "department", location: "location", notes: "notes" };
    const updates = Object.entries(map).filter(([key]) => payload?.[key] !== undefined).map(([key, column]) => [column, str(payload?.[key], 500)] as const);
    if (!updates.length) return jsonError("Nenhuma alteração foi informada.");
    const reason = str(payload?.reason, 300);
    if (!reason) return jsonError("Informe o motivo da movimentação.");
    const setSql = updates.map(([column]) => `${column} = ?`).join(", ");
    const values = updates.map(([, value]) => value || null);
    await db().prepare(`UPDATE assets SET ${setSql}, updated_at = ? WHERE id = ?`).bind(...values, nowIso(), path[1]).run();
    const changed = Object.fromEntries(updates);
    await db().prepare("INSERT INTO asset_events (id, asset_id, actor_id, event_type, summary, detail, previous_value, new_value, created_at) VALUES (?, ?, ?, 'movement', ?, ?, ?, ?, ?)").bind(newId("asset_evt"), path[1], user.id, `Movimentação registrada: ${String(asset.code)}`, reason, JSON.stringify({ department: asset.department, assigneeId: asset.assignee_id, status: asset.status }), JSON.stringify(changed), nowIso()).run();
    await audit(user.id, "asset.updated", "asset", path[1], { reason, changes: changed });
    return Response.json({ ok: true });
  }

  if (path[0] === "knowledge" && method === "GET") {
    if (path[1]) {
      const article = await db().prepare("SELECT id, slug, title, excerpt, content, category, image_path AS imagePath, tags_json AS tagsJson, estimated_minutes AS estimatedMinutes, view_count AS viewCount, updated_at AS updatedAt FROM knowledge_articles WHERE slug = ? AND published = 1").bind(path[1]).first<Row>();
      if (!article) return jsonError("Artigo não encontrado.", 404);
      await db().prepare("UPDATE knowledge_articles SET view_count = view_count + 1 WHERE id = ?").bind(article.id).run();
      return Response.json({ article: { ...article, tags: JSON.parse(String(article.tagsJson ?? "[]")) } });
    }
    const q = url.searchParams.get("q")?.trim().slice(0, 100);
    const category = url.searchParams.get("category")?.trim();
    const where = ["published = 1"];
    const values: unknown[] = [];
    if (q) { where.push("(title LIKE ? OR excerpt LIKE ? OR content LIKE ?)"); values.push(`%${q}%`, `%${q}%`, `%${q}%`); }
    if (category) { where.push("category = ?"); values.push(category); }
    const rows = await db().prepare(`SELECT id, slug, title, excerpt, category, image_path AS imagePath, tags_json AS tagsJson, estimated_minutes AS estimatedMinutes, view_count AS viewCount, updated_at AS updatedAt FROM knowledge_articles WHERE ${where.join(" AND ")} ORDER BY view_count DESC, title`).bind(...values).all<Row>();
    return Response.json({ articles: rows.results.map((article) => ({ ...article, tags: JSON.parse(String(article.tagsJson ?? "[]")) })), categories: ["Acesso e segurança", "Rede e conectividade", "Equipamentos", "Segurança", "Software"] });
  }

  if (path[0] === "changes" && path.length === 1 && method === "GET") return Response.json({ changes: await getChanges(user) });
  if (path[0] === "changes" && path.length === 1 && method === "POST") {
    if (!allowed(user, staffRoles)) return jsonError("Somente a equipe técnica pode solicitar mudanças.", 403);
    const payload = await body(request);
    const title = str(payload?.title, 140); const description = str(payload?.description, 1800); const justification = str(payload?.justification, 900);
    const risk = str(payload?.risk, 20); const impact = str(payload?.impact, 500); const systems = str(payload?.affectedSystems, 500); const rollback = str(payload?.rollbackPlan, 800);
    const start = str(payload?.windowStart, 40); const end = str(payload?.windowEnd, 40);
    if (title.length < 5 || description.length < 20 || justification.length < 12 || impact.length < 8 || systems.length < 3 || rollback.length < 12 || !["low", "medium", "high"].includes(risk)) return jsonError("Complete o objetivo, a justificativa, o impacto, a janela e o plano de reversão.");
    if (!start || !end || new Date(start).getTime() >= new Date(end).getTime() || Number.isNaN(new Date(start).getTime())) return jsonError("A janela planejada precisa ter início e fim válidos.");
    const id = newId("change"); const code = `CHG-${String(Date.now()).slice(-4)}`; const now = nowIso();
    await db().prepare("INSERT INTO changes (id, code, title, change_type, description, justification, risk, impact, affected_systems, rollback_plan, window_start, window_end, status, creator_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'awaiting_approval', ?, ?, ?)").bind(id, code, title, str(payload?.changeType, 40) || "Normal", description, justification, risk, impact, systems, rollback, new Date(start).toISOString(), new Date(end).toISOString(), user.id, now, now).run();
    await audit(user.id, "change.created", "change", id, { code, risk, windowStart: start, windowEnd: end });
    return Response.json({ id, code, status: "awaiting_approval" }, { status: 201 });
  }
  if (path[0] === "changes" && path[1] && path[2] === "approval" && method === "POST") {
    if (!allowed(user, managementRoles)) return jsonError("Somente gestor ou administrador pode aprovar mudanças.", 403);
    const payload = await body(request); const decision = str(payload?.decision, 20); const note = str(payload?.note, 600);
    if (!["approved", "rejected"].includes(decision) || note.length < 5) return jsonError("Informe a decisão e a justificativa da aprovação.");
    const change = await db().prepare("SELECT id, code, creator_id AS creatorId, risk, status FROM changes WHERE id = ?").bind(path[1]).first<Row>();
    if (!change) return jsonError("Mudança não encontrada.", 404);
    if (change.creatorId === user.id) return jsonError("Quem solicita não pode aprovar a própria mudança.", 403);
    if (change.status !== "awaiting_approval") return jsonError("Esta mudança não está aguardando aprovação.", 409);
    const duplicate = await db().prepare("SELECT id FROM change_approvals WHERE change_id = ? AND approver_id = ?").bind(path[1], user.id).first();
    if (duplicate) return jsonError("Você já registrou uma decisão nesta mudança.", 409);
    const createdAt = nowIso();
    await db().prepare("INSERT INTO change_approvals (id, change_id, approver_id, decision, note, created_at) VALUES (?, ?, ?, ?, ?, ?)").bind(newId("approval"), path[1], user.id, decision, note, createdAt).run();
    let nextStatus = String(change.status);
    if (decision === "rejected") nextStatus = "rejected";
    else if (change.risk !== "high") nextStatus = "approved";
    else {
      const approvals = await db().prepare("SELECT u.role FROM change_approvals a JOIN users u ON u.id = a.approver_id WHERE a.change_id = ? AND a.decision = 'approved'").bind(path[1]).all<{ role: string }>();
      if (approvals.results.some((row) => row.role === "manager") && approvals.results.some((row) => row.role === "admin")) nextStatus = "approved";
    }
    await db().prepare("UPDATE changes SET status = ?, updated_at = ? WHERE id = ?").bind(nextStatus, createdAt, path[1]).run();
    await audit(user.id, `change.${decision}`, "change", path[1], { note, status: nextStatus });
    return Response.json({ ok: true, status: nextStatus, waitingForSecondApproval: change.risk === "high" && decision === "approved" && nextStatus !== "approved" });
  }
  if (path[0] === "changes" && path[1] && path[2] === "execution" && method === "POST") {
    if (!allowed(user, staffRoles)) return jsonError("Perfil sem permissão para registrar execução.", 403);
    const payload = await body(request); const status = str(payload?.status, 30); const result = str(payload?.result, 1000);
    const change = await db().prepare("SELECT status, code FROM changes WHERE id = ?").bind(path[1]).first<Row>();
    if (!change) return jsonError("Mudança não encontrada.", 404);
    if (!allowed(user, managementRoles) && change.status !== "approved" && change.status !== "scheduled" && change.status !== "implementing") return jsonError("A mudança precisa estar aprovada antes da execução.", 409);
    if (!["scheduled", "implementing", "completed", "rolled_back"].includes(status)) return jsonError("Estado de execução inválido.");
    if (["completed", "rolled_back"].includes(status) && result.length < 12) return jsonError("Registre o resultado antes de encerrar a execução.");
    await db().prepare("UPDATE changes SET status = ?, result = COALESCE(?, result), updated_at = ? WHERE id = ?").bind(status, result || null, nowIso(), path[1]).run();
    await audit(user.id, `change.${status}`, "change", path[1], { result });
    return Response.json({ ok: true, status });
  }

  if (path[0] === "metrics" && method === "GET") {
    if (!allowed(user, managementRoles)) return jsonError("Indicadores de equipe são restritos a gestores e administradores.", 403);
    const clauses = ["1=1"]; const args: unknown[] = [];
    const from = url.searchParams.get("from"); const to = url.searchParams.get("to"); const department = url.searchParams.get("department");
    if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) { clauses.push("created_at >= ?"); args.push(`${from}T00:00:00.000Z`); }
    if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) { clauses.push("created_at <= ?"); args.push(`${to}T23:59:59.999Z`); }
    if (department && department !== "all") { clauses.push("area = ?"); args.push(department); }
    const rows = await db().prepare(`SELECT id, category, priority, status, area, asset_id AS assetId, created_at AS createdAt, resolved_at AS resolvedAt, response_due_at AS responseDueAt, resolution_due_at AS resolutionDueAt FROM tickets WHERE ${clauses.join(" AND ")} ORDER BY created_at`).bind(...args).all<Row>();
    const tickets = rows.results;
    const group = (key: string) => Object.entries(tickets.reduce<Record<string, number>>((acc, ticket) => { const value = String(ticket[key] ?? "Sem categoria"); acc[value] = (acc[value] ?? 0) + 1; return acc; }, {})).map(([name, value]) => ({ name, value }));
    const resolved = tickets.filter((ticket) => ticket.resolvedAt);
    const avgHours = resolved.length ? resolved.reduce((sum, ticket) => sum + (new Date(String(ticket.resolvedAt)).getTime() - new Date(String(ticket.createdAt)).getTime()) / 3_600_000, 0) / resolved.length : 0;
    const pastDue = tickets.filter((ticket) => new Date(String(ticket.resolutionDueAt)).getTime() < (ticket.resolvedAt ? new Date(String(ticket.resolvedAt)).getTime() : Date.now()));
    const byAsset = Object.entries(tickets.filter((ticket) => ticket.assetId).reduce<Record<string, number>>((acc, ticket) => { const id = String(ticket.assetId); acc[id] = (acc[id] ?? 0) + 1; return acc; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const assetNames = byAsset.length ? await db().prepare(`SELECT id, code, model, image_path AS imagePath FROM assets WHERE id IN (${byAsset.map(() => "?").join(",")})`).bind(...byAsset.map(([id]) => id)).all<Row>() : { results: [] as Row[] };
    const recurring = byAsset.map(([id, value]) => ({ ...assetNames.results.find((asset) => asset.id === id), value }));
    const days: Record<string, number> = {};
    for (const ticket of tickets) { const key = String(ticket.createdAt).slice(0, 10); days[key] = (days[key] ?? 0) + 1; }
    return Response.json({ total: tickets.length, resolved: resolved.length, overdue: pastDue.length, slaCompliance: tickets.length ? Math.round(((tickets.length - pastDue.length) / tickets.length) * 100) : 100, averageResolutionHours: Math.round(avgHours * 10) / 10, byCategory: group("category"), byDepartment: group("area"), byPriority: group("priority"), byStatus: group("status"), trend: Object.entries(days).map(([date, value]) => ({ date, value })), recurringAssets: recurring, filters: { from, to, department: department ?? "all" } });
  }

  if (path[0] === "admin" && method === "GET") {
    if (!allowed(user, ["admin"])) return jsonError("Somente administradores acessam configurações e trilha completa.", 403);
    const [users, teams, services, policies, logs] = await Promise.all([
      db().prepare("SELECT id, email, name, job_title AS jobTitle, department, role, team_id AS teamId, active FROM users ORDER BY name").all<Row>(),
      db().prepare("SELECT id, name, specialty FROM teams ORDER BY name").all<Row>(),
      db().prepare("SELECT id, title, category FROM service_catalog WHERE active = 1 ORDER BY title").all<Row>(),
      db().prepare("SELECT p.id, p.service_id AS serviceId, s.title AS serviceTitle, p.priority, p.response_minutes AS responseMinutes, p.resolution_minutes AS resolutionMinutes FROM sla_policies p JOIN service_catalog s ON s.id = p.service_id ORDER BY s.title, p.priority").all<Row>(),
      db().prepare("SELECT a.id, a.action, a.entity_type AS entityType, a.entity_id AS entityId, a.detail_json AS detailJson, a.created_at AS createdAt, u.name AS actorName FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_id ORDER BY a.created_at DESC LIMIT 100").all<Row>(),
    ]);
    return Response.json({ users: users.results, teams: teams.results, services: services.results, policies: policies.results, audit: logs.results.map((item) => ({ ...item, detail: JSON.parse(String(item.detailJson ?? "{}")) })) });
  }
  if (path[0] === "admin" && path[1] === "sla" && path[2] && method === "PATCH") {
    if (!allowed(user, ["admin"])) return jsonError("Somente administradores podem configurar SLAs.", 403);
    const payload = await body(request);
    const response = positiveInt(payload?.responseMinutes, -1, 10080);
    const resolution = positiveInt(payload?.resolutionMinutes, -1, 43200);
    if (response < 15 || resolution < 60 || resolution < response) return jsonError("Use resposta de 15 a 10.080 minutos e resolução de 60 a 43.200 minutos, maior ou igual à resposta.");
    const policy = await db().prepare("SELECT id, response_minutes AS responseMinutes, resolution_minutes AS resolutionMinutes FROM sla_policies WHERE id = ?").bind(path[2]).first<Row>();
    if (!policy) return jsonError("Regra de SLA não encontrada.", 404);
    await db().prepare("UPDATE sla_policies SET response_minutes = ?, resolution_minutes = ? WHERE id = ?").bind(response, resolution, path[2]).run();
    await audit(user.id, "sla.updated", "sla_policy", path[2], { from: policy, responseMinutes: response, resolutionMinutes: resolution });
    return Response.json({ ok: true });
  }
  if (path[0] === "admin" && path[1] === "users" && path[2] && method === "PATCH") {
    if (!allowed(user, ["admin"])) return jsonError("Somente administradores podem gerir perfis.", 403);
    if (path[2] === user.id) return jsonError("Não é possível alterar o próprio acesso por este painel.", 409);
    const payload = await body(request);
    const role = str(payload?.role, 20);
    if (!rolesAll.includes(role as Role)) return jsonError("Perfil inválido.");
    const active = payload?.active === false ? 0 : 1;
    const teamId = str(payload?.teamId, 80) || null;
    await db().prepare("UPDATE users SET role = ?, active = ?, team_id = ? WHERE id = ?").bind(role, active, teamId, path[2]).run();
    await db().prepare("DELETE FROM sessions WHERE user_id = ?").bind(path[2]).run();
    await audit(user.id, "user.access_updated", "user", path[2], { role, active, teamId });
    return Response.json({ ok: true });
  }

  return jsonError("Rota não encontrada.", 404);
}

export async function GET(request: Request) { try { return await route(request); } catch (error) { console.error("Contracampo API GET", error); return jsonError("Não foi possível carregar os dados. Tente novamente.", 500); } }
export async function POST(request: Request) { try { return await route(request); } catch (error) { console.error("Contracampo API POST", error); return jsonError("Não foi possível salvar. Verifique os dados e tente novamente.", 500); } }
export async function PATCH(request: Request) { try { return await route(request); } catch (error) { console.error("Contracampo API PATCH", error); return jsonError("Não foi possível atualizar. Tente novamente.", 500); } }
