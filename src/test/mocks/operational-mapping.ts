import { vi } from "vitest";

vi.mock("@/hooks/useOperationalMapping", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/hooks/useOperationalMapping")>()),
  useOperationalCollaborators: () => ({ data: [], isLoading: false }),
  useMyMappedSystems: () => ({
    isLoading: false,
    orionSystems: [],
    legacySystems: [],
    orionNames: [],
    legacyNames: [],
    hasSpecificOrionSubset: false,
    singleOrionSystemName: null,
  }),
}));
