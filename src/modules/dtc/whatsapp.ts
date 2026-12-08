import { toast } from "sonner";
import type { KnowledgeTransitionDocument } from "./types";

export interface DtcWhatsappContact {
  name: string;
  phone: string;
  role?: string;
}

/** Coleta todos os contatos com nome/telefone do DTC (Contato Principal + Equipe Local). */
export function collectDtcWhatsappContacts(
  doc: KnowledgeTransitionDocument,
): DtcWhatsappContact[] {
  const seen = new Set<string>();
  const contacts: DtcWhatsappContact[] = [];

  const pushContact = (name?: string, phone?: string, role?: string) => {
    const cleanName = (name || "").trim();
    const cleanPhone = (phone || "").trim();
    if (!cleanName && !cleanPhone) return;
    const key = `${cleanName.toLowerCase()}|${cleanPhone.replace(/\D/g, "")}`;
    if (seen.has(key)) return;
    seen.add(key);
    contacts.push({
      name: cleanName || "Contato",
      phone: cleanPhone,
      role: (role || "").trim() || undefined,
    });
  };

  if (doc.clientResponsible) {
    pushContact(doc.clientResponsible, doc.clientResponsiblePhone, "Responsável");
  }

  for (const member of doc.localTeam || []) {
    if (member.name && (member.phone || member.isKeyUser)) {
      pushContact(
        member.name,
        member.phone,
        member.isKeyUser ? "Key User" : member.role,
      );
    }
  }

  return contacts;
}

/** Abre conversa direta no WhatsApp para o telefone informado. */
export function openWhatsappDirectChat(phone?: string | null): void {
  if (!phone) return;
  const digits = phone.replace(/\D/g, "");
  if (!digits) return;
  const formatted = digits.length <= 11 ? `55${digits}` : digits;
  window.open(`https://wa.me/${formatted}`, "_blank", "noopener,noreferrer");
}

function sanitizeFileSlug(value: string): string {
  return (value || "cartorio")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\w-]+/g, "_")
    .replace(/_+/g, "_")
    .toLowerCase()
    .slice(0, 60);
}

/** Baixa arquivo único `.vcf` (vCard 3.0) para importação rápida no celular. */
export function exportDtcContactsVcf(
  serventia: string,
  contacts: DtcWhatsappContact[],
): void {
  const valid = contacts.filter((c) => c.name);
  if (valid.length === 0) {
    toast.error("Nenhum contato cadastrado para exportar.");
    return;
  }

  const prefix = `DTC - ${serventia || "Cartório"}`;
  const vcardText = valid
    .map(
      (c) =>
        `BEGIN:VCARD\r\nVERSION:3.0\r\nFN:${prefix} - ${c.name}\r\nTEL;TYPE=CELL,VOICE:${c.phone || ""}\r\nEND:VCARD\r\n`,
    )
    .join("");

  const blob = new Blob([vcardText], { type: "text/vcard;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `contatos_dtc_${sanitizeFileSlug(serventia)}.vcf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast.success(`${valid.length} contato(s) exportado(s) em .vcf.`);
}

/** Baixa arquivo `.zip` com um `.vcf` separado por contato (ideal para importação no PC). */
export async function exportDtcContactsZip(
  serventia: string,
  contacts: DtcWhatsappContact[],
): Promise<void> {
  const valid = contacts.filter((c) => c.name);
  if (valid.length === 0) {
    toast.error("Nenhum contato cadastrado para exportar.");
    return;
  }

  const prefix = `DTC - ${serventia || "Cartório"}`;
  try {
    const JSZip = (await import("jszip")).default;
    const zip = new JSZip();

    valid.forEach((c) => {
      const safeFile = `${prefix} - ${c.name}.vcf`.replace(/[\\/:*?"<>|]/g, "_");
      const content = `BEGIN:VCARD\r\nVERSION:3.0\r\nFN:${prefix} - ${c.name}\r\nTEL;TYPE=CELL,VOICE:${c.phone || ""}\r\nEND:VCARD\r\n`;
      zip.file(safeFile, content);
    });

    const blob = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `contatos_dtc_${sanitizeFileSlug(serventia)}.zip`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success(`ZIP com ${valid.length} contato(s) baixado.`);
  } catch (err) {
    console.error("Erro ao gerar ZIP de contatos:", err);
    toast.error("Não foi possível gerar o arquivo ZIP de contatos.");
  }
}

/** Copia a lista formatada de nomes e telefones para a área de transferência. */
export async function copyDtcContactsPhones(
  contacts: DtcWhatsappContact[],
): Promise<void> {
  const lines = contacts
    .filter((c) => c.name && c.phone)
    .map((c) => `${c.name}${c.role ? ` (${c.role})` : ""} - ${c.phone}`);

  if (lines.length === 0) {
    toast.error("Nenhum contato com telefone cadastrado para copiar.");
    return;
  }

  try {
    await navigator.clipboard.writeText(lines.join("\n"));
    toast.success(`${lines.length} contato(s) copiado(s).`);
  } catch {
    toast.error("Não foi possível copiar os contatos.");
  }
}

/** Abre compartilhamento da lista de contatos diretamente no WhatsApp. */
export function shareDtcContactsWhatsapp(
  serventia: string,
  contacts: DtcWhatsappContact[],
): void {
  const valid = contacts.filter((c) => c.name);
  if (valid.length === 0) {
    toast.error("Nenhum contato cadastrado para compartilhar.");
    return;
  }

  const lines = valid.map(
    (c) =>
      `• *${c.name}*${c.role ? ` (${c.role})` : ""}: ${c.phone || "Sem telefone"}`,
  );
  const msg = `*Grupo Pós-Implantação:* ${serventia || "Serventia"}\n\n*Contatos cadastrados no DTC:*\n${lines.join("\n")}`;
  window.open(
    `https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`,
    "_blank",
    "noopener,noreferrer",
  );
}
