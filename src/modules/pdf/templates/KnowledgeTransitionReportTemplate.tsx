import React from "react";
import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { richTextToPlainText } from "@/lib/lexical";
import {
  DTC_ATTACHMENT_CATEGORY_LABELS,
  DTC_SATISFACTION_LABELS,
  deriveKeyUsersFromTeam,
  formatDateBr,
  formatPeriodBr,
  getPostSpecialistsBySystem,
} from "@/modules/dtc";
import type {
  DtcSignedAttachment,
  KnowledgeTransitionDocument,
} from "@/modules/dtc";
import type { ProjectV2 } from "@/types/ProjectV2";
import { PdfFooter } from "../components/PdfFooter";
import { PdfHeader } from "../components/PdfHeader";
import { basePdfStyles } from "../styles/base";
import { pdfTokens } from "../styles/tokens";

export interface KnowledgeTransitionReportTemplateProps {
  doc: KnowledgeTransitionDocument;
  project: ProjectV2;
  signedAttachments?: DtcSignedAttachment[];
  postSpecialists?: string[];
}

const styles = StyleSheet.create({
  metaGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: pdfTokens.spacing.md,
  },
  metaCard: {
    width: "48.8%",
    backgroundColor: pdfTokens.colors.surface,
    borderWidth: 1,
    borderColor: pdfTokens.colors.border,
    borderLeftWidth: 3,
    borderLeftColor: pdfTokens.colors.primary,
    borderRadius: pdfTokens.radii.sm,
    padding: 8,
  },
  metaLabel: {
    fontFamily: pdfTokens.fonts.familyBold,
    fontSize: pdfTokens.fontSizes.xxs,
    color: pdfTokens.colors.textMuted,
    textTransform: "uppercase",
    marginBottom: 2,
  },
  metaValue: {
    fontFamily: pdfTokens.fonts.familyBold,
    fontSize: pdfTokens.fontSizes.sm,
    color: pdfTokens.colors.text,
  },
  accessGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: pdfTokens.spacing.md,
  },
  accessCard: {
    width: "48.8%",
    borderWidth: 1,
    borderColor: pdfTokens.colors.border,
    borderRadius: pdfTokens.radii.sm,
    overflow: "hidden",
    backgroundColor: pdfTokens.colors.surface,
  },
  accessHeader: {
    backgroundColor: pdfTokens.colors.primary,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  accessHeaderText: {
    fontFamily: pdfTokens.fonts.familyBold,
    fontSize: pdfTokens.fontSizes.xs,
    color: "#ffffff",
    textTransform: "uppercase",
  },
  accessRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderBottomWidth: 0.5,
    borderBottomColor: pdfTokens.colors.border,
    gap: 6,
  },
  accessRowLabel: {
    fontFamily: pdfTokens.fonts.familyBold,
    fontSize: pdfTokens.fontSizes.xs,
    color: pdfTokens.colors.textMuted,
    width: "34%",
  },
  accessRowValue: {
    fontSize: pdfTokens.fontSizes.xs,
    color: pdfTokens.colors.text,
    width: "66%",
    textAlign: "right",
  },
  topicCard: {
    backgroundColor: pdfTokens.colors.surface,
    borderWidth: 1,
    borderColor: pdfTokens.colors.border,
    borderLeftWidth: 3,
    borderLeftColor: pdfTokens.colors.primary,
    borderRadius: pdfTokens.radii.sm,
    padding: 9,
    marginBottom: 8,
  },
  topicTitle: {
    fontFamily: pdfTokens.fonts.familyBold,
    fontSize: pdfTokens.fontSizes.sm,
    color: pdfTokens.colors.navy,
    marginBottom: 4,
  },
  topicBody: {
    fontSize: pdfTokens.fontSizes.xs,
    color: pdfTokens.colors.text,
    lineHeight: 1.45,
  },
  kpiGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 8,
  },
  kpiCard: {
    width: "31.8%",
    borderRadius: pdfTokens.radii.sm,
    padding: 10,
    backgroundColor: pdfTokens.colors.primary,
  },
  kpiCardDark: {
    backgroundColor: pdfTokens.colors.navyLight,
  },
  kpiCardMuted: {
    backgroundColor: pdfTokens.colors.textMuted,
  },
  kpiValue: {
    fontFamily: pdfTokens.fonts.familyBold,
    fontSize: 18,
    color: "#ffffff",
    marginBottom: 2,
  },
  kpiLabel: {
    fontFamily: pdfTokens.fonts.familyBold,
    fontSize: pdfTokens.fontSizes.xxs,
    color: "#f8fafc",
    textTransform: "uppercase",
  },
  callout: {
    backgroundColor: pdfTokens.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: pdfTokens.colors.border,
    borderLeftWidth: 3,
    borderLeftColor: pdfTokens.colors.primary,
    borderRadius: pdfTokens.radii.sm,
    padding: 8,
    marginBottom: pdfTokens.spacing.md,
  },
  calloutText: {
    fontSize: pdfTokens.fontSizes.xs,
    color: pdfTokens.colors.text,
    lineHeight: 1.4,
  },
  teamGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: pdfTokens.spacing.md,
  },
  teamCard: {
    width: "48.8%",
    borderWidth: 1,
    borderColor: pdfTokens.colors.border,
    borderRadius: pdfTokens.radii.sm,
    padding: 8,
    backgroundColor: pdfTokens.colors.surface,
  },
  teamName: {
    fontFamily: pdfTokens.fonts.familyBold,
    fontSize: pdfTokens.fontSizes.sm,
    color: pdfTokens.colors.navy,
  },
  teamRole: {
    fontFamily: pdfTokens.fonts.familyBold,
    fontSize: pdfTokens.fontSizes.xxs,
    color: pdfTokens.colors.primary,
    textTransform: "uppercase",
    marginBottom: 4,
    marginTop: 1,
  },
  teamDesc: {
    fontSize: pdfTokens.fontSizes.xs,
    color: pdfTokens.colors.textMuted,
    lineHeight: 1.4,
  },
  positiveItem: {
    backgroundColor: pdfTokens.colors.surface,
    borderWidth: 1,
    borderColor: pdfTokens.colors.border,
    borderLeftWidth: 3,
    borderLeftColor: pdfTokens.colors.primary,
    borderRadius: pdfTokens.radii.sm,
    padding: 7,
    marginBottom: 5,
  },
  positiveText: {
    fontSize: pdfTokens.fontSizes.xs,
    color: pdfTokens.colors.text,
    lineHeight: 1.4,
  },
});

