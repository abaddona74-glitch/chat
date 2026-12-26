import type { GameAnswer, GameInvite } from "../types";

/** A game to call someone to. `steamAppId` is there when Steam can start it. */
export type Game = { name: string; steamAppId?: number | null };
export type InviteTarget = { recipientId: string } | { groupId: string };

export const ANSWERS: { answer: GameAnswer; label: string }[] = [
  { answer: "YES", label: "Boraman" },
  { answer: "SOON", label: "5 daqiqada" },
  { answer: "NO", label: "Yo'q" },
];

/** The same answer said about someone else, after their name. */
export const ANSWER_ABOUT: Record<GameAnswer, string> = {
  YES: "boradi",
  SOON: "5 daqiqada boradi",
  NO: "hozir bora olmaydi",
};

/** Offered to everyone, also on a phone, where installed games can't be seen. */
const POPULAR: Game[] = [
  { name: "Counter-Strike 2", steamAppId: 730 },
  { name: "Dota 2", steamAppId: 570 },
  { name: "League of Legends" },
  { name: "Valorant" },
  { name: "PUBG: BATTLEGROUNDS", steamAppId: 578080 },
  { name: "Minecraft" },
  { name: "Fortnite" },
  { name: "Roblox" },
  { name: "Mobile Legends" },
];

const RECENT_KEY = "invite_recent_games";
const MAX_RECENT = 5;

function recentGames(): Game[] {
  try {
    const saved = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(saved) ? saved.filter((game) => typeof game?.name === "string") : [];
  } catch {
    return [];
  }
}

const isSame = (a: Game, b: Game) =>
  (Boolean(a.steamAppId) && a.steamAppId === b.steamAppId) || a.name.toLowerCase() === b.name.toLowerCase();

const withoutRepeats = (games: Game[]) => games.filter((game, i) => games.findIndex((g) => isSame(g, game)) === i);

export function rememberGame({ name, steamAppId }: Game) {
  const games = withoutRepeats([{ name, steamAppId }, ...recentGames()]).slice(0, MAX_RECENT);
  localStorage.setItem(RECENT_KEY, JSON.stringify(games));
}

/** What to choose from: the games of this computer, the running one first, between the recent and the popular. */
export function gamesToOffer(own: (Game & { running: boolean })[]): (Game & { running?: boolean })[] {
  const running = own.filter((game) => game.running);
  const installed = own.filter((game) => !game.running);
  return withoutRepeats([...running, ...recentGames(), ...installed, ...POPULAR]);
}

export const isOver = (invite: GameInvite) => Date.parse(invite.expiresAt) <= Date.now();

export const answerOf = (invite: GameInvite, userId: string) =>
  invite.answers.find((a) => a.userId === userId)?.answer;

/** Everyone who comes; the sender is always one of them. */
export const readyCount = (invite: GameInvite) => 1 + invite.answers.filter((a) => a.answer === "YES").length;
