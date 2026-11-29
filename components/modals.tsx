"use client";

// Assets are local static files served by Workers; Next image optimization is unavailable in this runtime.
/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from "react";
import { Activity, ArrowLeft, ArrowRight, BadgeCheck, Check, CheckCircle2, FilePlus2, HardDrive, ImagePlus, KeyRound, Laptop, LoaderCircle, MonitorCog, ShieldAlert, ShieldCheck, Upload, Wifi, X } from "lucide-react";
import type { Asset, DemoUser, Service } from "./shared";

async function api<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const response = await fetch(`/api/${path}`, { ...init, headers, credentials: "same-origin" });
  const data = await response.json().catch(() => ({})) as { error?: string };
  if (!response.ok) throw new Error(data.error ?? "Não foi possível salvar.");
  return data as T;
}

export function Modal({ title, eyebrow, onClose, children, wide = false }: { title: string; eyebrow?: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => { const listener = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); }; window.addEventListener("keydown", listener); return () => window.removeEventListener("keydown", listener); }, [onClose]);
  return <div className="modal-scrim" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className={`modal-card ${wide ? "wide" : ""}`} role="dialog" aria-modal="true" aria-label={title}><header className="modal-header"><div>{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h2>{title}</h2></div><button className="icon-button" onClick={onClose} aria-label="Fechar"><X size={18}/></button></header>{children}</section></div>;
}

const fieldLabels: Record<string, string> = {
  sistema: "Sistema ou aplicativo", perfil: "Perfil ou tipo de acesso", justificativa: "Justificativa", software: "Nome e versão do software", dispositivo: "Equipamento de destino", necessidade: "Tarefa que precisa realizar", codigo_ativo: "Código do ativo", quando_comecou: "Quando o problema começou?", mensagem_erro: "Mensagem ou comportamento observado", tipo_periferico: "Periférico desejado", motivo: "Motivo da solicitação", centro_custo: "Centro de custo", local: "Local afetado", rede: "Rede ou conexão", dispositivos_afetados: "Pessoas ou dispositivos afetados", tipo_evento: "Tipo de evento", horario: "Horário aproximado", dispositivo_afetado: "Dispositivo ou conta afetada",
};

function priorityPreview(impact: string, urgency: string) {
  const rank: Record<string, number> = { low: 1, medium: 2, high: 3, critical: 4 };
  const sum = (rank[impact] ?? 1) + (rank[urgency] ?? 1);
  if (impact === "critical" || urgency === "critical" || sum >= 6) return "P1";
  if (sum >= 5) return "P2";
  if (sum >= 3) return "P3";
  return "P4";
}

const requestServiceIcons: Record<string, typeof KeyRound> = { "key-round": KeyRound, blocks: HardDrive, "monitor-cog": MonitorCog, keyboard: Laptop, wifi: Wifi, "shield-alert": ShieldCheck };
const impactOptions = [
  { value: "low", title: "Baixo", detail: "Uma pessoa, sem bloqueio", code: "01" },
  { value: "medium", title: "Médio", detail: "Uma equipe parcialmente afetada", code: "02" },
  { value: "high", title: "Alto", detail: "Uma operação importante parada", code: "03" },
  { value: "critical", title: "Crítico", detail: "Serviço essencial indisponível", code: "04" },
];
const urgencyOptions = [
  { value: "low", title: "Pode aguardar", detail: "Sem bloqueio imediato", code: "01" },
  { value: "medium", title: "Precisa de atenção", detail: "Impacto em andamento", code: "02" },
  { value: "high", title: "Bloqueio próximo", detail: "A rotina está comprometida", code: "03" },
  { value: "critical", title: "Ação imediata", detail: "Não é possível seguir", code: "04" },
];

