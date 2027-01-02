// Existing deployments keep their original integrations and data in this project.
export const LEGACY_PROJECT_ID = "00000000-0000-4000-8000-000000000001";
export const LEGACY_PROJECT_NAME = "TRIAS";

export function getProjectDisplayName(projectId: string, name: string): string {
  return projectId === LEGACY_PROJECT_ID && name === "TRIASE" ? LEGACY_PROJECT_NAME : name;
}
