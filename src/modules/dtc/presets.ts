import { normalizeSystemType } from "@/utils/projectSpecialty";
import { plainTextToLexicalJson } from "@/lib/lexical";
import type { DtcMovementMetric, DtcSituationTopic } from "./types";

/**
 * Indica se o sistema do projeto já possui indicadores de Movimentações Pós-Virada
 * oficialmente padronizados (no momento, Orion REG está finalizado; Orion TN e PRO
 * permanecem com estrutura flexível aguardando definição dos indicadores oficiais).
 */
export function isMovementPresetStandardized(systemType?: string | null): boolean {
  return normalizeSystemType(systemType) === "Orion REG";
}

/**
 * Retorna os indicadores padrão de "Movimentações Pós-Virada" de acordo com o sistema do projeto.
 * Estruturado por família Orion para evolução independente de cada módulo.
 */
export function getMovementPresetForSystem(systemType?: string | null): DtcMovementMetric[] {
  const normalized = normalizeSystemType(systemType);

  if (normalized === "Orion REG") {
    return [
      { id: "reg-td-recep", label: "Títulos Recepcionados de TD", value: 0, variant: "primary" },
      { id: "reg-pj-recep", label: "Títulos Recepcionados de PJ", value: 0, variant: "dark" },
      { id: "reg-td-reg", label: "Títulos Registrados de TD", value: 0, variant: "muted" },
      { id: "reg-pj-reg", label: "Títulos Registrados de PJ", value: 0, variant: "primary" },
      { id: "reg-pj-dev", label: "Títulos Devolvidos de PJ", value: 0, variant: "muted" },
      { id: "reg-cert", label: "Pedidos de Certidão - Recepcionados e Lançados TD e PJ", value: 0, variant: "primary" },
    ];
  }

  if (normalized === "Orion TN") {
    return [
      { id: "tn-escrituras", label: "Escrituras Lavradas", value: 0, variant: "primary" },
      { id: "tn-procuracoes", label: "Procurações", value: 0, variant: "dark" },
      { id: "tn-firmas", label: "Reconhecimentos de Firma", value: 0, variant: "muted" },
      { id: "tn-autenticacoes", label: "Autenticações", value: 0, variant: "primary" },
      { id: "tn-certidoes", label: "Certidões Emitidas", value: 0, variant: "dark" },
    ];
  }

  if (normalized === "Orion PRO") {
    return [
      { id: "pro-protocolados", label: "Títulos Protocolados", value: 0, variant: "primary" },
      { id: "pro-intimacoes", label: "Intimações Expedidas", value: 0, variant: "dark" },
      { id: "pro-pagamentos", label: "Pagamentos / Quitações", value: 0, variant: "muted" },
      { id: "pro-protestos", label: "Protestos Lavrados", value: 0, variant: "primary" },
      { id: "pro-cancel-cert", label: "Cancelamentos e Certidões", value: 0, variant: "dark" },
    ];
  }

  return [
    { id: "gen-recep", label: "Atos Recepcionados", value: 0, variant: "primary" },
    { id: "gen-concl", label: "Atos Concluídos", value: 0, variant: "dark" },
    { id: "gen-cert", label: "Certidões Emitidas", value: 0, variant: "muted" },
  ];
}

/**
 * Tópicos iniciais limpos da seção Situação da Implantação, prontos para o RichTextEditor.
 */
export function getDefaultSituationTopics(): DtcSituationTopic[] {
  const emptyDoc = plainTextToLexicalJson("");
  return [
    { id: "sit-contexto", title: "1. Contexto Geral e Atividades", content: emptyDoc },
    { id: "sit-conversao", title: "2. Conversão de Dados", content: emptyDoc },
    { id: "sit-implantacao", title: "3. Implantação do Sistema", content: emptyDoc },
    { id: "sit-observacoes", title: "4. Observações", content: emptyDoc },
    { id: "sit-escreventes", title: "5. Escreventes", content: emptyDoc },
  ];
}

/**
 * Especialistas de Pós-Implantação por família de sistema (CONHECIMENTO_PROCESSOS_E_OPERACAO_HUB.md).
 */
export function getPostSpecialistsBySystem(systemType?: string | null): string[] {
  const normalized = normalizeSystemType(systemType);

  if (normalized === "Orion REG") {
    return ["Julio Araujo", "Luiz Lucente", "Romario Lima"];
  }
  if (normalized === "Orion PRO") {
    return ["Marcos Fernandes", "Tiago Fanti", "Bruna Pomini"];
  }
  if (normalized === "Orion TN" || normalized === "Modelos TN") {
    return ["Erik Marques", "Henrique Troiano", "Carlos Neves", "Carlos Silva"];
  }
  return [];
}

export const DTC_PRODUCT_OPTIONS = [
  "Orion TN",
  "Orion PRO",
  "Orion REG",
  "Modelos TN",
  "LCW",
  "SGA",
  "On Hand",
  "Orion GED",
  "Library",
  "e-Recepção",
  "e-Qualificação",
  "Cartflow",
  "Outro",
] as const;

export const DTC_DEPARTMENT_OPTIONS = [
  "Notas",
  "Firmas",
  "Recepção / Triagem",
  "Protesto",
  "Registro Civil",
  "Registro de Imóveis",
  "RTD / PJ",
  "Administrativo",
  "Financeiro",
  "TI / Suporte",
  "Outro",
] as const;

export const DTC_PENDING_STATUS_OPTIONS = [
  "Pendente",
  "Em andamento",
  "Resolvido",
  "Cancelado",
] as const;

export const DTC_SATISFACTION_LABELS = [
  "",
  "Ruim",
  "Regular",
  "Bom",
  "Muito bom",
  "Excelente",
] as const;