export function TicketFormModal({ initialServiceId, user, onClose, onCreated }: { initialServiceId?: string; user: DemoUser; onClose: () => void; onCreated: (id: string) => void }) {
  const [services, setServices] = useState<Service[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [serviceId, setServiceId] = useState(initialServiceId ?? "");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [title, setTitle] = useState(""); const [description, setDescription] = useState("");
  const [impact, setImpact] = useState("medium"); const [urgency, setUrgency] = useState("medium"); const [assetId, setAssetId] = useState("");
  const [file, setFile] = useState<File | null>(null); const [fileData, setFileData] = useState("");
  const [step, setStep] = useState(initialServiceId ? 2 : 1);
  const [pending, setPending] = useState(false); const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    Promise.all([api<{ services: Service[] }>("catalog"), api<{ assets: Asset[] }>("assets")]).then(([catalog, inventory]) => {
      if (!live) return;
      setServices(catalog.services); setAssets(inventory.assets);
      if (initialServiceId) setServiceId(initialServiceId);
    }).catch(() => { if (live) setError("Não foi possível carregar catálogo e ativos."); });
    return () => { live = false; };
  }, [initialServiceId]);
  const service = services.find((item) => item.id === serviceId);
  const selectedAsset = assets.find((asset) => asset.id === assetId);
  const pickFile = async (selected?: File) => {
    if (!selected) return;
    if (selected.size > 240 * 1024) { setError("O anexo deve ter até 240 KB."); return; }
    if (!["image/png", "image/jpeg", "image/webp", "application/pdf", "text/plain"].includes(selected.type)) { setError("Formato aceito: PNG, JPG, WebP, PDF ou TXT."); return; }
    const reader = new FileReader();
    reader.onload = () => { setFile(selected); setFileData(String(reader.result ?? "")); setError(""); };
    reader.onerror = () => setError("Não foi possível ler o arquivo.");
    reader.readAsDataURL(selected);
  };
  const advance = () => {
    setError("");
    if (step === 1 && !serviceId) { setError("Escolha um serviço para continuar."); return; }
    if (step === 2 && title.trim().length < 5) { setError("Informe um título com pelo menos 5 caracteres."); return; }
    if (step === 2 && description.trim().length < 15) { setError("Descreva o que aconteceu com pelo menos 15 caracteres."); return; }
    setStep((current) => Math.min(3, current + 1));
  };
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError("");
    if (step < 3) { advance(); return; }
    if (!serviceId || title.trim().length < 5 || description.trim().length < 15) { setError("Revise o serviço, o título e a descrição antes de enviar."); setStep(!serviceId ? 1 : 2); return; }
    setPending(true);
    const details = Object.entries(fields).filter(([, value]) => value.trim()).map(([key, value]) => `${fieldLabels[key] ?? key}: ${value.trim()}`).join("\n");
    const fullDescription = `${description.trim()}${details ? `\n\nDetalhes do catálogo:\n${details}` : ""}`;
    try {
      const result = await api<{ id: string }>("tickets", { method: "POST", body: JSON.stringify({ serviceId, title: title.trim(), description: fullDescription, serviceFields: fields, impact, urgency, assetId: assetId || null, attachmentName: file?.name, attachmentMime: file?.type, attachmentData: fileData || null }) });
      onCreated(result.id);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível registrar."); }
    finally { setPending(false); }
  };
  const serviceNote = service?.approvalRule === "none" ? "Sem aprovação prévia" : service?.approvalRule === "security_escalation" ? "Encaminhamento imediato para Segurança" : "Pode exigir aprovação da liderança";
  return <Modal title="Abrir solicitação" eyebrow="PORTAL DO COLABORADOR" onClose={onClose} wide>
    <div className="request-stepper" aria-label="Etapas da solicitação">{[{ label: "Serviço", note: "Escolha o assunto" }, { label: "Detalhes", note: "Conte o que ocorreu" }, { label: "Encaminhamento", note: "Prioridade e ativo" }].map((item, index) => { const number = index + 1; return <div key={item.label} className={`request-step ${step === number ? "current" : step > number ? "complete" : ""}`}><span className="request-step-number">{step > number ? <Check size={14}/> : `0${number}`}</span><span><strong>{item.label}</strong><small>{item.note}</small></span>{index < 2 && <i/>}</div>; })}</div>
    <form onSubmit={submit} className="request-form">
      {step === 1 && <section className="request-stage request-stage-service"><div className="request-stage-heading"><span className="request-stage-icon"><Activity size={18}/></span><div><p className="eyebrow">PASSO 01 · CLASSIFICAR</p><h3>Qual assunto precisa de suporte?</h3><p>Escolha a opção mais próxima do que você precisa. A equipe certa recebe o contexto desde o início.</p></div></div>{services.length ? <div className="request-service-grid">{services.map((item, index) => { const Icon = requestServiceIcons[item.icon] ?? HardDrive; const chosen = serviceId === item.id; const note = item.approvalRule === "none" ? "Fluxo direto" : item.approvalRule === "security_escalation" ? "Prioridade de segurança" : "Pode exigir aprovação"; return <button type="button" key={item.id} aria-pressed={chosen} className={`request-service-choice service-tone-${index % 6} ${chosen ? "chosen" : ""}`} onClick={() => { setServiceId(item.id); setFields({}); setError(""); }}><span className="request-service-icon"><Icon size={21}/></span><span className="request-service-copy"><small>{item.category}</small><strong>{item.title}</strong><span>{item.description}</span></span><span className="request-service-meta"><BadgeCheck size={13}/>{note}</span>{chosen && <span className="request-service-check"><CheckCircle2 size={17}/></span>}</button>; })}</div> : <div className="loading-inline"><LoaderCircle className="spin"/>Carregando opções de serviço…</div>}</section>}
      {step === 2 && <section className="request-stage request-stage-details"><div className="request-stage-heading"><span className="request-stage-icon"><FilePlus2 size={18}/></span><div><p className="eyebrow">PASSO 02 · DESCREVER</p><h3>Ajude a equipe a entender o cenário</h3><p>Uma descrição clara reduz perguntas e acelera o atendimento.</p></div></div><div className="request-form-columns"><div className="form-main-col"><div className="selected-service-ribbon"><span className="selected-service-symbol"><CheckCircle2 size={18}/></span><span><small>{service?.category ?? "SERVIÇO"}</small><strong>{service?.title ?? "Serviço selecionado"}</strong></span><button type="button" className="text-action" onClick={() => setStep(1)}>Trocar</button></div><label>Título curto<input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Ex.: notebook reinicia ao conectar na VPN" minLength={5} maxLength={120} required /></label>{service?.fields.map((field) => <label key={field}>{fieldLabels[field] ?? field}<input value={fields[field] ?? ""} onChange={(event) => setFields((old) => ({ ...old, [field]: event.target.value }))} placeholder="Inclua um detalhe útil para a equipe" maxLength={240} /></label>)}<label>O que está acontecendo?<textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={5} placeholder="Descreva o que observou, desde quando e o que já tentou. Não inclua senhas ou dados de clientes." minLength={15} maxLength={3000} required /></label><div className="request-file-row"><label className="file-drop"><input type="file" accept="image/png,image/jpeg,image/webp,application/pdf,text/plain" onChange={(event) => void pickFile(event.target.files?.[0])}/><Upload size={19}/><span>{file ? <><strong>{file.name}</strong><small>{(file.size / 1024).toFixed(0)} KB · removido ao fechar</small></> : <><strong>Anexar evidência</strong><small>PNG, JPG, WebP, PDF ou TXT · até 240 KB</small></>}</span>{file ? <CheckCircle2 size={17}/> : <ImagePlus size={18}/>}</label>{file && <button type="button" className="button button-ghost button-small" onClick={() => { setFile(null); setFileData(""); }}>Remover</button>}</div></div><aside className="request-guidance-panel"><span className="request-guidance-orbit"><ShieldCheck size={26}/></span><p className="eyebrow">PARA UM BOM DIAGNÓSTICO</p><h4>Contexto útil, sem dados sensíveis.</h4><ul><li>Quando o problema começou?</li><li>O que mudou antes dele acontecer?</li><li>Quais passos você já tentou?</li></ul><div className="request-guidance-service"><span>ROTA DEFINIDA</span><strong>{serviceNote}</strong></div></aside></div></section>}
      {step === 3 && <section className="request-stage request-stage-routing"><div className="request-stage-heading"><span className="request-stage-icon"><ShieldCheck size={18}/></span><div><p className="eyebrow">PASSO 03 · ENCAMINHAR</p><h3>Qual o alcance e a urgência?</h3><p>A prioridade estimada ajuda a organizar a fila. A triagem técnica ainda pode ajustá-la.</p></div></div><div className="request-routing-grid"><div className="request-impact-groups">{[{ key: "impact", title: "Impacto percebido", helper: "Quem ou o que foi afetado?", value: impact, set: setImpact, options: impactOptions }, { key: "urgency", title: "Urgência", helper: "Quanto tempo a rotina consegue aguardar?", value: urgency, set: setUrgency, options: urgencyOptions }].map((group) => <fieldset className="request-choice-group" key={group.key}><legend>{group.title}</legend><p>{group.helper}</p><div>{group.options.map((option) => <button key={option.value} type="button" aria-pressed={group.value === option.value} className={`request-level-option ${group.value === option.value ? "chosen" : ""} level-${option.value}`} onClick={() => group.set(option.value)}><span>{option.code}</span><strong>{option.title}</strong><small>{option.detail}</small>{group.value === option.value && <CheckCircle2 size={15}/>}</button>)}</div></fieldset>)}</div><aside className="request-summary-panel"><div className={`priority-preview ${priorityPreview(impact, urgency).toLowerCase()}`}><span>PRIORIDADE ESTIMADA</span><strong>{priorityPreview(impact, urgency)}</strong><small>Calculada pela combinação de impacto e urgência.</small></div><label>Vincular equipamento<select value={assetId} onChange={(event) => setAssetId(event.target.value)}><option value="">Não se aplica</option>{assets.map((asset) => <option key={asset.id} value={asset.id}>{asset.code} · {asset.model}</option>)}</select></label>{selectedAsset && <div className="request-selected-asset"><img src={selectedAsset.imagePath} alt=""/><span><small>ATIVO RELACIONADO</small><strong>{selectedAsset.code}</strong><span>{selectedAsset.manufacturer} {selectedAsset.model}</span></span><HardDrive size={16}/></div>}<div className="requester-preview"><span>ABERTO POR</span><strong>{user.name}</strong><small>{user.department}</small></div><div className="request-final-summary"><span><CheckCircle2 size={14}/>Serviço</span><strong>{service?.title}</strong><span><CheckCircle2 size={14}/>Título</span><strong>{title}</strong></div></aside></div></section>}
      <div className="request-footer"><div className="request-footer-message">{error ? <p className="form-error" role="alert">{error}</p> : <span><ShieldAlert size={15}/>Nunca informe senha, código MFA ou dado de cliente.</span>}</div><div className="request-footer-actions"><button type="button" className="button button-ghost" onClick={step === 1 ? onClose : () => { setError(""); setStep((current) => Math.max(1, current - 1)); }}>{step === 1 ? "Cancelar" : <><ArrowLeft size={15}/>Voltar</>}</button>{step < 3 ? <button type="button" className="button button-primary" onClick={advance}>Continuar<ArrowRight size={16}/></button> : <button className="button button-primary" disabled={pending}>{pending ? <LoaderCircle className="spin" size={16}/> : <FilePlus2 size={16}/>}Enviar solicitação</button>}</div></div>
    </form>
  </Modal>;
}

