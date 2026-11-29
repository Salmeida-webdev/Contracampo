import { useState, type ReactNode } from "react";
import { CheckCircle2, CircleAlert, Clock3, CircleHelp } from "lucide-react";

// Assets are local static files served by Workers; Next image optimization is unavailable in this runtime.
/* eslint-disable @next/next/no-img-element */

export type Role = "employee" | "technician" | "manager" | "admin";
export type DemoUser = { id: string; name: string; email: string; jobTitle: string; department: string; role: Role; teamId: string | null; avatarColor?: string };
export type Service = { id: string; title: string; category: string; description: string; requestType: string; fields: string[]; fieldsJson?: string; approvalRule: string; icon: string };
export type Ticket = { id: string; requesterId: string; assignedUserId?: string | null; assignedTeamId?: string | null; serviceId: string; category: string; title: string; description: string; impact: string; urgency: string; priority: string; status: string; area: string; assetId?: string | null; assetCode?: string | null; assetModel?: string | null; attachmentName?: string | null; responseDueAt: string; resolutionDueAt: string; firstResponseAt?: string | null; resolvedAt?: string | null; closedAt?: string | null; createdAt: string; updatedAt: string; requesterName?: string; requesterDepartment?: string; assigneeName?: string | null; teamName?: string | null };
export type Asset = { id: string; code: string; type: string; manufacturer: string; model: string; serialNumber: string; status: string; assigneeId?: string | null; assigneeName?: string | null; department: string; location: string; purchaseDate: string; warrantyUntil?: string | null; imagePath: string; notes: string; updatedAt?: string; incidentCount?: number };
export type Team = { id: string; name: string; specialty: string; color?: string };
export type Change = { id: string; code: string; title: string; changeType: string; description: string; justification: string; risk: string; impact: string; affectedSystems: string; rollbackPlan: string; windowStart: string; windowEnd: string; status: string; creatorId: string; creatorName: string; result?: string | null; createdAt: string; approvals: { decision: string; note: string; approverName: string; approverRole: Role }[] };
export type Article = { id: string; slug: string; title: string; excerpt: string; content?: string; category: string; imagePath: string; tags: string[]; estimatedMinutes: number; viewCount: number };

export const roleNames: Record<Role, string> = { employee: "Colaborador", technician: "Técnico", manager: "Gestor", admin: "Administrador" };
export const statusNames: Record<string, string> = { open: "Aberto", triage: "Triagem", assigned: "Atribuído", in_progress: "Em andamento", waiting_user: "Aguardando pessoa", escalated: "Escalonado", resolved: "Resolvido", closed: "Encerrado", cancelled: "Cancelado", awaiting_approval: "Aguardando aprovação", approved: "Aprovada", rejected: "Rejeitada", scheduled: "Programada", implementing: "Em execução", completed: "Concluída", rolled_back: "Revertida", active: "Em uso", maintenance: "Em manutenção", loaned: "Emprestado", retired: "Baixado" };
export const priorityNames: Record<string, string> = { P1: "Crítica", P2: "Alta", P3: "Normal", P4: "Baixa" };

export function formatDate(value?: string | null, options: Intl.DateTimeFormatOptions = { day: "2-digit", month: "short" }) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("pt-BR", options).format(date);
}

export function formatDateTime(value?: string | null) {
  return formatDate(value, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function initials(name: string) {
  return name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}

export function StatusBadge({ status }: { status: string }) {
  const tone = ["resolved", "closed", "completed", "approved", "active"].includes(status) ? "success" : ["open", "triage", "waiting_user", "awaiting_approval", "maintenance"].includes(status) ? "warning" : ["escalated", "rejected", "cancelled", "rolled_back"].includes(status) ? "danger" : "neutral";
  return <span className={`status-badge ${tone}`}><span aria-hidden="true" className="status-dot" />{statusNames[status] ?? status.replaceAll("_", " ")}</span>;
}

export function PriorityBadge({ priority }: { priority: string }) {
  return <span className={`priority-badge ${priority.toLowerCase()}`}><CircleAlert size={13} aria-hidden="true" />{priority}</span>;
}

export function Avatar({ name, color }: { name: string; color?: string }) {
  return <span className="avatar" style={{ backgroundColor: color ?? "#D9FF36" }} aria-label={name}>{initials(name)}</span>;
}

export function BrandMark({ compact = false, light = false }: { compact?: boolean; light?: boolean }) {
  return <div className={`brand-lockup ${compact ? "compact" : ""} ${light ? "light" : ""}`}>
    <span className="brand-emblem" aria-hidden="true"><img className="brand-symbol-image" src="/assets/contracampo-emblem.png" alt="" /></span>
    {!compact && <span className="brand-name">CONTRA<br /><em>CAMPO</em></span>}
  </div>;
}

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`panel ${className}`}>{children}</section>;
}

export function SectionHeading({ eyebrow, title, description, action }: { eyebrow?: string; title: string; description?: string; action?: ReactNode }) {
  return <div className="section-heading"><div>{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h2>{title}</h2>{description && <p className="section-description">{description}</p>}</div>{action}</div>;
}

export function EmptyState({ title, text, icon }: { title: string; text: string; icon?: ReactNode }) {
  return <div className="empty-state">{icon ?? <CircleHelp size={28} />}<strong>{title}</strong><span>{text}</span></div>;
}

export function SlaLabel({ dueAt, status }: { dueAt: string; status: string }) {
  const [now] = useState(() => Date.now());
  if (["resolved", "closed", "cancelled"].includes(status)) return <span className="sla-label done"><CheckCircle2 size={13} />Concluído</span>;
  const diff = new Date(dueAt).getTime() - now;
  const mins = Math.floor(Math.abs(diff) / 60000);
  const value = mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)} h`;
  if (diff < 0) return <span className="sla-label late"><CircleAlert size={13} />Atrasado {value}</span>;
  if (diff < 2 * 60 * 60 * 1000) return <span className="sla-label soon"><Clock3 size={13} />Vence em {value}</span>;
  return <span className="sla-label"><Clock3 size={13} />Prazo {formatDate(dueAt)}</span>;
}
