// URL builders shared by the route table and the pages that link to it (no component imports, so no import cycles)
export const programEditPath = (programId: string) => `/programs/${programId}/edit`;
export const PRIVATE_PROGRAMS_PATH = "/programs/private";
export const PUBLIC_PROGRAMS_PATH = "/programs/public";
