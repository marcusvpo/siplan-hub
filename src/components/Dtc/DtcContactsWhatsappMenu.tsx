import React from "react";
import { Copy, Download, MessageSquare, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  collectDtcWhatsappContacts,
  copyDtcContactsPhones,
  exportDtcContactsVcf,
  exportDtcContactsZip,
  shareDtcContactsWhatsapp,
  type KnowledgeTransitionDocument,
} from "@/modules/dtc";

interface DtcContactsWhatsappMenuProps {
  doc: KnowledgeTransitionDocument;
  serventia: string;
}

export function DtcContactsWhatsappMenu({
  doc,
  serventia,
}: DtcContactsWhatsappMenuProps) {
  const contacts = React.useMemo(() => collectDtcWhatsappContacts(doc), [doc]);

  if (contacts.length === 0) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          title="Ações WhatsApp para contatos do cartório"
          className="h-9 shrink-0 whitespace-nowrap gap-1.5 border-emerald-500/30 text-xs font-medium text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-400 sm:h-8"
        >
          <MessageSquare className="h-3.5 w-3.5" />
          WhatsApp ({contacts.length})
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60 text-xs">
        <DropdownMenuLabel className="text-[11px]">
          Contatos do Cartório ({contacts.length})
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() => exportDtcContactsVcf(serventia, contacts)}
          className="cursor-pointer gap-2"
        >
          <Download className="h-3.5 w-3.5 text-primary" />
          Baixar .vcf único (Celular)
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => void exportDtcContactsZip(serventia, contacts)}
          className="cursor-pointer gap-2"
        >
          <Download className="h-3.5 w-3.5 text-primary" />
          Baixar .zip separados (PC)
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => void copyDtcContactsPhones(contacts)}
          className="cursor-pointer gap-2"
        >
          <Copy className="h-3.5 w-3.5 text-primary" />
          Copiar lista de telefones
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => shareDtcContactsWhatsapp(serventia, contacts)}
          className="cursor-pointer gap-2"
        >
          <Share2 className="h-3.5 w-3.5 text-emerald-600" />
          Enviar lista no WhatsApp
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
