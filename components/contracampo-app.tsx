"use client";

// Assets are local static files served by Workers; Next image optimization is unavailable in this runtime.
/* eslint-disable @next/next/no-img-element */

import { useEffect, useMemo, useState } from "react";
import {
  Activity, Archive, BookOpenText, BriefcaseBusiness, Check, CheckSquare2, ChevronRight,
  CircleUserRound, Eye, EyeOff, Gauge, HardDrive, Headset, LayoutDashboard,
  LogIn, LogOut, Menu, Plus, Search, Settings2, ShieldCheck, TicketCheck, X,
} from "lucide-react";
import { AppViews } from "./views";
import { TicketFormModal } from "./modals";
import { Avatar, BrandMark, roleNames, type DemoUser, type Role } from "./shared";

type View = "dashboard" | "tickets" | "assets" | "catalog" | "knowledge" | "changes" | "metrics" | "admin";
type NavItem = { id: View; label: string; icon: typeof LayoutDashboard; roles?: Role[]; section: string };
const navItems: NavItem[] = [
  { id: "dashboard", label: "Visão geral", icon: LayoutDashboard, section: "OPERAÇÃO" },
  { id: "tickets", label: "Incidentes e pedidos", icon: TicketCheck, section: "OPERAÇÃO" },
  { id: "assets", label: "Ativos", icon: HardDrive, section: "OPERAÇÃO" },
  { id: "catalog", label: "Catálogo", icon: Archive, section: "SERVIÇO" },
  { id: "knowledge", label: "Conhecimento", icon: BookOpenText, section: "SERVIÇO" },
  { id: "changes", label: "Mudanças", icon: CheckSquare2, roles: ["technician", "manager", "admin"], section: "GOVERNANÇA" },
  { id: "metrics", label: "Indicadores", icon: Gauge, roles: ["manager", "admin"], section: "GOVERNANÇA" },
  { id: "admin", label: "Administração", icon: Settings2, roles: ["admin"], section: "GOVERNANÇA" },
];

async function api<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const response = await fetch(`/api/${path}`, { ...init, headers, credentials: "same-origin" });
  const payload = await response.json().catch(() => ({})) as { error?: string };
  if (!response.ok) throw new Error(payload.error ?? "Não foi possível concluir a ação.");
  return payload as T;
}

const demoAccounts = [
  { role: "employee" as Role, name: "Paula Nascimento", email: "paula@contracampo.demo", job: "Financeiro", access: "Portal do colaborador", detail: "Solicitações, equipamentos e andamento dos seus pedidos.", tone: "employee", icon: CircleUserRound, portrait: "/assets/profile-paula.jpg", initials: "PN", focus: "Rotina financeira" },
  { role: "technician" as Role, name: "Davi Moreira", email: "davi@contracampo.demo", job: "Service desk", access: "Operação técnica", detail: "Triagem, atribuição, escalonamento e resolução.", tone: "technician", icon: Headset, portrait: "/assets/profile-davi.jpg", initials: "DM", focus: "Fila de atendimento" },
  { role: "manager" as Role, name: "Rebeca Azevedo", email: "rebeca@contracampo.demo", job: "Operações", access: "Gestão e aprovações", detail: "Aprovações, indicadores e acompanhamento de equipe.", tone: "manager", icon: BriefcaseBusiness, portrait: "/assets/profile-rebeca.jpg", initials: "RA", focus: "Operações" },
  { role: "admin" as Role, name: "Luiz Tavares", email: "luiz@contracampo.demo", job: "Infraestrutura", access: "Controle administrativo", detail: "Cadastros, regras de SLA, perfis e auditoria.", tone: "admin", icon: ShieldCheck, portrait: "/assets/profile-luiz.jpg", initials: "LT", focus: "Infraestrutura" },
];

