import "@/test/mocks/operational-mapping";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const hasPermission = vi.fn();
const mutation = { mutateAsync: vi.fn(), isPending: false };
const generateContactsPdf = vi.hoisted(() => vi.fn());
const pendingItems =
  '{"root":{"children":[{"children":[{"text":"Acompanhar chamado pendente"}],"type":"paragraph"}]}}';
const encodedAppointmentNotes =
  'siplan-appointment-observations:v1:["Primeira observação\\ncom quebra de linha.","Segunda observação com palavra-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"]';

const localIsoDate = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({ hasPermission }),
}));
vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: "profile-1" } }),
}));
vi.mock("@/hooks/useAiTextImprovement", () => ({
  useAiTextImprovement: () => ({
    improve: vi.fn(),
    reset: vi.fn(),
    job: undefined,
    active: false,
    error: null,
  }),
}));
vi.mock("@/hooks/useModelGenerationJobs", () => ({
  useModelWorkerStatus: () => ({ online: true, busy: false, status: null }),
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));
vi.mock("@/lib/cs-cx-engagement-pdf", () => ({
  generateCsCxContactsPdf: generateContactsPdf,
}));

vi.mock("@/hooks/useCsCxCore", () => ({
  useCsCxRegistryOffices: () => ({
    offices: [
      { id: "office-1", name: "Cartório Central", active: true },
      { id: "office-2", name: "Cartório Norte", active: true },
      { id: "office-3", name: "Cartório Sul", active: true },
    ],
    products: [{ id: "product-1", name: "Orion", product_code: "ORI" }],
    error: null,
  }),
  useCsCxRequests: () => ({
    requests: [],
    statuses: [
      { id: "status-1", name: "Aguardando", active: true, is_system: true, sort_order: 1 },
      { id: "status-2", name: "Em andamento", active: true, is_system: false, sort_order: 2 },
    ],
    saveRequest: mutation,
    deleteRequest: mutation,
  }),
}));

vi.mock("@/hooks/useCsCxEngagement", () => ({
  CS_CX_APPOINTMENT_TYPES: ["REUNIAO", "CALL", "VISITA", "OUTRO"],
  CS_CX_APPOINTMENT_STATUSES: ["AGENDADO", "REALIZADO", "CANCELADO", "REMARCADO", "CONCLUIDO"],
  useCsCxContacts: () => ({
    contacts: Array.from({ length: 12 }, (_, index) => ({
      id: `contact-${index + 1}`,
      legacy_id: index + 1,
      contact_date:
        index === 11
          ? localIsoDate(new Date(Date.now() - 100 * 24 * 60 * 60 * 1000))
          : localIsoDate(),
      notes: "Contato produtivo",
      pending_items: index === 0 ? pendingItems : null,
      is_alert: index < 2,
      product_id: "product-1",
      contact_person: index === 0 ? "Maria" : `Pessoa ${index + 1}`,
      contact_details: index === 0 ? "maria@exemplo.com" : `pessoa${index + 1}@exemplo.com`,
      registry_office_id: index === 11 ? "office-3" : "office-1",
      ticket_number: null,
      author_profile_id: "profile-1",
      created_at: null,
      updated_at: null,
      origin: "legacy",
      product: { id: "product-1", name: "Orion" },
      products: [{ id: "product-1", name: "Orion", is_primary: true }],
      author: { id: "profile-1", full_name: "Bruno", email: null },
      registry_office:
        index === 11
          ? { id: "office-3", name: "Cartório Sul" }
          : { id: "office-1", name: "Cartório Central" },
    })),
    isLoading: false,
    error: null,
    refetch: vi.fn(),
    saveContact: mutation,
    deleteContact: mutation,
  }),
  useCsCxAppointments: () => ({
    appointments: Array.from({ length: 12 }, (_, index) => ({
      id: `appointment-${index + 1}`,
      legacy_id: index + 2,
      title: index === 0 ? "Reunião de acompanhamento" : `Agendamento ${index + 1}`,
      starts_at: "2026-08-15T13:00:00.000Z",
      duration_minutes: 60,
      appointment_type: "REUNIAO",
      status: "AGENDADO",
      registry_office_id: "office-1",
      contact_id: "contact-1",
      responsible_profile_id: "profile-1",
      created_by: "profile-1",
      description: null,
      location: "Online",
      notes:
        index === 0
          ? encodedAppointmentNotes
          : index === 2
            ? "Nota legada simples."
            : null,
      result: null,
      realized_at: null,
      canceled_at: null,
      created_at: "2026-08-01T00:00:00.000Z",
      updated_at: "2026-08-01T00:00:00.000Z",
      origin: "legacy",
      registry_office: { id: "office-1", name: "Cartório Central" },
      contact: { id: "contact-1", contact_person: "Maria" },
      responsible: { id: "profile-1", full_name: "Bruno", email: null },
    })),
    profiles: [{ id: "profile-1", full_name: "Bruno", email: null }],
    isLoading: false,
    error: null,
    refetch: vi.fn(),
    saveAppointment: mutation,
    setAppointmentStatus: mutation,
    deleteAppointment: mutation,
  }),
}));

import CsCxAppointments from "@/pages/cs-cx/CsCxAppointments";
import CsCxContacts from "@/pages/cs-cx/CsCxContacts";

function renderPage(page: React.ReactNode, permissions: string[]) {
  hasPermission.mockImplementation((resource: string, action: string) =>
    permissions.includes(`${resource}:${action}`),
  );
  return render(<MemoryRouter>{page}</MemoryRouter>);
}

describe("CS/CX contatos e agendamentos — permissões", () => {
  beforeEach(() => {
    hasPermission.mockReset();
    mutation.mutateAsync.mockReset();
    mutation.mutateAsync.mockResolvedValue(undefined);
    generateContactsPdf.mockReset();
    generateContactsPdf.mockResolvedValue(undefined);
  });

  it("mantém contatos em leitura e esconde criação", () => {
    renderPage(<CsCxContacts />, []);
    expect(screen.getByText("Maria")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /visualizar contato de maria/i }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /novo contato/i })).not.toBeInTheDocument();
  });

  it("abre os detalhes do contato em modo somente leitura", () => {
    renderPage(<CsCxContacts />, []);

    fireEvent.click(
      screen.getByRole("button", { name: /visualizar contato de maria/i }),
    );

    expect(screen.getByRole("dialog")).toHaveTextContent("Visualizar contato");
    expect(screen.getByRole("dialog")).toHaveTextContent("Cartório Central");
    expect(screen.getByRole("dialog")).toHaveTextContent("maria@exemplo.com");
    expect(screen.getByRole("dialog")).toHaveTextContent("Contato produtivo");
    expect(screen.queryByRole("button", { name: /salvar contato/i })).not.toBeInTheDocument();
  });

  it("libera criação de contatos com a permissão correta", () => {
    renderPage(<CsCxContacts />, ["cs_cx_contatos:create"]);
    expect(screen.getByRole("button", { name: /novo contato/i })).toBeInTheDocument();
  });

  it("pagina a lista de contatos em blocos compactos", () => {
    renderPage(<CsCxContacts />, []);
    expect(screen.getByLabelText("Mostrando 1 a 5 de 12 contatos")).toBeInTheDocument();
    expect(screen.queryByText("Pessoa 6")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /próxima página/i }));

    expect(screen.getByText("Pessoa 6")).toBeInTheDocument();
    expect(screen.getByLabelText("Mostrando 6 a 10 de 12 contatos")).toBeInTheDocument();
  });

  it("oferece relatório, filtro por responsável e seleção de vários produtos", () => {
    renderPage(<CsCxContacts />, ["cs_cx_contatos:create"]);
    expect(screen.getByRole("button", { name: /exportar pdf/i })).toBeInTheDocument();
    expect(screen.getByText("Todos os responsáveis")).toBeInTheDocument();
    expect(screen.getByText("Todas as interações")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /novo contato/i }));
    expect(screen.getByRole("combobox", { name: /produtos do contato/i })).toBeInTheDocument();
  });

  it("abre o diálogo de nova solicitação a partir do modal de contato", () => {
    renderPage(<CsCxContacts />, ["cs_cx_contatos:create", "cs_cx_registros:create"]);

    fireEvent.click(screen.getByRole("button", { name: /novo contato/i }));
    const offices = screen.getByRole("combobox", { name: /cartórios do contato/i });
    fireEvent.click(offices);
    fireEvent.click(screen.getByRole("option", { name: "Cartório Central" }));
    fireEvent.click(offices);
    const newRequestBtn = screen.getByRole("button", { name: /nova solicitação/i });
    expect(newRequestBtn).toBeInTheDocument();

    fireEvent.click(newRequestBtn);
    expect(screen.getByText("Nova solicitação (Registros)")).toBeInTheDocument();
  });

  it("bloqueia a solicitação vinculada quando nenhum cartório foi selecionado", () => {
    renderPage(<CsCxContacts />, ["cs_cx_contatos:create", "cs_cx_registros:create"]);
    fireEvent.click(screen.getByRole("button", { name: /novo contato/i }));
    fireEvent.click(screen.getByRole("button", { name: /nova solicitação/i }));
    expect(screen.queryByText("Nova solicitação (Registros)")).not.toBeInTheDocument();
    expect(screen.getByRole("dialog")).toHaveTextContent("Novo contato");
  });

  it("contabiliza no card Hoje apenas os contatos da data local atual", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 8, 16, 23, 30));

    try {
      renderPage(<CsCxContacts />, []);

      const todayMetric = screen.getByText("Hoje").closest<HTMLElement>(".transition-all");
      expect(todayMetric).not.toBeNull();
      expect(within(todayMetric!).getByText("11")).toBeInTheDocument();
      expect(screen.queryByText("Com pendências")).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("conta, combina e alterna o filtro de alertas na lista, busca e exportação", async () => {
    renderPage(<CsCxContacts />, []);

    const alertFilter = screen.getByRole("button", {
      name: /filtrar somente contatos em alerta \(2\)/i,
    });
    expect(alertFilter).toHaveAttribute("aria-pressed", "false");
    expect(within(alertFilter).getByText("2")).toBeInTheDocument();

    fireEvent.click(alertFilter);
    expect(alertFilter).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Maria")).toBeInTheDocument();
    expect(screen.getByText("Pessoa 2")).toBeInTheDocument();
    expect(screen.queryByText("Pessoa 3")).not.toBeInTheDocument();

    const search = screen.getByPlaceholderText(
      /buscar pessoa, cartório, produto ou chamado/i,
    );
    fireEvent.change(search, { target: { value: "Pessoa 3" } });
    expect(screen.getByText("Nenhum contato encontrado.")).toBeInTheDocument();
    fireEvent.change(search, { target: { value: "" } });

    fireEvent.click(screen.getByRole("button", { name: /exportar pdf/i }));
    await waitFor(() => expect(generateContactsPdf).toHaveBeenCalledTimes(1));
    const exportedContacts = generateContactsPdf.mock.calls[0][0] as Array<{
      is_alert: boolean;
    }>;
    expect(exportedContacts).toHaveLength(2);
    expect(exportedContacts.every((contact) => contact.is_alert)).toBe(true);
    expect(generateContactsPdf.mock.calls[0][1]).toContain("Somente alertas");

    fireEvent.click(alertFilter);
    expect(alertFilter).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("Pessoa 3")).toBeInTheDocument();
  });

  it("filtra contatos com pendências pelo seletor", () => {
    renderPage(<CsCxContacts />, []);

    expect(screen.getByText("Pessoa 2")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("combobox", { name: /filtrar por pendências/i }),
    );
    fireEvent.click(
      screen.getByRole("option", { name: "Somente com pendências" }),
    );

    expect(screen.getByText("Maria")).toBeInTheDocument();
    expect(screen.queryByText("Pessoa 2")).not.toBeInTheDocument();
  });

  it("permite expandir o formulário de contato para tela cheia", () => {
    renderPage(<CsCxContacts />, ["cs_cx_contatos:create"]);
    fireEvent.click(screen.getByRole("button", { name: /novo contato/i }));

    const expand = screen.getByRole("button", {
      name: /ver formulário em tela cheia/i,
    });
    expect(screen.getAllByRole("button", { name: "Negrito" })).toHaveLength(2);
    expect(
      screen.getAllByRole("button", { name: "Lista com marcadores" }),
    ).toHaveLength(2);
    expect(
      screen.getAllByRole("button", { name: "Lista numerada" }),
    ).toHaveLength(2);
    expect(
      screen.getAllByRole("button", { name: "Melhorar com IA" }),
    ).toHaveLength(2);
    expect(
      screen.getByRole("button", { name: "Alerta" }),
    ).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(expand);

    expect(screen.getByRole("dialog")).toHaveClass("h-[100dvh]");
    expect(
      screen.getByRole("button", { name: /sair da tela cheia/i }),
    ).toBeInTheDocument();
  });

  it("carrega o alerta na edição e preserva as pendências no payload", async () => {
    renderPage(<CsCxContacts />, ["cs_cx_contatos:edit"]);

    const contactRow = screen.getByText("maria@exemplo.com").closest("tr");
    expect(contactRow).not.toBeNull();
    fireEvent.keyDown(
      within(contactRow!).getByRole("button", { name: /ações/i }),
      { key: "Enter", code: "Enter" },
    );
    fireEvent.click(
      await screen.findByRole("menuitem", { name: /editar/i }),
    );

    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("Editar contato");
    const alertControl = within(dialog).getByRole("button", { name: "Alerta" });
    expect(alertControl).toHaveAttribute("aria-pressed", "true");
    expect(
      within(dialog).getAllByRole("button", { name: "Melhorar com IA" }),
    ).toHaveLength(2);

    fireEvent.click(alertControl);
    expect(alertControl).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(
      within(dialog).getByRole("button", { name: /salvar contato/i }),
    );

    await waitFor(() => expect(mutation.mutateAsync).toHaveBeenCalledTimes(1));
    expect(mutation.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "contact-1",
        is_alert: false,
        pending_items: pendingItems,
      }),
    );
  });

  it("reseta e envia o alerta ao criar um contato", async () => {
    renderPage(<CsCxContacts />, ["cs_cx_contatos:create"]);
    fireEvent.click(screen.getByRole("button", { name: /novo contato/i }));

    const dialog = screen.getByRole("dialog");
    const alertControl = within(dialog).getByRole("button", { name: "Alerta" });
    expect(alertControl).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(alertControl);
    expect(alertControl).toHaveAttribute("aria-pressed", "true");

    const comboboxes = within(dialog).getAllByRole("combobox");
    fireEvent.click(comboboxes[0]);
    fireEvent.click(screen.getAllByRole("option")[0]);
    fireEvent.click(comboboxes[1]);
    fireEvent.click(screen.getByRole("option", { name: "Orion" }));

    const contactPerson = within(dialog).getByText("Pessoa de contato *")
      .parentElement?.querySelector("input");
    expect(contactPerson).not.toBeNull();
    fireEvent.change(contactPerson!, { target: { value: "Maria" } });
    fireEvent.click(
      within(dialog).getByRole("button", { name: /salvar contato/i }),
    );

    await waitFor(() => expect(mutation.mutateAsync).toHaveBeenCalledTimes(1));
    expect(mutation.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ is_alert: true }),
    );
  });

  it("exibe o painel de cartórios que precisam de atenção", () => {
    renderPage(<CsCxContacts />, []);

    fireEvent.click(
      screen.getByRole("button", { name: /painel de atenção/i }),
    );

    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("Cartórios que precisam de atenção");
    expect(dialog).toHaveTextContent("Cartório Norte");
    expect(dialog).toHaveTextContent("Nunca registrado");
    expect(dialog).toHaveTextContent("Cartório Sul");
    expect(dialog).toHaveTextContent("90+ dias");
    expect(dialog).toHaveTextContent("A atenção começa após 30 dias");
  });

  it("inicia um contato pelo painel com o cartório preenchido", () => {
    renderPage(<CsCxContacts />, ["cs_cx_contatos:create"]);
    fireEvent.click(
      screen.getByRole("button", { name: /painel de atenção/i }),
    );
    const northRow = screen.getByText("Cartório Norte").closest("tr");
    expect(northRow).not.toBeNull();
    fireEvent.click(within(northRow!).getByRole("button", { name: /registrar contato/i }));

    expect(screen.getByRole("dialog")).toHaveTextContent("Novo contato");
    expect(
      screen.getByRole("combobox", { name: /cartórios do contato/i }),
    ).toHaveTextContent("Cartório Norte");
  });

  it("cria o mesmo contato para vários cartórios em uma única confirmação", async () => {
    renderPage(<CsCxContacts />, ["cs_cx_contatos:create"]);
    fireEvent.click(screen.getByRole("button", { name: /novo contato/i }));

    fireEvent.click(
      screen.getByRole("combobox", { name: /cartórios do contato/i }),
    );
    fireEvent.click(screen.getByRole("option", { name: "Cartório Central" }));
    fireEvent.click(screen.getByRole("option", { name: "Cartório Norte" }));

    fireEvent.click(
      screen.getByRole("combobox", { name: /produtos do contato/i }),
    );
    fireEvent.click(screen.getByRole("option", { name: "Orion" }));

    const contactPerson = screen.getByText("Pessoa de contato *")
      .parentElement?.querySelector("input");
    expect(contactPerson).not.toBeNull();
    fireEvent.change(contactPerson!, { target: { value: "Maria" } });

    fireEvent.click(
      screen.getByRole("button", { name: /salvar 2 contatos/i }),
    );

    await waitFor(() => expect(mutation.mutateAsync).toHaveBeenCalledTimes(2));
    expect(mutation.mutateAsync).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ registry_office_id: "office-1" }),
    );
    expect(mutation.mutateAsync).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ registry_office_id: "office-2" }),
    );
  });

  it("aplica o período selecionado à lista de contatos", () => {
    renderPage(<CsCxContacts />, []);
    const today = localIsoDate();
    fireEvent.change(screen.getByLabelText("Data inicial"), { target: { value: today } });
    fireEvent.change(screen.getByLabelText("Data final"), { target: { value: today } });
    expect(screen.getByText("Maria")).toBeInTheDocument();
    expect(screen.queryByText("Pessoa 12")).not.toBeInTheDocument();
  });

  it("mantém agenda em leitura e esconde criação", () => {
    renderPage(<CsCxAppointments />, []);
    expect(screen.getByText("Reunião de acompanhamento")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /novo agendamento/i })).not.toBeInTheDocument();
  });

  it("abre as observações decodificadas e ordenadas sem abrir a edição", () => {
    renderPage(<CsCxAppointments />, []);

    fireEvent.click(
      screen.getByRole("button", {
        name: "Visualizar observações de Reunião de acompanhamento",
      }),
    );

    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveClass(
      "top-[calc(env(safe-area-inset-top)+0.5rem)]",
      "bottom-[calc(env(safe-area-inset-bottom)+0.5rem)]",
      "max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-1rem)]",
      "sm:max-h-[calc(90dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom))]",
      "my-auto",
      "h-fit",
      "translate-y-0",
      "pb-[max(1rem,env(safe-area-inset-bottom))]",
    );
    expect(within(dialog).getByRole("heading", {
      name: "Observações do agendamento",
    })).toBeInTheDocument();
    const observations = within(dialog).getAllByRole("listitem");
    expect(observations).toHaveLength(2);
    expect(observations[0]).toHaveTextContent(
      "Primeira observação com quebra de linha.",
    );
    expect(observations[1]).toHaveTextContent("Segunda observação");
    expect(within(observations[0]).getByText(/Primeira observação/)).toHaveClass(
      "whitespace-pre-wrap",
      "[overflow-wrap:anywhere]",
    );
    expect(
      within(dialog).queryByRole("button", { name: /salvar agendamento/i }),
    ).not.toBeInTheDocument();
  });

  it("mostra estado vazio e ação tocável na lista mobile de 320 px", async () => {
    const desktopWidth = window.innerWidth;
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      value: 320,
    });

    try {
      renderPage(<CsCxAppointments />, []);
      const mobileList = await screen.findByTestId(
        "cs-cx-appointments-mobile-list",
      );
      const viewButton = within(mobileList).getByRole("button", {
        name: "Visualizar observações de Agendamento 2",
      });
      expect(viewButton).toHaveClass("h-10", "w-10");

      fireEvent.click(viewButton);
      expect(screen.getByRole("status")).toHaveTextContent(
        "Nenhuma observação registrada para este agendamento.",
      );
    } finally {
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        value: desktopWidth,
      });
    }
  });

  it("exibe uma nota legada simples no diálogo somente leitura", () => {
    renderPage(<CsCxAppointments />, []);

    fireEvent.click(
      screen.getByRole("button", {
        name: "Visualizar observações de Agendamento 3",
      }),
    );

    expect(screen.getByRole("dialog")).toHaveTextContent(
      "Nota legada simples.",
    );
  });

  it("libera criação de agendamentos com a permissão correta", () => {
    renderPage(<CsCxAppointments />, ["cs_cx_agendamentos:create"]);
    expect(screen.getByRole("button", { name: /novo agendamento/i })).toBeInTheDocument();
  });

  it("permite informar cartório e contato livres para um cliente lead", () => {
    renderPage(<CsCxAppointments />, ["cs_cx_agendamentos:create"]);
    fireEvent.click(screen.getByRole("button", { name: /novo agendamento/i }));

    expect(screen.queryByLabelText("Cartório do lead")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("switch", { name: /cliente lead/i }));

    expect(screen.getByLabelText("Cartório do lead")).toBeRequired();
    expect(screen.getByLabelText("Contato do lead")).toBeRequired();
    expect(screen.queryByText("Sem cartório")).not.toBeInTheDocument();
    expect(screen.queryByText("Sem contato")).not.toBeInTheDocument();
  });

  it("permite adicionar e remover várias observações no agendamento", () => {
    renderPage(<CsCxAppointments />, ["cs_cx_agendamentos:create"]);
    fireEvent.click(screen.getByRole("button", { name: /novo agendamento/i }));

    expect(screen.getByLabelText("Observação 1")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Observação 1"), {
      target: { value: "Confirmar participantes" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /adicionar observação/i }),
    );

    expect(screen.getByLabelText("Observação 2")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: /remover observação 1/i }),
    );
    expect(screen.getByLabelText("Observação 1")).toHaveValue("");
  });

  it("pagina a lista de agendamentos em blocos compactos", () => {
    renderPage(<CsCxAppointments />, []);
    expect(screen.getByLabelText("Mostrando 1 a 5 de 12 agendamentos")).toBeInTheDocument();
    expect(screen.queryByText("Agendamento 6")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /próxima página/i }));

    expect(screen.getByText("Agendamento 6")).toBeInTheDocument();
    expect(screen.getByLabelText("Mostrando 6 a 10 de 12 agendamentos")).toBeInTheDocument();
  });

  it("oferece relatório e filtros de responsável e período nos agendamentos", () => {
    renderPage(<CsCxAppointments />, []);
    expect(screen.getByRole("button", { name: /exportar pdf/i })).toBeInTheDocument();
    expect(screen.getByText("Todos os responsáveis")).toBeInTheDocument();
    expect(screen.getByLabelText("Data inicial do agendamento")).toBeInTheDocument();
    expect(screen.getByLabelText("Data final do agendamento")).toBeInTheDocument();
  });

  it("permite filtrar agendamentos ao clicar nos cards de métricas", () => {
    renderPage(<CsCxAppointments />, []);
    const upcomingCard = screen.getByRole("button", { name: /filtrar por próximos/i });
    expect(upcomingCard).toBeInTheDocument();

    fireEvent.click(upcomingCard);
    expect(upcomingCard).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(upcomingCard);
    expect(upcomingCard).toHaveAttribute("aria-pressed", "false");
  });
});
