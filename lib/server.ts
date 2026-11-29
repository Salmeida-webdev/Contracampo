import { getD1 } from "../db";

export type Role = "employee" | "technician" | "manager" | "admin";
export type DemoUser = {
  id: string;
  email: string;
  name: string;
  jobTitle: string;
  department: string;
  role: Role;
  teamId: string | null;
  avatarColor: string;
};

const COOKIE_NAME = "cc_session";
const SESSION_DAYS = 7;
export const DEMO_PASSWORD = "Segundo@12";
const encoder = new TextEncoder();

export function newId(prefix = "id") {
  return `${prefix}_${crypto.randomUUID()}`;
}

function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value: string) {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
}

async function passwordHash(password: string, salt = crypto.getRandomValues(new Uint8Array(16))) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 100_000 }, key, 256);
  return { salt: bytesToBase64(salt), hash: bytesToBase64(new Uint8Array(bits)) };
}

async function verifyPassword(password: string, salt: string, expected: string) {
  const result = await passwordHash(password, base64ToBytes(salt));
  const left = base64ToBytes(result.hash);
  const right = base64ToBytes(expected);
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) diff |= left[i] ^ right[i];
  return diff === 0;
}

async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function dateAgo(hours: number) {
  return new Date(Date.now() - hours * 3_600_000).toISOString();
}

function addMinutes(value: string, minutes: number) {
  return new Date(new Date(value).getTime() + minutes * 60_000).toISOString();
}

function statement(db: D1Database, sqlText: string, params: unknown[] = []) {
  return db.prepare(sqlText).bind(...params);
}

