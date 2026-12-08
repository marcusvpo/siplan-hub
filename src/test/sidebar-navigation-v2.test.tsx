import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { menuItems } from "@/constants/menuItems";
import { PERMISSION_RESOURCES } from "@/constants/permissions";
import {
  ADMIN_NAV_GROUPS,
  SIDEBAR_DOMAINS,
  flattenVisibleItems,
  resolveVisibleNavigation,
} from "@/constants/sidebarNavigation";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";

const { hasPermission, signOut, mockUseIsMobile } = vi.hoisted(() => ({
  hasPermission: vi.fn(),
  signOut: vi.fn(),
  mockUseIsMobile: vi.fn(() => false),
}));

vi.mock("@/hooks/use-mobile", () => ({
  useIsMobile: () => mockUseIsMobile(),
}));

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { id: "user-1", email: "marcus.ortiz@siplan.com.br", user_metadata: { full_name: "Marcus Ortiz" } },
    fullName: "Marcus Ortiz",
    team: "implementation",
    teams: ["implementation"],
    role: "admin",
    signOut,
  }),
}));

vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({
    hasPermission,
    isAdmin: true,
    canManageUsers: true,
  }),
}));

vi.mock("@/hooks/useCopilot", () => ({
  useCopilot: () => ({ hasAccess: true }),
}));

vi.mock("@/hooks/useOperationalMapping", () => ({
  useMyOperationalProfile: () => ({
    data: {
      roles: [{ id: "r1", name: "Coordenação BKO", slug: "coord_bko", badge_color: "rose", is_leadership: true }],
      orionSystems: [
        { id: "s1", name: "Orion TN", category: "orion", family: "Orion", color_key: "orion_tn" },
      ],
      legacySystems: [{ id: "l1", name: "Control-M", category: "legacy", family: "Control-M", color_key: "legacy_cm" }],
      teams: ["implementation"],
      mappingCompleted: true,
    },
  }),
}));

vi.mock("@/hooks/use-theme", () => ({
  useTheme: () => ({ theme: "dark" }),
}));

vi.mock("@/components/Layout/UserProfileDrawer", () => ({
  UserProfileDrawer: ({ isOpen }: { isOpen: boolean }) =>
    isOpen ? <div data-testid="user-profile-drawer">Perfil aberto</div> : null,
}));

import { AppSidebar } from "@/components/Layout/AppSidebar";

function renderAppSidebar(initialPath = "/projects") {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <SidebarProvider defaultOpen={true}>
        <AppSidebar />
      </SidebarProvider>
    </MemoryRouter>,
  );
}

describe("Sidebar v2 — sincronização de rotas e RBAC", () => {
  it("mantém 100% das rotas declaradas em menuItems.ts mapeadas na nova sidebar", () => {
    const allSidebarPaths = new Set(flattenVisibleItems(SIDEBAR_DOMAINS).map((i) => i.path));
    const missingFromSidebar: string[] = [];

    for (const item of menuItems) {
      if (item.path && !allSidebarPaths.has(item.path)) {
        missingFromSidebar.push(item.path);
      }
      for (const sub of item.subItems ?? []) {
        if (!allSidebarPaths.has(sub.path)) {
          missingFromSidebar.push(sub.path);
        }
      }
    }

    expect(missingFromSidebar).toEqual([]);
  });

  it("usa apenas permissionKeys válidas do catálogo com ação 'view'", () => {
    const viewResources = new Set(
      PERMISSION_RESOURCES.filter((r) => r.actions.includes("view")).map((r) => r.resource),
    );
    const invalid: string[] = [];

    for (const item of flattenVisibleItems(SIDEBAR_DOMAINS)) {
      if (item.permissionKey && !viewResources.has(item.permissionKey)) {
        invalid.push(`${item.path} -> ${item.permissionKey}`);
      }
      if (item.modulePermissionKey && !viewResources.has(item.modulePermissionKey)) {
        invalid.push(`${item.path} (module) -> ${item.modulePermissionKey}`);
      }
      for (const fb of item.fallbackPermissionKeys ?? []) {
        if (!viewResources.has(fb)) invalid.push(`${item.path} (fallback) -> ${fb}`);
      }
    }

    for (const group of ADMIN_NAV_GROUPS) {
      for (const item of group.items) {
        if (!viewResources.has(item.resource)) {
          invalid.push(`${item.href} (admin) -> ${item.resource}`);
        }
      }
    }

    expect(invalid).toEqual([]);
  });

  it("oculta domínios e grupos vazios quando o usuário só tem permissão menu_* sem subtelas", () => {
    const visible = resolveVisibleNavigation({
      hasPermission: (resource, action) =>
        action === "view" &&
        ["menu_implantadores", "menu_comercial", "menu_conversao"].includes(resource),
      hasCopilotAccess: false,
      canAccessAdmin: false,
    });

    const domainIds = visible.map((d) => d.id);
    expect(domainIds).toEqual(["workspace"]);
  });
});

describe("Sidebar v2 — renderização desktop, Ctrl+K, Pin e mobile PWA", () => {
  beforeEach(() => {
    hasPermission.mockReset();
    hasPermission.mockReturnValue(true);
    mockUseIsMobile.mockReturnValue(false);
    window.localStorage.clear();
    document.cookie = "sidebar:state=true; path=/";
  });

  it("renderiza Dual-Rail com 1 único avatar no rodapé unificado e sem popup Radar da Operação", () => {
    renderAppSidebar("/projects");

    expect(screen.getByTestId("sidebar-dual-rail")).toBeInTheDocument();
    expect(screen.getAllByTestId("sidebar-user-avatar")).toHaveLength(1);
    expect(screen.getByText("Marcus Ortiz")).toBeInTheDocument();
    expect(screen.queryByText("Radar da Operação")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Gerenciar Projetos" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("destaca corretamente /deployments/environment-config e /commercial/blockers", () => {
    const { unmount } = renderAppSidebar("/deployments/environment-config");
    expect(screen.getByRole("link", { name: "Config. Ambiente" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    unmount();

    renderAppSidebar("/commercial/blockers");
    expect(screen.getByRole("link", { name: "Bloqueios" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("abre a Command Palette via Ctrl+K e filtra telas por sinônimo operacional (DTC)", () => {
    renderAppSidebar("/projects");

    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    const searchInput = screen.getByLabelText("Buscar tela ou módulo");
    fireEvent.change(searchInput, { target: { value: "DTC" } });

    expect(screen.getByText("Documento de Transição")).toBeInTheDocument();
  });

  it("permite fixar uma tela (Pin) e exibi-la na seção Fixados do domínio Início", () => {
    renderAppSidebar("/projects");

    fireEvent.click(screen.getByRole("button", { name: "Fixar Gerenciar Projetos em Início" }));
    fireEvent.click(screen.getByRole("button", { name: "Início" }));

    expect(screen.getByText("Fixados")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Gerenciar Projetos" })).toBeInTheDocument();
  });

  it("exibe botão Fechar menu e chips de macro-domínios no modo mobile", () => {
    mockUseIsMobile.mockReturnValue(true);

    render(
      <MemoryRouter initialEntries={["/projects"]}>
        <SidebarProvider defaultOpen={true}>
          <SidebarTrigger />
          <AppSidebar />
        </SidebarProvider>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Toggle Sidebar" }));

    expect(screen.getByRole("button", { name: "Fechar menu" })).toBeInTheDocument();
    expect(screen.getByRole("tablist", { name: "Macro-domínios" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Implantação" })).toBeInTheDocument();
  });
});
