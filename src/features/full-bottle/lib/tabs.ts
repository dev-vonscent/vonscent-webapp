/** Админы хуудасны табууд — `?tab=` (сервер ба клиент хоёулаа уншина). */
export const FB_TABS = ["overview", "offerings", "participants", "ledger"] as const;
export type FbTab = (typeof FB_TABS)[number];

export function initialFbTab(raw: string | undefined): FbTab {
  return (FB_TABS as readonly string[]).includes(raw ?? "") ? (raw as FbTab) : "overview";
}
