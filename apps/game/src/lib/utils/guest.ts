import { t } from "~/lib/i18n";
import type { GuestUser } from "~/lib/types";

export function createGuestUser(index: number): GuestUser {
  const number = index + 1;
  return {
    id: number === 1 ? "guest" : `guest-${number}`,
    username: number === 1 ? t("common.players.guest") : `${t("common.players.guest")} ${number}`,
    type: "guest",
  };
}

export function createGuestUsers(count: number): GuestUser[] {
  return Array.from({ length: count }, (_, index) => createGuestUser(index));
}