export async function ensureDemoSeed() {
  const db = getD1();
  const seeded = await db.prepare("SELECT value FROM demo_meta WHERE key = 'seed_version'").first<{ value: string }>();
  if (seeded?.value === "v4") return;

  const now = new Date().toISOString();
  const users = [
    { id: "usr-paula", email: "paula@contracampo.demo", name: "Paula Nascimento", jobTitle: "Analista financeira", department: "Financeiro", role: "employee" as Role, teamId: null, avatarColor: "#A9B8FF" },
    { id: "usr-davi", email: "davi@contracampo.demo", name: "Davi Moreira", jobTitle: "Técnico de suporte N1", department: "Tecnologia", role: "technician" as Role, teamId: "team-service", avatarColor: "#D9FF36" },
    { id: "usr-rebeca", email: "rebeca@contracampo.demo", name: "Rebeca Azevedo", jobTitle: "Gestora de operações", department: "Operações", role: "manager" as Role, teamId: "team-service", avatarColor: "#F2A6CE" },
    { id: "usr-luiz", email: "luiz@contracampo.demo", name: "Luiz Tavares", jobTitle: "Administrador de infraestrutura", department: "Tecnologia", role: "admin" as Role, teamId: "team-infra", avatarColor: "#86D8D2" },
  ];
  const hashedUsers = await Promise.all(users.map(async (user) => ({ ...user, ...(await passwordHash(DEMO_PASSWORD)) })));

  const services = [
    { id: "svc-access", title: "Acesso e contas", category: "Acesso", description: "Criar, alterar ou recuperar acesso a sistemas internos.", requestType: "service_request", fields: JSON.stringify(["sistema", "perfil", "justificativa"]), approval: "manager_for_privileged", icon: "key-round" },
    { id: "svc-software", title: "Software e licenças", category: "Software", description: "Instalação, atualização ou solicitação de licença.", requestType: "service_request", fields: JSON.stringify(["software", "dispositivo", "necessidade"]), approval: "manager_for_nonstandard", icon: "blocks" },
    { id: "svc-equipment", title: "Manutenção de equipamento", category: "Equipamento", description: "Falhas, lentidão, danos ou comportamento inesperado.", requestType: "incident", fields: JSON.stringify(["codigo_ativo", "quando_comecou", "mensagem_erro"]), approval: "none", icon: "monitor-cog" },
    { id: "svc-peripheral", title: "Periféricos e acessórios", category: "Equipamento", description: "Solicitar ou substituir teclado, mouse, headset e acessórios.", requestType: "service_request", fields: JSON.stringify(["tipo_periferico", "motivo", "centro_custo"]), approval: "manager_for_replacement", icon: "keyboard" },
    { id: "svc-network", title: "Rede e conectividade", category: "Rede", description: "Wi-Fi, VPN, telefonia e acesso à rede corporativa.", requestType: "incident", fields: JSON.stringify(["local", "rede", "dispositivos_afetados"]), approval: "none", icon: "wifi" },
    { id: "svc-security", title: "Segurança e dispositivo perdido", category: "Segurança", description: "Reportar dispositivo perdido, suspeita de phishing ou acesso indevido.", requestType: "incident", fields: JSON.stringify(["tipo_evento", "horario", "dispositivo_afetado"]), approval: "security_escalation", icon: "shield-alert" },
  ];

  const assets = [
    { id: "ast-laptop-014", code: "AT-NT-014", type: "Notebook", manufacturer: "Lenovo", model: "ThinkPad T14 Gen 4", serial: "PF4A81K2", status: "active", assignee: "usr-paula", department: "Financeiro", location: "4º andar · Mesa F-12", purchase: "2025-02-14", warranty: "2028-02-14", image: "/assets/device-laptop.webp", notes: "Equipamento de uso principal da equipe financeira." },
    { id: "ast-phone-021", code: "AT-CEL-021", type: "Celular", manufacturer: "Samsung", model: "Galaxy S24", serial: "R58X22J0", status: "active", assignee: "usr-rebeca", department: "Operações", location: "3º andar · Sala de operações", purchase: "2025-06-03", warranty: "2027-06-03", image: "/assets/device-phone.webp", notes: "Acesso corporativo protegido por autenticação multifator." },
    { id: "ast-monitor-008", code: "AT-MON-008", type: "Monitor", manufacturer: "Dell", model: "UltraSharp U2723QE", serial: "CN0U2723Q8", status: "maintenance", assignee: "usr-paula", department: "Financeiro", location: "4º andar · Mesa F-12", purchase: "2024-11-20", warranty: "2027-11-20", image: "/assets/device-monitor.webp", notes: "Em avaliação por oscilação intermitente de imagem." },
    { id: "ast-headset-010", code: "AT-HEAD-010", type: "Headset", manufacturer: "Jabra", model: "Evolve2 65", serial: "JBR-1137-A", status: "active", assignee: "usr-davi", department: "Tecnologia", location: "2º andar · Bancada de suporte", purchase: "2025-01-09", warranty: "2027-01-09", image: "/assets/device-headset.webp", notes: "Kit de teste para chamados de áudio." },
    { id: "ast-keyboard-011", code: "AT-TEC-011", type: "Teclado e mouse", manufacturer: "Logitech", model: "MX Keys Mini + Master 3S", serial: "LGX-5284-M", status: "active", assignee: "usr-rebeca", department: "Operações", location: "3º andar · Sala de operações", purchase: "2025-03-27", warranty: "2027-03-27", image: "/assets/device-keyboard.webp", notes: "Conjunto sem fio com layout ABNT2." },
    { id: "ast-dock-003", code: "AT-DOCK-003", type: "Dock USB-C", manufacturer: "Dell", model: "WD22TB4", serial: "DCK-77K1-03", status: "active", assignee: "usr-paula", department: "Financeiro", location: "4º andar · Mesa F-12", purchase: "2025-02-14", warranty: "2028-02-14", image: "/assets/device-dock.webp", notes: "Conectado ao notebook AT-NT-014." },
  ];

  const sla: [string, number, number][] = [
    ["P1", 15, 240], ["P2", 60, 480], ["P3", 240, 1440], ["P4", 480, 4320],
  ];
  const slaServiceFactor: Record<string, number> = { "svc-security": 0.5, "svc-network": 0.75, "svc-access": 1, "svc-equipment": 1, "svc-software": 1.25, "svc-peripheral": 1.5 };

  const ticketRows = [
    { id: "CC-26-1042", requester: "usr-paula", assigned: "usr-davi", team: "team-service", service: "svc-equipment", title: "Notebook reinicia ao conectar na VPN", description: "Desde o início da manhã, o notebook reinicia cerca de um minuto depois de conectar à VPN. O problema interrompe as conciliações do Financeiro.", impact: "high", urgency: "high", priority: "P1", status: "in_progress", area: "Financeiro", asset: "ast-laptop-014", hours: 6, responseMins: 15, resolveMins: 240, response: 1.5 },
    { id: "CC-26-1041", requester: "usr-paula", assigned: "usr-davi", team: "team-apps", service: "svc-access", title: "Acesso ao painel de conciliação", description: "Preciso do perfil de leitura no painel de conciliação para fechar o lote de hoje.", impact: "medium", urgency: "high", priority: "P2", status: "waiting_user", area: "Financeiro", asset: null, hours: 10, responseMins: 60, resolveMins: 480, response: 8 },
    { id: "CC-26-1040", requester: "usr-rebeca", assigned: null, team: "team-apps", service: "svc-software", title: "Instalação do complemento de planilhas", description: "Solicito o complemento corporativo de análise para preparar o relatório mensal de operação.", impact: "low", urgency: "medium", priority: "P4", status: "open", area: "Operações", asset: null, hours: 2, responseMins: 480, resolveMins: 4320, response: null },
    { id: "CC-26-1039", requester: "usr-paula", assigned: "usr-davi", team: "team-service", service: "svc-equipment", title: "Monitor apresenta cintilação após suspensão", description: "A imagem do monitor oscila por alguns segundos ao retornar do modo de suspensão.", impact: "medium", urgency: "medium", priority: "P3", status: "resolved", area: "Financeiro", asset: "ast-monitor-008", hours: 30, responseMins: 240, resolveMins: 1440, response: 0.5, resolvedHours: 4 },
    { id: "CC-26-1038", requester: "usr-rebeca", assigned: "usr-luiz", team: "team-infra", service: "svc-network", title: "Wi-Fi instável no quarto andar", description: "Quatro pessoas da equipe relatam quedas rápidas de conexão na ala norte.", impact: "high", urgency: "medium", priority: "P2", status: "escalated", area: "Operações", asset: null, hours: 3, responseMins: 60, resolveMins: 480, response: 0.5 },
    { id: "CC-26-1037", requester: "usr-paula", assigned: "usr-davi", team: "team-service", service: "svc-equipment", title: "Headset sem captura de voz", description: "O áudio de saída funciona, mas o microfone deixa de captar a voz em reuniões longas.", impact: "low", urgency: "medium", priority: "P3", status: "waiting_user", area: "Financeiro", asset: "ast-headset-010", hours: 18, responseMins: 240, resolveMins: 1440, response: 1 },
    { id: "CC-26-1036", requester: "usr-rebeca", assigned: null, team: "team-service", service: "svc-access", title: "Novo acesso VPN para analista", description: "Configurar acesso VPN com perfil de operação para a nova analista do time.", impact: "medium", urgency: "low", priority: "P3", status: "triage", area: "Operações", asset: null, hours: 1, responseMins: 240, resolveMins: 1440, response: null },
    { id: "CC-26-1035", requester: "usr-paula", assigned: "usr-davi", team: "team-service", service: "svc-equipment", title: "Dock perde conexão com monitor externo", description: "A conexão do monitor externo cai algumas vezes durante a tarde; o notebook permanece ligado.", impact: "medium", urgency: "medium", priority: "P3", status: "closed", area: "Financeiro", asset: "ast-dock-003", hours: 72, responseMins: 240, resolveMins: 1440, response: 1, resolvedHours: 8 },
    { id: "CC-26-1034", requester: "usr-paula", assigned: "usr-davi", team: "team-service", service: "svc-equipment", title: "Inicialização lenta no notebook AT-NT-014", description: "O equipamento leva mais de cinco minutos para concluir a inicialização e atrasa a rotina de conciliação.", impact: "medium", urgency: "high", priority: "P2", status: "resolved", area: "Financeiro", asset: "ast-laptop-014", hours: 34, responseMins: 60, resolveMins: 480, response: 0.4, resolvedHours: 5 },
    { id: "CC-26-1033", requester: "usr-paula", assigned: "usr-davi", team: "team-service", service: "svc-equipment", title: "Queda intermitente do adaptador Wi-Fi do AT-NT-014", description: "A conexão sem fio cai por alguns segundos durante chamadas de vídeo e retorna sem intervenção.", impact: "medium", urgency: "medium", priority: "P3", status: "closed", area: "Financeiro", asset: "ast-laptop-014", hours: 78, responseMins: 240, resolveMins: 1440, response: 1, resolvedHours: 7 },
    { id: "CC-26-1032", requester: "usr-paula", assigned: "usr-davi", team: "team-service", service: "svc-equipment", title: "Cintilação do monitor após retomada", description: "A tela do AT-MON-008 oscila novamente ao sair da suspensão, mesmo após a troca do cabo.", impact: "medium", urgency: "medium", priority: "P3", status: "resolved", area: "Financeiro", asset: "ast-monitor-008", hours: 54, responseMins: 240, resolveMins: 1440, response: 0.5, resolvedHours: 3 },
  ];

  const articles = [
    { id: "kb-mfa", slug: "configurar-mfa", title: "Como configurar a autenticação multifator", excerpt: "Proteja seu acesso corporativo e recupere o segundo fator com segurança.", category: "Acesso e segurança", minutes: 4, image: "#" , tags: ["mfa", "acesso", "segurança"], content: "1. Abra o portal de identidade corporativa.\n2. Acesse Segurança e escolha Autenticação multifator.\n3. Cadastre o aplicativo autenticador aprovado pela empresa.\n4. Guarde os códigos de recuperação em local seguro.\n\nA equipe de suporte nunca solicitará seu código de uso único." },
    { id: "kb-vpn", slug: "diagnosticar-vpn", title: "VPN conectada, mas sem acesso aos sistemas", excerpt: "Um roteiro curto para identificar falhas de rota, DNS e sessão.", category: "Rede e conectividade", minutes: 5, image: "#", tags: ["vpn", "rede", "dns"], content: "1. Confirme que a VPN mostra estado Conectado.\n2. Salve seu trabalho e reconecte uma única vez.\n3. Teste o portal interno e anote o horário da falha.\n4. Se houver reinício ou alerta de segurança, interrompa o teste e abra um incidente P1.\n\nNão desative o agente de proteção para contornar a falha." },
    { id: "kb-device", slug: "preparar-equipamento", title: "O que informar ao pedir manutenção", excerpt: "Código do ativo, sintomas, contexto e o momento em que o problema começou.", category: "Equipamentos", minutes: 3, image: "#", tags: ["ativo", "manutenção"], content: "Localize a etiqueta AT- no equipamento. Descreva o comportamento observado, sem compartilhar senhas ou dados de clientes. Informe quando começou, o que mudou antes da falha e se outro cabo ou porta foi testado. Se puder, anexe uma foto do erro sem dados sensíveis." },
    { id: "kb-lost", slug: "dispositivo-perdido", title: "Dispositivo perdido ou suspeita de acesso", excerpt: "Ações imediatas para reduzir exposição e acionar a equipe certa.", category: "Segurança", minutes: 2, image: "#", tags: ["segurança", "dispositivo"], content: "Abra um incidente de Segurança e marque o impacto como Alto ou Crítico. Informe o último local e horário conhecidos. Não tente localizar o dispositivo por ferramentas pessoais e não apague dados por conta própria. A equipe de Infraestrutura poderá bloquear sessões e credenciais." },
    { id: "kb-software", slug: "solicitar-software", title: "Solicitar software ou licença", excerpt: "Como descrever a necessidade, o prazo e a aprovação da liderança.", category: "Software", minutes: 3, image: "#", tags: ["software", "licença"], content: "Selecione Software e licenças no catálogo. Informe o nome e a versão desejada, o equipamento em que será usado e a tarefa que precisa realizar. Softwares fora do catálogo podem exigir aprovação da liderança e análise de segurança." },
    { id: "kb-clean", slug: "boas-praticas-estacao", title: "Cuidados com a estação de trabalho", excerpt: "Hábitos simples para reduzir falhas, perda de dados e desgaste dos equipamentos.", category: "Equipamentos", minutes: 4, image: "#", tags: ["backup", "equipamento"], content: "Mantenha o sistema atualizado, bloqueie a tela ao se afastar e não conecte dispositivos USB desconhecidos. Salve arquivos em locais corporativos aprovados. Para limpeza externa, desligue o equipamento e use pano seco; não aplique líquidos diretamente." },
  ];

  const changesData = [
    { id: "chg-0261", code: "CHG-0261", title: "Atualizar o cliente VPN corporativo", type: "Padrão", description: "Atualização gradual do cliente de VPN para corrigir reinicializações em notebooks da linha T.", justification: "Incidentes repetidos no Financeiro estão interrompendo a conciliação diária.", risk: "medium", impact: "Até 18 notebooks; possível desconexão de até 5 minutos.", systems: "VPN corporativa · notebooks AT-NT", rollback: "Reverter para a versão 5.8.2 pelo pacote assinado e confirmar conexão em três estações.", start: dateAgo(-18), end: dateAgo(-20), status: "approved", creator: "usr-luiz", result: null, hours: 5, approvals: [{ user: "usr-rebeca", decision: "approved", note: "Janela alinhada com Operações." }] },
    { id: "chg-0260", code: "CHG-0260", title: "Migrar o agente de inventário para versão 3.2", type: "Normal", description: "Atualizar o agente nos computadores da Engenharia e validar o inventário após a execução.", justification: "A versão atual não reporta corretamente o estado de baterias novas.", risk: "high", impact: "Pode haver janela sem atualização do inventário por até 20 minutos.", systems: "Agente de inventário · endpoints Engenharia", rollback: "Restaurar instalador 3.1, confirmar heartbeat e revisar fila de eventos pendentes.", start: dateAgo(-36), end: dateAgo(-38), status: "awaiting_approval", creator: "usr-davi", result: null, hours: 16, approvals: [] },
    { id: "chg-0259", code: "CHG-0259", title: "Rotacionar certificado do portal interno", type: "Padrão", description: "Troca do certificado TLS do portal de procedimentos internos.", justification: "Renovação programada para manter a cadeia de confiança válida.", risk: "low", impact: "Sem indisponibilidade prevista; monitorar durante 15 minutos.", systems: "Portal interno · TLS", rollback: "Restaurar o certificado anterior se a validação da cadeia falhar.", start: dateAgo(42), end: dateAgo(41), status: "completed", creator: "usr-luiz", result: "Certificado renovado e validado em navegadores corporativos; sem interrupção registrada.", hours: 60, approvals: [{ user: "usr-rebeca", decision: "approved", note: "Mudança padrão aprovada." }] },
  ];

  const statements: D1PreparedStatement[] = [];
  statements.push(statement(db, "INSERT INTO demo_meta (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at", ["seed_version", "v4", now]));
  for (const team of [
    ["team-service", "Service desk", "Acesso, estações e atendimento N1", "#3045F5"],
    ["team-infra", "Infraestrutura", "Rede, identidade e plataforma", "#7B66E8"],
    ["team-apps", "Aplicações", "Sistemas, licenças e integrações", "#008E83"],
  ]) statements.push(statement(db, "INSERT OR IGNORE INTO teams (id, name, specialty, color) VALUES (?, ?, ?, ?)", team));

  for (const user of hashedUsers) statements.push(statement(db,
    "INSERT OR IGNORE INTO users (id, email, name, job_title, department, role, team_id, avatar_color, password_salt, password_hash, active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)",
    [user.id, user.email, user.name, user.jobTitle, user.department, user.role, user.teamId, user.avatarColor, user.salt, user.hash, now]));
  for (const user of hashedUsers) statements.push(statement(db,
    "UPDATE users SET password_salt = ?, password_hash = ? WHERE id = ?",
    [user.salt, user.hash, user.id]));

  for (const service of services) statements.push(statement(db,
    "INSERT OR IGNORE INTO service_catalog (id, title, category, description, request_type, fields_json, approval_rule, icon, active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)",
    [service.id, service.title, service.category, service.description, service.requestType, service.fields, service.approval, service.icon]));
  for (const service of services) for (const [priority, response, resolve] of sla) {
    const factor = slaServiceFactor[service.id];
    statements.push(statement(db,
      "INSERT OR IGNORE INTO sla_policies (id, service_id, priority, response_minutes, resolution_minutes) VALUES (?, ?, ?, ?, ?)",
      [`sla_${service.id}_${priority}`, service.id, priority, Math.max(15, Math.round(response * factor)), Math.max(60, Math.round(resolve * factor))]));
  }

  for (const asset of assets) statements.push(statement(db,
    "INSERT OR IGNORE INTO assets (id, code, type, manufacturer, model, serial_number, status, assignee_id, department, location, purchase_date, warranty_until, image_path, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [asset.id, asset.code, asset.type, asset.manufacturer, asset.model, asset.serial, asset.status, asset.assignee, asset.department, asset.location, asset.purchase, asset.warranty, asset.image, asset.notes, now, now]));

  for (const ticket of ticketRows) {
    const created = dateAgo(ticket.hours);
    const responseDue = addMinutes(created, ticket.responseMins);
    const resolutionDue = addMinutes(created, ticket.resolveMins);
    const firstResponse = ticket.response === null ? null : dateAgo(Math.max(0.1, ticket.hours - ticket.response));
    const resolvedAt = "resolvedHours" in ticket && ticket.resolvedHours ? dateAgo(ticket.hours - ticket.resolvedHours) : null;
    const closedAt = ticket.status === "closed" ? dateAgo(18) : null;
    statements.push(statement(db,
      "INSERT OR IGNORE INTO tickets (id, requester_id, assigned_user_id, assigned_team_id, service_id, category, title, description, impact, urgency, priority, status, area, asset_id, attachment_name, attachment_mime, attachment_data, response_due_at, resolution_due_at, first_response_at, resolved_at, closed_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?, ?, ?, ?, ?, ?, ?)",
      [ticket.id, ticket.requester, ticket.assigned, ticket.team, ticket.service, services.find((item) => item.id === ticket.service)?.category ?? "Tecnologia", ticket.title, ticket.description, ticket.impact, ticket.urgency, ticket.priority, ticket.status, ticket.area, ticket.asset, responseDue, resolutionDue, firstResponse, resolvedAt, closedAt, created, now]));
    statements.push(statement(db,
      "INSERT OR IGNORE INTO ticket_events (id, ticket_id, actor_id, event_type, message, old_value, new_value, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      [newId("evt"), ticket.id, ticket.requester, "created", "Solicitação registrada no portal do colaborador.", null, "open", created]));
    if (ticket.assigned) statements.push(statement(db,
      "INSERT OR IGNORE INTO ticket_events (id, ticket_id, actor_id, event_type, message, old_value, new_value, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      [newId("evt"), ticket.id, "usr-davi", "assigned", `Encaminhado para ${ticket.team === "team-infra" ? "Infraestrutura" : ticket.team === "team-apps" ? "Aplicações" : "Service desk"}.`, null, ticket.assigned, dateAgo(Math.max(0.2, ticket.hours - 0.4))]));
  }

  const assetEvents = [
    ["asset-evt-1", "ast-laptop-014", "usr-davi", "assigned", "Notebook atribuído a Paula Nascimento", "Termo de responsabilidade digital registrado.", null, "usr-paula", dateAgo(300)],
    ["asset-evt-2", "ast-laptop-014", "usr-davi", "maintenance", "Verificação de bateria", "Saúde de bateria verificada após relato de reinícios.", null, "ticket:CC-26-1034", dateAgo(34)],
    ["asset-evt-3", "ast-laptop-014", "usr-davi", "incident", "Chamado recorrente associado", "Falha de reinicialização observada durante o uso da VPN.", null, "ticket:CC-26-1042", dateAgo(6)],
    ["asset-evt-4", "ast-phone-021", "usr-luiz", "assigned", "Celular atribuído a Rebeca Azevedo", "Aparelho corporativo com MFA habilitado.", null, "usr-rebeca", dateAgo(220)],
    ["asset-evt-5", "ast-monitor-008", "usr-davi", "maintenance", "Em avaliação técnica", "Cintilação intermitente após suspensão do computador.", "active", "maintenance", dateAgo(30)],
    ["asset-evt-6", "ast-monitor-008", "usr-davi", "incident", "Chamado CC-26-1039 vinculado", "Sintoma já relatado em ocorrência anterior.", null, "ticket:CC-26-1039", dateAgo(30)],
    ["asset-evt-7", "ast-dock-003", "usr-davi", "incident", "Perda intermitente de sinal", "Dock vinculado ao ticket CC-26-1035.", null, "ticket:CC-26-1035", dateAgo(72)],
    ["asset-evt-8", "ast-headset-010", "usr-davi", "inspection", "Teste de áudio concluído", "Áudio de saída validado; microfone em acompanhamento.", null, "ticket:CC-26-1037", dateAgo(2)],
    ["asset-evt-9", "ast-laptop-014", "usr-davi", "incident", "Queda de Wi-Fi associada", "Ocorrência recorrente de conectividade sem fio vinculada ao ticket CC-26-1033.", null, "ticket:CC-26-1033", dateAgo(78)],
    ["asset-evt-10", "ast-monitor-008", "usr-davi", "incident", "Novo relato de cintilação", "Oscilação após retomada vinculada ao ticket CC-26-1032.", null, "ticket:CC-26-1032", dateAgo(54)],
  ];
  for (const row of assetEvents) statements.push(statement(db,
    "INSERT OR IGNORE INTO asset_events (id, asset_id, actor_id, event_type, summary, detail, previous_value, new_value, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", row));

  for (const article of articles) statements.push(statement(db,
    "INSERT OR IGNORE INTO knowledge_articles (id, slug, title, excerpt, content, category, image_path, tags_json, estimated_minutes, published, view_count, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)",
    [article.id, article.slug, article.title, article.excerpt, article.content, article.category, article.image, JSON.stringify(article.tags), article.minutes, Math.floor(Math.random() * 30) + 8, dateAgo(24)]));

  for (const change of changesData) {
    const created = dateAgo(change.hours);
    statements.push(statement(db,
      "INSERT OR IGNORE INTO changes (id, code, title, change_type, description, justification, risk, impact, affected_systems, rollback_plan, window_start, window_end, status, creator_id, result, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [change.id, change.code, change.title, change.type, change.description, change.justification, change.risk, change.impact, change.systems, change.rollback, change.start, change.end, change.status, change.creator, change.result, created, now]));
    statements.push(statement(db, "UPDATE changes SET window_start = ?, window_end = ? WHERE id = ?", [change.start, change.end, change.id]));
    for (const approval of change.approvals) statements.push(statement(db,
      "INSERT OR IGNORE INTO change_approvals (id, change_id, approver_id, decision, note, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      [newId("approval"), change.id, approval.user, approval.decision, approval.note, created]));
  }

  const seededAudits = [
    ["audit-seed-1", "usr-davi", "ticket.escalated", "ticket", "CC-26-1038", JSON.stringify({ reason: "Quatro pessoas afetadas; análise da cobertura do ponto de acesso." }), dateAgo(2.5)],
    ["audit-seed-2", "usr-luiz", "change.approved", "change", "CHG-0261", JSON.stringify({ approver: "usr-rebeca", window: "Janela noturna aprovada" }), dateAgo(4)],
    ["audit-seed-3", "usr-davi", "asset.maintenance", "asset", "ast-monitor-008", JSON.stringify({ status: "maintenance", relatedTicket: "CC-26-1039" }), dateAgo(30)],
  ];
  for (const row of seededAudits) statements.push(statement(db,
    "INSERT OR IGNORE INTO audit_logs (id, actor_id, action, entity_type, entity_id, detail_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)", row));

  await db.batch(statements);
}

export async function currentUser(request: Request): Promise<DemoUser | null> {
  const rawCookie = request.headers.get("cookie") ?? "";
  const token = rawCookie.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${COOKIE_NAME}=`))?.slice(COOKIE_NAME.length + 1);
  if (!token) return null;
  const db = getD1();
  const tokenHash = await sha256(decodeURIComponent(token));
  const row = await db.prepare("SELECT u.id, u.email, u.name, u.job_title AS jobTitle, u.department, u.role, u.team_id AS teamId, u.avatar_color AS avatarColor FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ? AND s.expires_at > ? AND u.active = 1").bind(tokenHash, new Date().toISOString()).first<DemoUser>();
  return row ?? null;
}

export function setSessionCookie(token: string, secure: boolean) {
  const parts = [`${COOKIE_NAME}=${encodeURIComponent(token)}`, "Path=/", "HttpOnly", "SameSite=Lax", `Max-Age=${SESSION_DAYS * 24 * 60 * 60}`];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export function clearSessionCookie(secure: boolean) {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? "; Secure" : ""}`;
}

export async function createSession(userId: string) {
  const db = getD1();
  const tokenBytes = crypto.getRandomValues(new Uint8Array(32));
  const token = bytesToBase64(tokenBytes).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
  const tokenHash = await sha256(token);
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  await db.prepare("INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)").bind(tokenHash, userId, expiresAt, new Date().toISOString()).run();
  await db.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(new Date().toISOString()).run();
  return token;
}

export async function signIn(email: string, password: string, request: Request) {
  const db = getD1();
  const normalized = email.trim().toLowerCase();
  const ip = request.headers.get("cf-connecting-ip") ?? "demo";
  const throttleKey = await sha256(`${ip}:${normalized}`);
  const now = new Date().toISOString();
  const attempt = await db.prepare("SELECT count, locked_until AS lockedUntil FROM login_attempts WHERE key = ?").bind(throttleKey).first<{ count: number; lockedUntil: string | null }>();
  if (attempt?.lockedUntil && attempt.lockedUntil > now) return { ok: false as const, locked: true as const };

  const user = await db.prepare("SELECT id, email, name, job_title AS jobTitle, department, role, team_id AS teamId, avatar_color AS avatarColor, password_salt AS passwordSalt, password_hash AS passwordHash, active FROM users WHERE email = ?").bind(normalized).first<DemoUser & { passwordSalt: string; passwordHash: string; active: number }>();
  const valid = !!user && user.active === 1 && await verifyPassword(password, user.passwordSalt, user.passwordHash);
  if (!valid) {
    const count = (attempt?.count ?? 0) + 1;
    const lockedUntil = count >= 5 ? new Date(Date.now() + 15 * 60_000).toISOString() : null;
    await db.prepare("INSERT INTO login_attempts (key, count, locked_until, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET count = excluded.count, locked_until = excluded.locked_until, updated_at = excluded.updated_at").bind(throttleKey, count, lockedUntil, now).run();
    return { ok: false as const, locked: Boolean(lockedUntil) };
  }
  await db.prepare("DELETE FROM login_attempts WHERE key = ?").bind(throttleKey).run();
  const safeUser = {
    id: user.id,
    email: user.email,
    name: user.name,
    jobTitle: user.jobTitle,
    department: user.department,
    role: user.role,
    teamId: user.teamId,
    avatarColor: user.avatarColor,
  };
  return { ok: true as const, user: safeUser, token: await createSession(user.id) };
}

export async function logout(request: Request) {
  const rawCookie = request.headers.get("cookie") ?? "";
  const token = rawCookie.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${COOKIE_NAME}=`))?.slice(COOKIE_NAME.length + 1);
  if (!token) return;
  const tokenHash = await sha256(decodeURIComponent(token));
  await getD1().prepare("DELETE FROM sessions WHERE id = ?").bind(tokenHash).run();
}

export async function audit(actorId: string, action: string, entityType: string, entityId: string, detail: unknown = {}) {
  const now = new Date().toISOString();
  await getD1().prepare("INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, detail_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(newId("audit"), actorId, action, entityType, entityId, JSON.stringify(detail), now).run();
}

export async function ticketEvent(ticketId: string, actorId: string, eventType: string, message: string, oldValue: string | null = null, newValue: string | null = null) {
  await getD1().prepare("INSERT INTO ticket_events (id, ticket_id, actor_id, event_type, message, old_value, new_value, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(newId("evt"), ticketId, actorId, eventType, message, oldValue, newValue, new Date().toISOString()).run();
}

export function allowed(user: DemoUser, roles: Role[]) {
  return roles.includes(user.role);
}

export function jsonError(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}

export function roleLabel(role: Role) {
  return ({ employee: "Colaborador", technician: "Técnico", manager: "Gestor", admin: "Administrador" })[role];
}
