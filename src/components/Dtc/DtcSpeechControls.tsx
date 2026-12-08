import React, { useCallback, useEffect, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { richTextToPlainText } from "@/lib/lexical";
import {
  DTC_SATISFACTION_LABELS,
  formatDateBr,
  formatPeriodBr,
  type KnowledgeTransitionDocument,
} from "@/modules/dtc";
import type { ProjectV2 } from "@/types/ProjectV2";

interface DtcSpeechControlsProps {
  doc: KnowledgeTransitionDocument;
  project: ProjectV2;
}

export function DtcSpeechControls({ doc, project }: DtcSpeechControlsProps) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [rate, setRate] = useState(1.1);
  const supported =
    typeof window !== "undefined" && typeof window.speechSynthesis !== "undefined";

  useEffect(() => {
    return () => {
      if (supported) window.speechSynthesis.cancel();
    };
  }, [supported]);

  const stopSpeaking = useCallback(() => {
    if (!supported) return;
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
  }, [supported]);

  const startSpeaking = useCallback(() => {
    if (!supported) return;
    window.speechSynthesis.cancel();

    const parts: string[] = [];
    parts.push(`Documento de Transição de Conhecimento. ${project.clientName}.`);
    parts.push(`Sistema ${project.systemType}${doc.submodule ? `, ${doc.submodule}` : ""}.`);
    if (doc.deliveryDate) {
      parts.push(`Data de entrega: ${formatDateBr(doc.deliveryDate)}.`);
    }
    const postPeriod = formatPeriodBr(doc.postStartDate, doc.postEndDate);
    if (postPeriod) {
      parts.push(`Período de pós-implantação: ${postPeriod}.`);
    }
    if (doc.clientOficial) parts.push(`Oficial ou Tabelião: ${doc.clientOficial}.`);
    if (doc.clientResponsible) parts.push(`Contato principal: ${doc.clientResponsible}.`);

    const filledTopics = (doc.situationTopics || [])
      .map((t) => ({ title: t.title, text: richTextToPlainText(t.content).trim() }))
      .filter((t) => t.text.length > 0);
    if (filledTopics.length > 0) {
      parts.push("Situação da implantação.");
      filledTopics.forEach((t) => parts.push(`${t.title}. ${t.text}`));
    }

    if ((doc.operationalGains || []).length > 0) {
      parts.push(`Ganhos operacionais registrados: ${doc.operationalGains.length}.`);
      doc.operationalGains.forEach((g) => {
        const desc = richTextToPlainText(g.description).trim();
        parts.push(`${g.title}. ${desc}`);
      });
    }

    if ((doc.pendingItems || []).length > 0) {
      parts.push(`Pendências registradas: ${doc.pendingItems.length}.`);
      doc.pendingItems.forEach((p) => {
        const desc = richTextToPlainText(p.description).trim();
        parts.push(`${p.title}, status ${p.status}. ${desc}`);
      });
    }

    if ((doc.improvementSuggestions || []).length > 0) {
      parts.push(`Sugestões de melhoria: ${doc.improvementSuggestions.length}.`);
      doc.improvementSuggestions.forEach((s) => {
        const desc = richTextToPlainText(s.description).trim();
        parts.push(`${s.title}. ${desc}`);
      });
    }

    if (doc.clientSatisfactionScore && doc.clientSatisfactionScore > 0) {
      parts.push(
        `Satisfação do cliente: ${doc.clientSatisfactionScore} de 5, ${DTC_SATISFACTION_LABELS[doc.clientSatisfactionScore] || ""}.`,
      );
    }

    const finalText = richTextToPlainText(doc.finalConsiderations).trim();
    if (finalText) {
      parts.push(`Considerações finais. ${finalText}`);
    }

    const utterance = new SpeechSynthesisUtterance(parts.join(" "));
    utterance.lang = "pt-BR";
    utterance.rate = rate;

    const ptVoice = window.speechSynthesis
      .getVoices()
      .find((v) => v.lang.toLowerCase().startsWith("pt"));
    if (ptVoice) utterance.voice = ptVoice;

    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  }, [doc, project.clientName, project.systemType, rate, supported]);

  if (!supported) return null;

  return (
    <div className="inline-flex h-9 shrink-0 items-center gap-1 rounded-md border border-input bg-background px-2 sm:h-8">
      <select
        aria-label="Velocidade da leitura"
        value={String(rate)}
        onChange={(e) => setRate(Number(e.target.value) || 1)}
        disabled={isSpeaking}
        className="cursor-pointer bg-transparent text-[11px] font-semibold text-muted-foreground outline-none"
      >
        <option value="0.85">0.85x</option>
        <option value="1">1.0x</option>
        <option value="1.1">1.1x</option>
        <option value="1.25">1.25x</option>
        <option value="1.5">1.5x</option>
        <option value="1.75">1.75x</option>
      </select>
      <span className="h-3.5 w-px bg-border" aria-hidden="true" />
      <Button
        type="button"
        variant={isSpeaking ? "destructive" : "ghost"}
        size="sm"
        onClick={isSpeaking ? stopSpeaking : startSpeaking}
        title="Ouvir leitura do Documento de Transição"
        className="h-6 shrink-0 whitespace-nowrap gap-1 px-2 text-xs font-medium"
      >
        {isSpeaking ? (
          <>
            <VolumeX className="h-3.5 w-3.5" />
            Parar
          </>
        ) : (
          <>
            <Volume2 className="h-3.5 w-3.5 text-primary" />
            Ouvir
          </>
        )}
      </Button>
    </div>
  );
}
