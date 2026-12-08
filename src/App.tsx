import { Toaster } from "@/components/ui/toaster";
import { SonnerToaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { lazy, Suspense } from "react";

// Imports críticos (imediatos - usados no first load)
import { ThemeProvider } from "@/components/theme-provider";
import { PwaProvider } from "@/components/pwa/PwaStatus";
import { AuthProvider } from "@/contexts/AuthContext";
import ProtectedRoute from "@/components/ProtectedRoute";
import { RequirePermission } from "@/components/auth/RequirePermission";
import { ChunkErrorBoundary } from "@/components/common/ChunkErrorBoundary";
import Login from "@/pages/Login";

// O shell autenticado só é necessário depois de sair das rotas públicas.
const MainLayout = lazy(() =>
  import("@/components/Layout/MainLayout").then((module) => ({
    default: module.MainLayout,
  })),
);

// Code Splitting: Lazy loading para rotas secundárias
const DashboardV2 = lazy(() => import("./pages/DashboardV2"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const Index = lazy(() => import("./pages/Index"));
const Home = lazy(() => import("./pages/Home"));
const MyDay = lazy(() => import("./pages/MyDay"));
const MyDayBoard = lazy(() => import("./pages/MyDayBoard"));
const Reports = lazy(() => import("./pages/Reports"));
const Analytics = lazy(() => import("./pages/Analytics"));
const CompareProjects = lazy(() => import("./pages/CompareProjects"));
const NotFound = lazy(() => import("./pages/NotFound"));
const Calendar = lazy(() => import("./pages/Calendar"));
const AgendaAnalistas = lazy(() => import("./pages/AgendaAnalistas"));
const NextDeployments = lazy(() => import("./pages/NextDeployments"));
const LatestDeployments = lazy(() => import("./pages/LatestDeployments"));
const DeploymentsTickets = lazy(() => import("./pages/DeploymentsTickets"));
const DeploymentsLegacyTickets = lazy(() => import("./pages/DeploymentsLegacyTickets"));
const DeploymentsSecondaryProducts = lazy(() => import("./pages/DeploymentsSecondaryProducts"));
const DeploymentsEnvironmentConfig = lazy(() => import("./pages/DeploymentsEnvironmentConfig"));
const RoadmapPage = lazy(() => import("./pages/RoadmapPage"));
const TeamConfiguration = lazy(() => import("./pages/admin/TeamConfiguration"));
const AuditLogPage = lazy(() => import("./pages/admin/AuditLog"));

// Commercial Pages (lazy)
const CommercialBlockers = lazy(
  () => import("./pages/commercial/CommercialBlockers"),
);
const CommercialContacts = lazy(
  () => import("./pages/commercial/CommercialContacts"),
);
const ClientOverview = lazy(() => import("./pages/commercial/ClientOverview"));
const CommercialCustomers = lazy(
  () => import("./pages/commercial/CommercialCustomers"),
);
const CustomerTimeline = lazy(
  () => import("./pages/commercial/CustomerTimeline"),
);

// Conversion Pages (lazy)
const Conversion = lazy(() => import("./pages/conversion/Conversion"));
const ConversionEngines = lazy(
  () => import("./pages/conversion/ConversionEngines"),
);
const SdSolutions = lazy(() => import("./pages/sd/Solutions"));
const SdTimeManagement = lazy(() => import("./pages/sd/TimeManagement"));
const SdTimeManagementReport = lazy(
  () => import("./pages/sd/TimeManagementReport"),
);
const SdAttendanceBi = lazy(() => import("./pages/sd/SdAttendanceBi"));
const SdClosures = lazy(() => import("./pages/sd/SdClosures"));
const OrionTNModels = lazy(() => import("./pages/conversion/OrionTNModels"));
const OrionTNProjects = lazy(
  () => import("./pages/conversion/OrionTNProjects"),
);
const OrionTNDashboard = lazy(
  () => import("./pages/conversion/OrionTNDashboard"),
);

// Implantadores Pages (lazy)
const ImplantadoresAderencia = lazy(
  () => import("./pages/implantadores/EditarFormAderencia"),
);
const AderenciasFinalizadas = lazy(
  () => import("./pages/implantadores/AderenciasFinalizadas"),
);
const ImplantadoresHomologation = lazy(
  () => import("./pages/implantadores/ImplantadoresHomologation"),
);
const CommercialChecklists = lazy(
  () => import("./pages/commercial/CommercialChecklists"),
);
const CommercialPrioritization = lazy(
  () => import("./pages/commercial/CommercialPrioritization"),
);
const EditarChecklistComercial = lazy(
  () => import("./pages/commercial/EditarChecklistComercial"),
);
const PublicChecklist = lazy(() => import("./pages/public/PublicChecklist"));
const PublicInfraCollection = lazy(
  () => import("./pages/public/PublicInfraCollection"),
);
const PublicNpsResponse = lazy(
  () => import("./pages/public/PublicNpsResponse"),
);
const PublicPosChat = lazy(() =>
  import("./pages/public/PublicPosChat"),
);
const TreinamentoPlaceholder = lazy(
  () => import("./pages/implantadores/TreinamentoPlaceholder"),
);
const TransicaoPlaceholder = lazy(
  () => import("./pages/implantadores/TransicaoPlaceholder"),
);

// CS/CX Pages (lazy)
const CsCxRequests = lazy(() => import("./pages/cs-cx/CsCxRequests"));
const CsCxRegistryOffices = lazy(
  () => import("./pages/cs-cx/CsCxRegistryOffices"),
);
const CsCxContacts = lazy(() => import("./pages/cs-cx/CsCxContacts"));
const CsCxAppointments = lazy(() => import("./pages/cs-cx/CsCxAppointments"));
const CsCxRoutines = lazy(() => import("./pages/cs-cx/CsCxRoutines"));
const CsCxVisits = lazy(() => import("./pages/cs-cx/CsCxVisits"));
const CsCxNps = lazy(() => import("./pages/cs-cx/CsCxNps"));
const CsCxAdmin = lazy(() => import("./pages/cs-cx/CsCxAdmin"));
const CsCxReports = lazy(() => import("./pages/cs-cx/CsCxReports"));

// Admin Pages (lazy)
const AdminLayout = lazy(() => import("./layouts/AdminLayout"));
const AdminDashboard = lazy(() => import("./pages/admin/AdminDashboard"));
const UserManagement = lazy(() => import("./pages/admin/UserManagement"));
const OperationalMapping = lazy(() => import("./pages/admin/OperationalMapping"));
const RolesManagement = lazy(() => import("./pages/admin/RolesManagement"));
const TeamManagement = lazy(() => import("./pages/admin/TeamManagement"));
const TeamAreasManagement = lazy(
  () => import("./pages/admin/TeamAreasManagement"),
);
const AdminSettings = lazy(() =>
  import("@/components/Admin/Settings/AdminSettings").then((m) => ({
    default: m.AdminSettings,
  })),
);
const VacationManagement = lazy(
  () => import("./pages/admin/VacationManagement"),
);
const SystemStorage = lazy(() => import("./pages/admin/SystemStorage"));
const SystemInfrastructure = lazy(() => import("./pages/admin/SystemInfrastructure"));
const InactiveUsers = lazy(() => import("./pages/admin/InactiveUsers"));
const AdminChangelog = lazy(() => import("./pages/admin/AdminChangelog"));
const AdminNotifications = lazy(() => import("./pages/admin/AdminNotifications"));
const ProjectDetails = lazy(() => import("./pages/ProjectDetails"));
const ProjectAdherenceForm = lazy(() => import("./pages/ProjectAdherenceForm"));
const ProjectTransitionForm = lazy(() => import("./pages/ProjectTransitionForm"));
const ProjectsKanban = lazy(() => import("./pages/ProjectsKanban"));
const PosPanorama = lazy(() => import("./pages/PosPanorama"));
const PosPanoramaGeral = lazy(() => import("./pages/PosPanoramaGeral"));
const Copilot = lazy(() => import("./pages/Copilot"));
const CopilotAccess = lazy(() => import("./pages/admin/CopilotAccess"));
const CopilotUsage = lazy(() => import("./pages/admin/CopilotUsage"));
const PosAiLogs = lazy(() => import("./pages/admin/PosAiLogs"));
const PosAiLinksChats = lazy(() => import("./pages/assistants/PosAiLinksChats"));
const KnowledgeEditorPage = lazy(
  () => import("./pages/assistants/KnowledgeEditorPage"),
);
const ModuleOverview = lazy(() => import("./pages/ModuleOverview"));
const OrionUpdatesPage = lazy(
  () => import("./pages/orion-updates/OrionUpdatesPage"),
);

const queryClient = new QueryClient();

// Loading fallback component
const PageLoader = () => (
  <div className="flex items-center justify-center h-full">
    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
  </div>
);

const LegacyPosAiLogsRedirect = () => {
  const location = useLocation();
  return <Navigate to={`/assistentes/logs${location.search}`} replace />;
};

const ProjectAdherenceRouteWrapper = () => {
  const isPrintMode =
    new URLSearchParams(window.location.search).get("print") === "true";

  return (
    <ProtectedRoute>
      {isPrintMode ? (
        <Suspense fallback={<PageLoader />}>
          <RequirePermission resource="projects">
            <ProjectAdherenceForm />
          </RequirePermission>
        </Suspense>
      ) : (
        <MainLayout>
          <Suspense fallback={<PageLoader />}>
            <RequirePermission resource="projects">
              <ProjectAdherenceForm />
            </RequirePermission>
          </Suspense>
        </MainLayout>
      )}
    </ProtectedRoute>
  );
};

const OrionUpdatesOverviewRoute = () => (
  <ProtectedRoute>
    <MainLayout>
      <Suspense fallback={<PageLoader />}>
        <RequirePermission resource="menu_atualizacoes">
          <ModuleOverview moduleName="Orion Changelog" />
        </RequirePermission>
      </Suspense>
    </MainLayout>
  </ProtectedRoute>
);

const OrionUpdatesManagementRoute = () => (
  <ProtectedRoute>
    <MainLayout>
      <Suspense fallback={<PageLoader />}>
        <RequirePermission resource="orion_updates_management">
          <OrionUpdatesPage />
        </RequirePermission>
      </Suspense>
    </MainLayout>
  </ProtectedRoute>
);

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider defaultTheme="dark" storageKey="vite-ui-theme">
      <PwaProvider>
        <TooltipProvider>
          <Toaster />
          <SonnerToaster />
          <ChunkErrorBoundary>
            <AuthProvider>
              <BrowserRouter
                future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
              >
            <Suspense fallback={<PageLoader />}>
            <Routes>
              {/* Public Routes */}
              <Route path="/login" element={<Login />} />
              <Route
                path="/reset-password"
                element={
                  <Suspense fallback={<PageLoader />}>
                    <ResetPassword />
                  </Suspense>
                }
              />
              <Route
                path="/roadmap/:token"
                element={
                  <Suspense fallback={<PageLoader />}>
                    <RoadmapPage />
                  </Suspense>
                }
              />
              <Route
                path="/public/checklist/:id"
                element={
                  <Suspense fallback={<PageLoader />}>
                    <PublicChecklist />
                  </Suspense>
                }
              />
              <Route
                path="/public/infra-coleta/:id"
                element={
                  <Suspense fallback={<PageLoader />}>
                    <PublicInfraCollection />
                  </Suspense>
                }
              />
              <Route
                path="/public/pos-chat/:id"
                element={
                  <Suspense fallback={<PageLoader />}>
                    <PublicPosChat />
                  </Suspense>
                }
              />
              <Route
                path="/nps/responder/:token"
                element={
                  <Suspense fallback={<PageLoader />}>
                    <PublicNpsResponse />
                  </Suspense>
                }
              />
              <Route
                path="/projects/:id/adherence"
                element={<ProjectAdherenceRouteWrapper />}
              />
              <Route
                path="/atualizacoes"
                element={<OrionUpdatesOverviewRoute />}
              />
              <Route
                path="/atualizacoes/gestao"
                element={<OrionUpdatesManagementRoute />}
              />
              <Route
                path="/atualizacoes/*"
                element={
                  <Suspense fallback={<PageLoader />}>
                    <OrionUpdatesPage />
                  </Suspense>
                }
              />

              <Route path="/admin/pos-ai-logs" element={<LegacyPosAiLogsRedirect />} />

              {/* Admin Routes */}
              <Route
                path="/admin"
                element={
                  <Suspense fallback={<PageLoader />}>
                    <AdminLayout />
                  </Suspense>
                }
              >
                <Route
                  index
                  element={
                    <Suspense fallback={<PageLoader />}>
                      <RequirePermission resource="admin_dashboard">
                        <AdminDashboard />
                      </RequirePermission>
                    </Suspense>
                  }
                />
                <Route
                  path="users"
                  element={
                    <Suspense fallback={<PageLoader />}>
                      <RequirePermission resource="users">
                        <UserManagement />
                      </RequirePermission>
                    </Suspense>
                  }
                />
                <Route
                  path="mapeamento"
                  element={
                    <Suspense fallback={<PageLoader />}>
                      <RequirePermission resource="operational_mapping">
                        <OperationalMapping />
                      </RequirePermission>
                    </Suspense>
                  }
                />
                <Route
                  path="roles"
                  element={
                    <Suspense fallback={<PageLoader />}>
                      <RequirePermission resource="roles">
                        <RolesManagement />
                      </RequirePermission>
                    </Suspense>
                  }
                />
                <Route
                  path="teams-config"
                  element={
                    <Suspense fallback={<PageLoader />}>
                      <RequirePermission resource="teams">
                        <TeamConfiguration />
                      </RequirePermission>
                    </Suspense>
                  }
                />
                <Route
                  path="audit"
                  element={
                    <Suspense fallback={<PageLoader />}>
                      <RequirePermission resource="audit_logs">
                        <AuditLogPage />
                      </RequirePermission>
                    </Suspense>
                  }
                />
                <Route
                  path="settings"
                  element={
                    <Suspense fallback={<PageLoader />}>
                      <RequirePermission resource="settings">
                        <AdminSettings />
                      </RequirePermission>
                    </Suspense>
                  }
                />
                <Route
                  path="vacations"
                  element={
                    <Suspense fallback={<PageLoader />}>
                      <RequirePermission resource="vacations">
                        <VacationManagement />
                      </RequirePermission>
                    </Suspense>
                  }
                />
                <Route
                  path="storage"
                  element={
                    <Suspense fallback={<PageLoader />}>
                      <RequirePermission resource="storage">
                        <SystemStorage />
                      </RequirePermission>
                    </Suspense>
                  }
                />
                <Route
                  path="infra"
                  element={
                    <Suspense fallback={<PageLoader />}>
                      <RequirePermission resource="infra_hardware">
                        <SystemInfrastructure />
                      </RequirePermission>
                    </Suspense>
                  }
                />
                <Route
                  path="inactive-users"
                  element={
                    <Suspense fallback={<PageLoader />}>
                      <RequirePermission resource="inactive_users">
                        <InactiveUsers />
                      </RequirePermission>
                    </Suspense>
                  }
                />
                <Route
                  path="copilot"
                  element={
                    <Suspense fallback={<PageLoader />}>
                      <RequirePermission resource="copilot_admin">
                        <CopilotAccess />
                      </RequirePermission>
                    </Suspense>
                  }
                />
                <Route
                  path="copilot-usage"
                  element={
                    <Suspense fallback={<PageLoader />}>
                      <RequirePermission resource="copilot_usage">
                        <CopilotUsage />
                      </RequirePermission>
                    </Suspense>
                  }
                />
                <Route
                  path="changelog"
                  element={
                    <Suspense fallback={<PageLoader />}>
                      <RequirePermission resource="admin_changelog">
                        <AdminChangelog />
                      </RequirePermission>
                    </Suspense>
                  }
                />
                <Route
                  path="notifications"
                  element={
                    <Suspense fallback={<PageLoader />}>
                      <RequirePermission resource="admin_notifications">
                        <AdminNotifications />
                      </RequirePermission>
                    </Suspense>
                  }
                />
              </Route>

              {/* Protected App Routes */}
              <Route
                path="/*"
                element={
                  <ProtectedRoute>
                    <MainLayout>
                      <Suspense fallback={<PageLoader />}>
                        <Routes>
                          <Route path="/" element={<Home />} />
                          <Route
                            path="/deployments/secondary-products"
                            element={
                              <RequirePermission resource="secondary_products">
                                <DeploymentsSecondaryProducts />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/deployments/environment-config"
                            element={
                              <RequirePermission resource="environment_config">
                                <DeploymentsEnvironmentConfig />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/environment-config"
                            element={<Navigate to="/deployments/environment-config" replace />}
                          />
                          <Route
                            path="/meu-dia"
                            element={
                              <RequirePermission resource="work_center">
                                <MyDay />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/meu-dia/quadro"
                            element={
                              <RequirePermission resource="work_board">
                                <MyDayBoard />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/implantacao"
                            element={
                              <RequirePermission resource="menu_implantacao">
                                <ModuleOverview moduleName="Implantação" />
                              </RequirePermission>
                            }
                          />
                          <Route path="/calendario" element={<Navigate to="/agenda-analistas" replace />} />
                          <Route
                            path="/commercial"
                            element={
                              <RequirePermission resource="menu_comercial">
                                <ModuleOverview moduleName="Comercial" />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/conversion"
                            element={
                              <RequirePermission resource="menu_conversao">
                                <ModuleOverview moduleName="Conversão" />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/orion-tn-models"
                            element={
                              <RequirePermission resource="menu_orion">
                                <ModuleOverview moduleName="Modelos Editor OrionTN" />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/assistentes"
                            element={
                              <RequirePermission resource="menu_assistentes">
                                <ModuleOverview moduleName="Assistentes" />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/dashboard"
                            element={
                              <RequirePermission resource="dashboard">
                                <ModuleOverview moduleName="Dashboard" />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/dashboard/indicadores"
                            element={
                              <RequirePermission resource="dashboard_view">
                                <DashboardV2 />
                              </RequirePermission>
                            }
                          />
                          <Route path="/copilot" element={<Copilot />} />
                          <Route
                            path="/dashboard/kanban"
                            element={
                              <RequirePermission resource="kanban">
                                <ProjectsKanban />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/dashboard/pos-implantacao"
                            element={
                              <RequirePermission resource="pos_panorama">
                                <PosPanorama />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/dashboard/pos-panorama-geral"
                            element={
                              <RequirePermission resource="pos_panorama_geral">
                                <PosPanoramaGeral />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/projects"
                            element={
                              <RequirePermission resource="projects">
                                <Index />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/projects/:id"
                            element={
                              <RequirePermission resource="projects">
                                <ProjectDetails />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/projects/:id/transition"
                            element={
                              <RequirePermission resource="implantadores_transicao">
                                <ProjectTransitionForm />
                              </RequirePermission>
                            }
                          />

                          <Route
                            path="/calendar"
                            element={
                              <RequirePermission resource="calendar_projects">
                                <Calendar />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/agenda-analistas"
                            element={
                              <RequirePermission resource="calendar_analysts">
                                <AgendaAnalistas />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/compare"
                            element={
                              <RequirePermission resource="compare_projects">
                                <CompareProjects />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/reports"
                            element={
                              <RequirePermission resource="reports">
                                <Reports />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/reports/infra"
                            element={
                              <RequirePermission resource="reports">
                                <Navigate to="/reports?tab=infra-progress" replace />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/reports/infra-status"
                            element={
                              <RequirePermission resource="reports">
                                <Navigate to="/reports?tab=infra-progress" replace />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/analytics"
                            element={
                              <RequirePermission resource="analytics">
                                <Analytics />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/deployments"
                            element={
                              <RequirePermission resource="deployments_next">
                                <NextDeployments />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/deployments/latest"
                            element={
                              <RequirePermission resource="deployments_latest">
                                <LatestDeployments />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/deployments/tickets"
                            element={
                              <RequirePermission resource="chamados_query">
                                <DeploymentsTickets />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/deployments/tickets-legacy"
                            element={
                              <RequirePermission resource="chamados_legacy_query">
                                <DeploymentsLegacyTickets />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/commercial/blockers"
                            element={
                              <RequirePermission resource="commercial_blockers">
                                <CommercialBlockers />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/commercial/priorizacao"
                            element={
                              <RequirePermission resource="commercial_prioritization">
                                <CommercialPrioritization />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/commercial/contacts"
                            element={
                              <RequirePermission resource="commercial_contacts">
                                <CommercialContacts />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/commercial/customers"
                            element={
                              <RequirePermission resource="commercial_customers">
                                <CommercialCustomers />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/commercial/client/:id"
                            element={
                              <RequirePermission resource="commercial_customers">
                                <ClientOverview />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/commercial/client/:id/timeline"
                            element={
                              <RequirePermission resource="commercial_customers">
                                <CustomerTimeline />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/commercial/deployment-forms"
                            element={
                              <Navigate to="/commercial/checklists" replace />
                            }
                          />
                          <Route
                            path="/commercial/checklists"
                            element={
                              <RequirePermission resource="commercial_checklists">
                                <CommercialChecklists />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/commercial/checklists/questions"
                            element={
                              <RequirePermission
                                resource="commercial_checklist_questions"
                                action="manage"
                              >
                                <EditarChecklistComercial />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/conversion/atividades"
                            element={
                              <RequirePermission resource="conversion_home">
                                <Conversion />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/implantadores/homologation"
                            element={
                              <RequirePermission resource="conversion_homologation">
                                <ImplantadoresHomologation />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/conversion/engines"
                            element={
                              <RequirePermission resource="conversion_engines">
                                <ConversionEngines />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/orion-tn-models/dashboard"
                            element={
                              <RequirePermission resource="orion_dashboard">
                                <OrionTNDashboard />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/sd"
                            element={
                              <RequirePermission resource="menu_sd">
                                <ModuleOverview moduleName="SD" />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/sd/solucoes"
                            element={
                              <RequirePermission resource="sd_solutions">
                                <SdSolutions />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/sd/horas"
                            element={
                              <RequirePermission resource="sd_time_entries">
                                <SdTimeManagement />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/sd/consulta-horas"
                            element={
                              <RequirePermission resource="sd_time_management">
                                <SdTimeManagementReport />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/sd/bi-atendimento"
                            element={
                              <RequirePermission resource="sd_attendance_bi">
                                <SdAttendanceBi />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/sd/encerramentos"
                            element={
                              <RequirePermission resource="sd_closures">
                                <SdClosures />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/assistentes/conhecimento"
                            element={
                              <RequirePermission resource="assistants_knowledge">
                                <KnowledgeEditorPage />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/assistentes/logs"
                            element={
                              <RequirePermission resource="pos_ai_logs">
                                <PosAiLogs />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/assistentes/links-chats"
                            element={
                              <RequirePermission resource="pos_ai_logs">
                                <PosAiLinksChats />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/assistentes/base-conhecimento/orion-tn"
                            element={
                              <Navigate to="/assistentes/conhecimento" replace />
                            }
                          />
                          <Route
                            path="/orion-tn-models/projects"
                            element={
                              <RequirePermission resource="orion_projects">
                                <OrionTNProjects />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/orion-tn-models/editor/:projectId?"
                            element={
                              <RequirePermission resource="orion_editor">
                                <OrionTNModels />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/orion-tn-models/:projectId"
                            element={
                              <RequirePermission resource="orion_editor">
                                <OrionTNModels />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/implantadores"
                            element={
                              <RequirePermission resource="menu_implantadores">
                                <ModuleOverview moduleName="Implantadores" />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/implantadores/aderencia"
                            element={
                              <RequirePermission resource="implantadores_aderencia">
                                <ImplantadoresAderencia />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/implantadores/aderencia/finalizadas"
                            element={
                              <RequirePermission resource="implantadores_aderencia_finalizadas">
                                <AderenciasFinalizadas />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/implantadores/aderencia/:systemType"
                            element={
                              <RequirePermission resource="implantadores_aderencia">
                                <ImplantadoresAderencia />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/implantadores/treinamento"
                            element={
                              <RequirePermission resource="implantadores_treinamento">
                                <TreinamentoPlaceholder />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/implantadores/transicao"
                            element={
                              <RequirePermission resource="implantadores_transicao">
                                <TransicaoPlaceholder />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/cs-cx"
                            element={
                              <RequirePermission resource="cs_cx_home">
                                <ModuleOverview moduleName="CS/CX" />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/cs-cx/registros"
                            element={
                              <RequirePermission resource="cs_cx_registros">
                                <CsCxRequests />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/cs-cx/cartorios"
                            element={
                              <RequirePermission resource="cs_cx_cartorios">
                                <CsCxRegistryOffices />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/cs-cx/contatos"
                            element={
                              <RequirePermission resource="cs_cx_contatos">
                                <CsCxContacts />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/cs-cx/agendamentos"
                            element={
                              <RequirePermission resource="cs_cx_agendamentos">
                                <CsCxAppointments />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/cs-cx/rotinas"
                            element={
                              <RequirePermission resource="cs_cx_rotinas">
                                <CsCxRoutines />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/cs-cx/visitas"
                            element={
                              <RequirePermission resource="cs_cx_visitas">
                                <CsCxVisits />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/cs-cx/nps"
                            element={
                              <RequirePermission resource="cs_cx_nps">
                                <CsCxNps />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/cs-cx/relatorios"
                            element={
                              <RequirePermission resource="cs_cx_reports">
                                <CsCxReports />
                              </RequirePermission>
                            }
                          />
                          <Route
                            path="/cs-cx/admin"
                            element={
                              <RequirePermission resource="cs_cx_admin">
                                <CsCxAdmin />
                              </RequirePermission>
                            }
                          />
                          <Route path="*" element={<NotFound />} />
                        </Routes>
                      </Suspense>
                    </MainLayout>
                  </ProtectedRoute>
                }
              />
            </Routes>
            </Suspense>
            </BrowserRouter>
          </AuthProvider>
          </ChunkErrorBoundary>
        </TooltipProvider>
      </PwaProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
