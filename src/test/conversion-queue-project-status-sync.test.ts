import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const reformMigration = readFileSync(
  resolve(
    process.cwd(),
    "supabase/migrations/20261210180000_conversion_homologation_reform.sql",
  ),
  "utf8",
);

describe("desacoplamento da fila de conversão e reforma de homologação", () => {
  it("remove o trigger antigo que sobrescrevia a fila ao encerrar etapas do projeto", () => {
    expect(reformMigration).toContain(
      "DROP TRIGGER IF EXISTS trg_sync_conversion_queue_project_status ON public.projects;",
    );
    expect(reformMigration).toContain(
      "DROP FUNCTION IF EXISTS public.sync_conversion_queue_project_status();",
    );
  });

  it("cria as tabelas de rodadas, itens e artefatos e as 4 RPCs oficiais", () => {
    expect(reformMigration).toContain("CREATE TABLE IF NOT EXISTS public.conversion_homologation_rounds");
    expect(reformMigration).toContain("CREATE TABLE IF NOT EXISTS public.conversion_round_items");
    expect(reformMigration).toContain("CREATE TABLE IF NOT EXISTS public.conversion_artifacts");
    expect(reformMigration).toContain("CREATE OR REPLACE FUNCTION public.create_homologation_round(");
    expect(reformMigration).toContain("CREATE OR REPLACE FUNCTION public.assume_homologation_round(");
    expect(reformMigration).toContain("CREATE OR REPLACE FUNCTION public.release_homologation_round(");
    expect(reformMigration).toContain("CREATE OR REPLACE FUNCTION public.submit_homologation_verdict(");
  });

  it("registra a reformulação no changelog da Gestão de Atividades", () => {
    expect(reformMigration).toContain("'release_feature'");
    expect(reformMigration).toContain("'conversion_home'");
    expect(reformMigration).toContain("'/conversion/atividades'");
  });
});
