export const APP_NAME = "Ailene Coffee";

export function pageTitle(subtitle?: string): string {
  return subtitle ? `${subtitle} · ${APP_NAME}` : `Pre-order ${APP_NAME}`;
}