export const KnowledgeTransitionReportTemplate: React.FC<
  KnowledgeTransitionReportTemplateProps
> = ({ doc, project, signedAttachments = [], postSpecialists }) => {
  const serventia = (project.clientName || "Serventia").trim();
  const systemBase = (project.systemType || "Sistema").trim();
  const systemFull = doc.submodule?.trim()
    ? `${systemBase} — ${doc.submodule.trim()}`
    : systemBase;
  const responsible = (
    project.stages?.implementation?.phase1?.responsible ||
    project.responsibleImplementation ||
    project.projectLeader ||
    "Não definido"
  ).trim();
  const deliveryBr = formatDateBr(doc.deliveryDate) || "Não informada";
  const postPeriod = formatPeriodBr(doc.postStartDate, doc.postEndDate) || "Não definido";
  const movementsPeriod =
    formatPeriodBr(doc.movementsPeriodStart, doc.movementsPeriodEnd) || "Não informado";
  const keyUsers = deriveKeyUsersFromTeam(doc.localTeam) || "Não definido";
  const specialists =
    postSpecialists && postSpecialists.length > 0
      ? postSpecialists
      : getPostSpecialistsBySystem(project.systemType);
  const finalPlain =
    richTextToPlainText(doc.finalConsiderations) || "Sem considerações registradas.";

  return (
    <Document
      title={`Documento de Transição - ${systemBase} - ${serventia}`}
      author="Siplan HUB"
    >
      <Page size="A4" style={basePdfStyles.page}>
        <PdfHeader
          title={`Documento de Transição — ${systemFull}`}
          subtitle={`Passagem de bastão para Pós-Implantação (${postPeriod}) e Help Desk (0800)`}
          clientName={serventia}
          projectName={project.ticketNumber ? `Chamado #${project.ticketNumber}` : undefined}
          moduleName="Siplan HUB · Implantação"
          badge="Oficial"
        />

        {/* Documentos Assinados Anexados (RAT, Migração, Treinamentos) */}
        {signedAttachments.length > 0 && (
          <View style={basePdfStyles.section}>
            <Text style={basePdfStyles.sectionTitle}>
              Documentos Assinados Anexados ({signedAttachments.length})
            </Text>
            <View style={styles.metaGrid}>
              {signedAttachments.map((att) => (
                <View key={att.id} style={styles.metaCard} wrap={false}>
                  <Text style={styles.metaLabel}>
                    {DTC_ATTACHMENT_CATEGORY_LABELS[att.category] || "Documento"}
                  </Text>
                  <Text style={styles.metaValue}>{att.label || att.name}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* 01. Dados Complementares & Sistema */}
        <View style={basePdfStyles.section}>
          <Text style={basePdfStyles.sectionTitle}>
            01. Dados Complementares &amp; Sistema
          </Text>
          <View style={styles.metaGrid}>
            <View style={styles.metaCard}>
              <Text style={styles.metaLabel}>Responsável / Implantador</Text>
              <Text style={styles.metaValue}>{responsible}</Text>
            </View>
            <View style={styles.metaCard}>
              <Text style={styles.metaLabel}>Apoio</Text>
              <Text style={styles.metaValue}>{doc.supportTeam || "—"}</Text>
            </View>
            <View style={styles.metaCard}>
              <Text style={styles.metaLabel}>Sistema e Versão Instalada</Text>
              <Text style={styles.metaValue}>
                {systemFull}
                {doc.installedVersion ? ` · ${doc.installedVersion}` : ""}
              </Text>
            </View>
            <View style={styles.metaCard}>
              <Text style={styles.metaLabel}>Data de Entrega</Text>
              <Text style={styles.metaValue}>{deliveryBr}</Text>
            </View>
            <View style={styles.metaCard}>
              <Text style={styles.metaLabel}>Conversão de Dados</Text>
              <Text style={styles.metaValue}>
                {doc.conversionSummary || "Não informada"}
              </Text>
            </View>
            <View style={styles.metaCard}>
              <Text style={styles.metaLabel}>Pós-Implantação (10 dias úteis)</Text>
              <Text style={styles.metaValue}>{postPeriod}</Text>
            </View>
          </View>
        </View>

        {/* 02. Dados do Cliente */}
        <View style={basePdfStyles.section}>
          <Text style={basePdfStyles.sectionTitle}>02. Dados do Cliente</Text>
          <View style={styles.metaGrid}>
            <View style={styles.metaCard}>
              <Text style={styles.metaLabel}>Oficial</Text>
              <Text style={styles.metaValue}>{doc.clientOficial || "Não informado"}</Text>
            </View>
            {doc.clientResponsible ? (
              <View style={styles.metaCard}>
                <Text style={styles.metaLabel}>Contato Principal</Text>
                <Text style={styles.metaValue}>
                  {doc.clientResponsible}
                  {doc.clientResponsiblePhone ? ` · ${doc.clientResponsiblePhone}` : ""}
                </Text>
              </View>
            ) : null}
            <View style={styles.metaCard}>
              <Text style={styles.metaLabel}>Key Users</Text>
              <Text style={styles.metaValue}>{keyUsers}</Text>
            </View>
            <View style={styles.metaCard}>
              <Text style={styles.metaLabel}>Telefone</Text>
              <Text style={styles.metaValue}>{doc.clientPhone || "Não informado"}</Text>
            </View>
            <View style={styles.metaCard}>
              <Text style={styles.metaLabel}>E-mail</Text>
              <Text style={styles.metaValue}>{doc.clientEmail || "Não informado"}</Text>
            </View>
          </View>
        </View>

        {/* 03. Acessos & Credenciais (Modelo único completo, sem censura) */}
        <View style={basePdfStyles.section}>
          <Text style={basePdfStyles.sectionTitle}>03. Acessos &amp; Credenciais</Text>
          {doc.accessCards.length === 0 ? (
            <Text style={basePdfStyles.textMuted}>
              Nenhum acesso cadastrado para este projeto.
            </Text>
          ) : (
            <View style={styles.accessGrid}>
              {doc.accessCards.map((card) => (
                <View key={card.id} style={styles.accessCard} wrap={false}>
                  <View style={styles.accessHeader}>
                    <Text style={styles.accessHeaderText}>{card.title}</Text>
                  </View>
                  {card.rows.map((row) => (
                    <View key={row.id} style={styles.accessRow}>
                      <Text style={styles.accessRowLabel}>{row.label}</Text>
                      <Text style={styles.accessRowValue}>{row.value || "—"}</Text>
                    </View>
                  ))}
                </View>
              ))}
            </View>
          )}
        </View>

        {/* 04. Situação da Implantação */}
        <View style={basePdfStyles.section}>
          <Text style={basePdfStyles.sectionTitle}>04. Situação da Implantação</Text>
          {doc.situationTopics.map((topic) => {
            const plain = richTextToPlainText(topic.content) || "Sem detalhamento registrado.";
            return (
              <View key={topic.id} style={styles.topicCard} wrap={false}>
                <Text style={styles.topicTitle}>{topic.title}</Text>
                <Text style={styles.topicBody}>{plain}</Text>
              </View>
            );
          })}
          {(doc.dailyLogs || []).length > 0 && (
            <View style={styles.callout} wrap={false}>
              <Text style={styles.topicTitle}>Acompanhamento Diário</Text>
              {doc.dailyLogs.map((log) => (
                <Text key={log.id} style={styles.calloutText}>
                  • {log.date ? formatDateBr(log.date) : "Sem data"}: {log.description}
                </Text>
              ))}
            </View>
          )}
        </View>

        {/* 05. Movimentações Pós-Virada */}
        <View style={basePdfStyles.section}>
          <Text style={basePdfStyles.sectionTitle}>05. Movimentações Pós-Virada</Text>
          <View style={styles.kpiGrid}>
            {doc.movementsMetrics.map((metric) => (
              <View
                key={metric.id}
                style={[
                  styles.kpiCard,
                  metric.variant === "dark"
                    ? styles.kpiCardDark
                    : metric.variant === "muted"
                      ? styles.kpiCardMuted
                      : {},
                ]}
                wrap={false}
              >
                <Text style={styles.kpiValue}>{metric.value}</Text>
                <Text style={styles.kpiLabel}>{metric.label}</Text>
              </View>
            ))}
          </View>
          <View style={styles.callout}>
            <Text style={styles.calloutText}>
              Período apurado: {movementsPeriod}
              {doc.movementsNotes?.trim() ? `\n${doc.movementsNotes.trim()}` : ""}
            </Text>
          </View>
        </View>

        {/* 06. Equipe Local da Serventia */}
        <View style={basePdfStyles.section}>
          <Text style={basePdfStyles.sectionTitle}>06. Equipe Local da Serventia</Text>
          {doc.localTeam.length === 0 ? (
            <Text style={basePdfStyles.textMuted}>
              Nenhum colaborador local registrado.
            </Text>
          ) : (
            <View style={styles.teamGrid}>
              {doc.localTeam.map((member) => (
                <View key={member.id} style={styles.teamCard} wrap={false}>
                  <Text style={styles.teamName}>
                    {member.name || "Colaborador"}
                    {member.isKeyUser ? " (Key User)" : ""}
                  </Text>
                  <Text style={styles.teamRole}>
                    {[member.role || "Equipe Local", member.department, member.phone]
                      .filter(Boolean)
                      .join(" · ")}
                  </Text>
                  <Text style={styles.teamDesc}>{member.description || "—"}</Text>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* 07. Pontos Positivos & Ganhos Operacionais */}
        <View style={basePdfStyles.section}>
          <Text style={basePdfStyles.sectionTitle}>
            07. Pontos Positivos &amp; Ganhos Operacionais
          </Text>
          {doc.positivePoints.filter((p) => p.trim()).length === 0 &&
          (doc.operationalGains || []).length === 0 ? (
            <Text style={basePdfStyles.textMuted}>
              Nenhum ponto positivo ou ganho operacional registrado.
            </Text>
          ) : (
            <>
              {doc.positivePoints
                .filter((p) => p.trim())
                .map((point, idx) => (
                  <View key={`pos-${idx}`} style={styles.positiveItem} wrap={false}>
                    <Text style={styles.positiveText}>• {point.trim()}</Text>
                  </View>
                ))}
              {(doc.operationalGains || []).map((gain) => {
                const meta = [gain.product, gain.department].filter(Boolean).join(" · ");
                const desc = richTextToPlainText(gain.description);
                return (
                  <View key={gain.id} style={styles.topicCard} wrap={false}>
                    <Text style={styles.topicTitle}>
                      {gain.title || "Ganho Operacional"}
                      {meta ? ` (${meta})` : ""}
                    </Text>
                    {desc ? <Text style={styles.topicBody}>{desc}</Text> : null}
                  </View>
                );
              })}
            </>
          )}
        </View>

        {/* 08. Pendências, Sugestões & Chamados (0800) */}
        {((doc.pendingItems || []).length > 0 ||
          (doc.improvementSuggestions || []).length > 0 ||
          (doc.pendingTickets || []).length > 0) && (
          <View style={basePdfStyles.section}>
            <Text style={basePdfStyles.sectionTitle}>
              08. Pendências, Sugestões &amp; Chamados (0800)
            </Text>
            {(doc.pendingItems || []).map((p) => {
              const meta = [
                p.status || "Pendente",
                p.product,
                p.department,
                p.assignedTo ? `Resp.: ${p.assignedTo}` : "",
              ]
                .filter(Boolean)
                .join(" · ");
              const desc = richTextToPlainText(p.description);
              return (
                <View key={p.id} style={styles.topicCard} wrap={false}>
                  <Text style={styles.topicTitle}>
                    [Pendência · {meta}] {p.title || "Pendência"}
                  </Text>
                  {desc ? <Text style={styles.topicBody}>{desc}</Text> : null}
                </View>
              );
            })}
            {(doc.improvementSuggestions || []).map((s) => {
              const meta = [s.product, s.department].filter(Boolean).join(" · ");
              const desc = richTextToPlainText(s.description);
              return (
                <View key={s.id} style={styles.topicCard} wrap={false}>
                  <Text style={styles.topicTitle}>
                    [Sugestão{meta ? ` · ${meta}` : ""}] {s.title || "Sugestão de Melhoria"}
                  </Text>
                  {desc ? <Text style={styles.topicBody}>{desc}</Text> : null}
                </View>
              );
            })}
            {(doc.pendingTickets || []).map((t) => (
              <View key={t.id} style={styles.positiveItem} wrap={false}>
                <Text style={styles.positiveText}>
                  Chamado #{t.number || "N/A"} (
                  {t.status === "closed"
                    ? "Resolvido"
                    : t.status === "in_progress"
                      ? "Em Tratativa"
                      : "Aberto"}
                  ): {t.description || "Sem descrição"}
                </Text>
              </View>
            ))}
          </View>
        )}

        {/* 08/09. Considerações Finais */}
        <View style={basePdfStyles.section}>
          <Text style={basePdfStyles.sectionTitle}>
            {(doc.pendingItems || []).length > 0 ||
            (doc.improvementSuggestions || []).length > 0 ||
            (doc.pendingTickets || []).length > 0
              ? "09"
              : "08"}
            . Considerações Finais
          </Text>
          {typeof doc.clientSatisfactionScore === "number" &&
            doc.clientSatisfactionScore > 0 && (
              <View style={styles.callout} wrap={false}>
                <Text style={styles.calloutText}>
                  Satisfação do Cliente: {doc.clientSatisfactionScore}/5 (
                  {DTC_SATISFACTION_LABELS[doc.clientSatisfactionScore] || ""})
                </Text>
              </View>
            )}
          <View style={styles.callout} wrap={false}>
            <Text style={styles.calloutText}>{finalPlain}</Text>
          </View>
          <View style={styles.metaGrid}>
            <View style={styles.metaCard}>
              <Text style={styles.metaLabel}>Período Pós-Implantação</Text>
              <Text style={styles.metaValue}>{postPeriod}</Text>
            </View>
            <View style={styles.metaCard}>
              <Text style={styles.metaLabel}>Canal Pós-Período</Text>
              <Text style={styles.metaValue}>
                Help Desk (0800)
                {specialists.length > 0 ? ` · ${specialists.join(", ")}` : ""}
              </Text>
            </View>
          </View>
        </View>

        {/* Seções Personalizadas */}
        {doc.customSections.map((section, idx) => {
          const baseIdx =
            (doc.pendingItems || []).length > 0 ||
            (doc.improvementSuggestions || []).length > 0 ||
            (doc.pendingTickets || []).length > 0
              ? 10
              : 9;
          const num = String(baseIdx + idx).padStart(2, "0");
          const plain = richTextToPlainText(section.content) || "Sem conteúdo.";
          return (
            <View key={section.id} style={basePdfStyles.section} wrap={false}>
              <Text style={basePdfStyles.sectionTitle}>
                {num}. {section.title || "Seção Complementar"}
              </Text>
              <View style={styles.callout}>
                <Text style={styles.calloutText}>{plain}</Text>
              </View>
            </View>
          );
        })}

        <PdfFooter
          systemTag="Siplan HUB"
          confidentialityNotice="Documento de Transição de Conhecimento · Help Desk (0800)"
        />
      </Page>
    </Document>
  );
};