function LoginScreen({ onSignedIn }: { onSignedIn: (user: DemoUser) => void }) {
  const [email, setEmail] = useState(demoAccounts[0].email);
  const [password, setPassword] = useState("Segundo@12");
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const selectedAccount = demoAccounts.find((account) => account.email === email) ?? demoAccounts[0];
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setPending(true); setError("");
    try {
      const result = await api<{ user: DemoUser }>("auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
      onSignedIn(result.user);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível entrar."); }
    finally { setPending(false); }
  };
  return <main className="login-screen">
    <section className="login-brand-panel">
      <div className="login-brand-top"><BrandMark light /></div>
      <div className="login-message"><span className="live-kicker"><i /> SERVICE DESK · ATIVOS · MUDANÇAS</span><h1>Suporte com<br/><em>contexto inteiro.</em></h1><p>Chamados, equipamentos e decisões técnicas acompanhados na mesma operação.</p></div>
      <div className="login-cover"><img src="/assets/device-laptop.webp" alt="Notebook corporativo em uma bancada técnica"/><div className="cover-shade"/><div className="cover-caption"><span>CONTEXTO CONECTADO</span><strong>Da solicitação ao histórico do ativo</strong></div><div className="cover-insight"><span className="cover-insight-icon"><Activity size={16}/></span><span><small>ATIVO EM ACOMPANHAMENTO</small><strong>AT-NT-014 <i>3 incidentes</i></strong></span><span className="cover-signal"><i/><i/><i/><i/><i/><i/><i/></span></div></div>
      <div className="login-brand-footer"><span>INCIDENTES · SERVIÇOS · GOVERNANÇA</span><span>© CONTRACAMPO</span></div>
    </section>
    <section className="login-form-panel">
      <div className="login-form-wrap">
        <div className="mobile-brand"><BrandMark /><span className="mobile-brand-label">SERVICE DESK INTERNO</span></div>
        <div className="login-form-heading"><span className="login-step"><span>01</span> ESCOLHA UM PERFIL</span><h2>Quem está<br/>na operação?</h2><p>Selecione uma pessoa para explorar o ambiente.</p></div>
        <div className="demo-account-grid" role="group" aria-label="Escolha um perfil">{demoAccounts.map((account) => { const Icon = account.icon; const selected = selectedAccount.role === account.role; return <button type="button" aria-pressed={selected} aria-label={`${account.name}, ${roleNames[account.role]}, ${account.access}`} className={`demo-account tone-${account.tone} ${selected ? "selected" : ""}`} key={account.email} onClick={() => { setEmail(account.email); setPassword("Segundo@12"); setError(""); }}><span className="profile-photo"><img src={account.portrait} alt=""/><span className="profile-initials">{account.initials}</span></span><span className="profile-copy"><strong>{account.name}</strong><small>{roleNames[account.role]} · {account.job}</small><b><Icon size={12}/>{account.focus}</b></span><span className="profile-check" aria-hidden="true">{selected && <Check size={13} strokeWidth={3}/>}</span></button>; })}</div>
        <div className={`profile-context tone-${selectedAccount.tone}`} aria-live="polite"><span className="context-spark"><selectedAccount.icon size={17}/></span><span><strong>{selectedAccount.access}</strong><small>{selectedAccount.detail}</small></span></div>
        <form className="form-stack" onSubmit={submit}>
          <label>E-mail de acesso<input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
          <label>Senha de acesso<span className="password-control"><input type={showPassword ? "text" : "password"} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required/><button type="button" aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></span></label>
          {error && <div className="form-error" role="alert">{error}</div>}
          <button className="button button-primary button-wide login-submit" disabled={pending}><span className="login-submit-label">{pending ? "Preparando seu ambiente…" : "Entrar no Contracampo"}</span><span className="login-submit-icon"><LogIn size={18}/></span></button>
        </form>
      </div>
      <footer className="login-credit"><span>Desenvolvido por <strong>LMX Soluções Digitais/Segundo Almeida</strong></span><small>Ambiente demonstrativo com dados fictícios. Não insira dados reais.</small></footer>
    </section>
  </main>;
}

export function ContracampoApp() {
  const [user, setUser] = useState<DemoUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [view, setView] = useState<View>("dashboard");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [newTicketOpen, setNewTicketOpen] = useState(false);
  const [ticketService, setTicketService] = useState("");
  const [ticketToOpen, setTicketToOpen] = useState("");
  const [assetToOpen, setAssetToOpen] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [toast, setToast] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const allowedNav = useMemo(() => navItems.filter((item) => !item.roles || (user && item.roles.includes(user.role))), [user]);

  useEffect(() => {
    let active = true;
    api<{ user: DemoUser | null }>("session").then((result) => { if (active) setUser(result.user); }).catch(() => {}).finally(() => { if (active) setChecking(false); });
    return () => { active = false; };
  }, []);
  useEffect(() => { if (!toast) return; const timeout = window.setTimeout(() => setToast(""), 4200); return () => window.clearTimeout(timeout); }, [toast]);

  const signOut = async () => { setLoggingOut(true); try { await api("auth/logout", { method: "POST", body: JSON.stringify({}) }); } finally { setUser(null); setView("dashboard"); setLoggingOut(false); } };
  const openNewTicket = (serviceId = "") => { setTicketService(serviceId); setNewTicketOpen(true); };
  const changeView = (next: View) => { setView(next); setMobileOpen(false); setTicketToOpen(""); setAssetToOpen(""); };
  const changed = (message = "Alteração registrada com sucesso.") => { setRefreshKey((key) => key + 1); setToast(message); };
  const page = allowedNav.find((item) => item.id === view);
  const pageTitle = page?.label ?? "Visão geral";

  if (checking) return <div className="loading-screen"><span className="brand-symbol"><i/><b/></span><span>Preparando o Contracampo…</span></div>;
  if (!user) return <LoginScreen onSignedIn={setUser}/>;

  const sections = [...new Set(allowedNav.map((item) => item.section))];
  return <div className="app-frame">
    {mobileOpen && <button className="mobile-scrim" aria-label="Fechar navegação" onClick={() => setMobileOpen(false)}/>}
    <aside className={`sidebar ${mobileOpen ? "open" : ""}`}>
      <div className="sidebar-brand"><div className="sidebar-logo-lockup"><span className="sidebar-logo-image"><img src="/assets/contracampo-mark.png" alt=""/></span><span className="sidebar-logo-type"><strong>CONTRA<br/>CAMPO</strong><small>SERVICE DESK</small></span></div><button className="mobile-close icon-button" onClick={() => setMobileOpen(false)} aria-label="Fechar menu"><X size={18}/></button></div>
      <div className="workspace-switcher"><span className="workspace-mark">C</span><span><strong>Grupo Horizonte</strong><small>Service desk corporativo</small></span><ChevronRight size={14}/></div>
      <nav className="main-nav" aria-label="Navegação principal">
        {sections.map((section) => <div className="nav-group" key={section}><p className="nav-label">{section}</p>{allowedNav.filter((item) => item.section === section).map((item) => { const Icon = item.icon; return <button key={item.id} className={`nav-link ${view === item.id ? "active" : ""}`} onClick={() => changeView(item.id)}><Icon size={18} strokeWidth={1.8}/><span>{item.label}</span>{item.id === "tickets" && <span className="nav-count">{user.role === "employee" ? "3" : "08"}</span>}</button>; })}</div>)}
      </nav>
      <div className="sidebar-bottom"><div className="sidebar-status"><span className="status-live"/><span><strong>Ambiente online</strong></span></div><div className="sidebar-profile"><Avatar name={user.name} color={user.avatarColor}/><span><strong>{user.name}</strong><small>{roleNames[user.role]}</small></span><button className="icon-button sidebar-logout" title="Sair" onClick={signOut} disabled={loggingOut}><LogOut size={16}/></button></div></div>
    </aside>
    <main className="main-area">
      <header className="topbar"><div className="topbar-left"><button className="icon-button mobile-menu" aria-label="Abrir navegação" onClick={() => setMobileOpen(true)}><Menu size={20}/></button><div className="breadcrumbs"><span>Contracampo</span><ChevronRight size={14}/><strong>{pageTitle}</strong></div></div><div className="topbar-actions"><span className="topbar-date">{new Intl.DateTimeFormat("pt-BR", { weekday: "short", day: "2-digit", month: "short" }).format(new Date())}</span><button className="icon-button" aria-label="Buscar" onClick={() => changeView("tickets")}><Search size={18}/></button><button className="quick-create button button-primary" onClick={() => openNewTicket()}><Plus size={17}/>Abrir solicitação</button><button className="topbar-user" onClick={signOut} title={`Sair de ${user.name}`}><Avatar name={user.name} color={user.avatarColor}/><span>{user.name.split(" ")[0]}</span><LogOut size={14}/></button></div></header>
      <div className="page-shell">
        <AppViews user={user} view={view} refreshKey={refreshKey} onRefresh={changed} onCreateTicket={openNewTicket} onOpenTicket={(id) => setTicketToOpen(id)} onOpenAsset={(id) => setAssetToOpen(id)} onToast={setToast}/>
      </div>
      <footer className="app-credit">Desenvolvido por <strong>LMX Soluções Digitais/Segundo Almeida</strong><span>·</span><span>Ambiente demonstrativo, dados fictícios</span></footer>
    </main>
    {(newTicketOpen || ticketService) && <TicketFormModal initialServiceId={ticketService} user={user} onClose={() => { setNewTicketOpen(false); setTicketService(""); }} onCreated={(id) => { setNewTicketOpen(false); setTicketService(""); changed(`Solicitação ${id} aberta.`); setTicketToOpen(id); }}/>} 
    {ticketToOpen && <AppViews user={user} view="ticket-detail" refreshKey={refreshKey} ticketId={ticketToOpen} onRefresh={changed} onCreateTicket={openNewTicket} onOpenTicket={setTicketToOpen} onOpenAsset={setAssetToOpen} onCloseDetail={() => setTicketToOpen("")} onToast={setToast}/>}
    {assetToOpen && <AppViews user={user} view="asset-detail" refreshKey={refreshKey} assetId={assetToOpen} onRefresh={changed} onCreateTicket={openNewTicket} onOpenTicket={setTicketToOpen} onOpenAsset={setAssetToOpen} onCloseDetail={() => setAssetToOpen("")} onToast={setToast}/>}
    {toast && <div className="toast-message" role="status"><span className="toast-check">✓</span>{toast}<button className="icon-button" onClick={() => setToast("")} aria-label="Fechar aviso"><X size={15}/></button></div>}
  </div>;
}