export function ChangeRequestModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [values, setValues] = useState({ title: "", changeType: "Normal", description: "", justification: "", risk: "medium", impact: "", affectedSystems: "", rollbackPlan: "", windowStart: "", windowEnd: "" });
  const [pending, setPending] = useState(false); const [error, setError] = useState("");
  const update = (key: keyof typeof values, value: string) => setValues((old) => ({ ...old, [key]: value }));
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setPending(true); setError("");
    try { await api("changes", { method: "POST", body: JSON.stringify(values) }); onCreated(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível solicitar a mudança."); }
    finally { setPending(false); }
  };
  return <Modal title="Solicitar mudança técnica" eyebrow="CONTROLE DE MUDANÇAS" onClose={onClose} wide>
    <form className="change-form" onSubmit={submit}>
      <div className="form-2col"><label>Nome da mudança<input value={values.title} onChange={(e) => update("title", e.target.value)} placeholder="Ex.: Atualizar agente de inventário" minLength={5} required/></label><label>Tipo<select value={values.changeType} onChange={(e) => update("changeType", e.target.value)}><option>Normal</option><option>Padrão</option><option>Emergencial</option></select></label></div>
      <label>Descrição técnica<textarea value={values.description} onChange={(e) => update("description", e.target.value)} rows={3} minLength={20} required placeholder="O que será alterado e em quais etapas?"/></label>
      <div className="form-2col"><label>Justificativa<textarea value={values.justification} onChange={(e) => update("justification", e.target.value)} rows={3} minLength={12} required placeholder="Por que a mudança é necessária?"/></label><label>Impacto esperado<textarea value={values.impact} onChange={(e) => update("impact", e.target.value)} rows={3} minLength={8} required placeholder="Quem pode ser afetado e por quanto tempo?"/></label></div>
      <div className="form-3col"><label>Nível de risco<select value={values.risk} onChange={(e) => update("risk", e.target.value)}><option value="low">Baixo</option><option value="medium">Médio</option><option value="high">Alto · duas aprovações</option></select></label><label>Sistemas afetados<input value={values.affectedSystems} onChange={(e) => update("affectedSystems", e.target.value)} minLength={3} required placeholder="VPN · notebooks"/></label><label>Plano de reversão<input value={values.rollbackPlan} onChange={(e) => update("rollbackPlan", e.target.value)} minLength={12} required placeholder="Como voltar ao estado anterior"/></label></div>
      <div className="form-2col"><label>Início planejado<input type="datetime-local" value={values.windowStart} onChange={(e) => update("windowStart", e.target.value)} required/></label><label>Fim planejado<input type="datetime-local" value={values.windowEnd} onChange={(e) => update("windowEnd", e.target.value)} required/></label></div>
      <div className="approval-rule-banner"><ShieldAlert size={18}/><span>Risco alto exige aprovação de um gestor <strong>e</strong> um administrador. Nenhuma mudança executa antes da aprovação.</span></div>
      <div className="modal-actions"><div>{error && <p className="form-error">{error}</p>}</div><button type="button" className="button button-ghost" onClick={onClose}>Cancelar</button><button className="button button-primary" disabled={pending}>{pending ? <LoaderCircle className="spin" size={16}/> : <Check size={16}/>}Enviar para aprovação</button></div>
    </form>
  </Modal>;
}

export function AssetCreateModal({ onClose, onCreated, users }: { onClose: () => void; onCreated: () => void; users: { id: string; name: string; department: string }[] }) {
  const [value, setValue] = useState({ code: "", type: "Notebook", manufacturer: "", model: "", serialNumber: "", assigneeId: "", department: "Tecnologia", location: "", purchaseDate: new Date().toISOString().slice(0, 10), warrantyUntil: "", imagePath: "/assets/device-laptop.webp", notes: "" });
  const [pending, setPending] = useState(false); const [error, setError] = useState("");
  const update = (key: keyof typeof value, text: string) => setValue((old) => ({ ...old, [key]: text }));
  const imageOptions: Record<string, string> = { Notebook: "/assets/device-laptop.webp", Celular: "/assets/device-phone.webp", Monitor: "/assets/device-monitor.webp", Headset: "/assets/device-headset.webp", "Teclado e mouse": "/assets/device-keyboard.webp", "Dock USB-C": "/assets/device-dock.webp" };
  const submit = async (event: React.FormEvent<HTMLFormElement>) => { event.preventDefault(); setPending(true); setError(""); try { await api("assets", { method: "POST", body: JSON.stringify(value) }); onCreated(); } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível cadastrar."); } finally { setPending(false); } };
  return <Modal title="Cadastrar ativo" eyebrow="INVENTÁRIO DE TECNOLOGIA" onClose={onClose} wide>
    <form className="asset-form" onSubmit={submit}>
      <div className="asset-image-picker"><img src={imageOptions[value.type] ?? value.imagePath} alt={`Prévia de ${value.type}`}/><div><span className="eyebrow">FOTO DE REFERÊNCIA</span><p>Escolha a família do equipamento para manter o inventário visual.</p><select value={value.type} onChange={(e) => { update("type", e.target.value); update("imagePath", imageOptions[e.target.value]); }}><option>Notebook</option><option>Celular</option><option>Monitor</option><option>Headset</option><option>Teclado e mouse</option><option>Dock USB-C</option></select></div></div>
      <div className="form-2col"><label>Código de patrimônio<input value={value.code} onChange={(e) => update("code", e.target.value.toUpperCase())} required placeholder="AT-NT-022"/></label><label>Número de série<input value={value.serialNumber} onChange={(e) => update("serialNumber", e.target.value)} required/></label></div>
      <div className="form-2col"><label>Fabricante<input value={value.manufacturer} onChange={(e) => update("manufacturer", e.target.value)} required/></label><label>Modelo<input value={value.model} onChange={(e) => update("model", e.target.value)} required/></label></div>
      <div className="form-3col"><label>Responsável<select value={value.assigneeId} onChange={(e) => update("assigneeId", e.target.value)}><option value="">Sem responsável</option>{users.map((person) => <option key={person.id} value={person.id}>{person.name} · {person.department}</option>)}</select></label><label>Setor<input value={value.department} onChange={(e) => update("department", e.target.value)} required/></label><label>Localização<input value={value.location} onChange={(e) => update("location", e.target.value)} required/></label></div>
      <div className="form-2col"><label>Data de aquisição<input type="date" value={value.purchaseDate} onChange={(e) => update("purchaseDate", e.target.value)} required/></label><label>Garantia até<input type="date" value={value.warrantyUntil} onChange={(e) => update("warrantyUntil", e.target.value)}/></label></div>
      <label>Observações<textarea value={value.notes} onChange={(e) => update("notes", e.target.value)} rows={2}/></label>
      <div className="modal-actions"><div>{error && <p className="form-error">{error}</p>}</div><button type="button" className="button button-ghost" onClick={onClose}>Cancelar</button><button className="button button-primary" disabled={pending}>{pending ? <LoaderCircle className="spin" size={16}/> : <ImagePlus size={16}/>}Adicionar ao inventário</button></div>
    </form>
  </Modal>;
}

