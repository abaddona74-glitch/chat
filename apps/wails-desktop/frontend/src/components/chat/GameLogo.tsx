import { Game } from "iconsax-react";
import counterStrike2 from "../../assets/games/counter-strike-2.png";
import dota2 from "../../assets/games/dota-2.png";
import fortnite from "../../assets/games/fortnite.png";
import leagueOfLegends from "../../assets/games/league-of-legends.png";
import minecraft from "../../assets/games/minecraft.png";
import mobileLegends from "../../assets/games/mobile-legends.png";
import pubg from "../../assets/games/pubg.png";
import roblox from "../../assets/games/roblox.png";
import valorant from "../../assets/games/valorant.png";

/** Logos by game name in lower case. To add one, put its PNG in assets/games and list it here. */
const LOGOS: Record<string, string> = {
  "counter-strike 2": counterStrike2,
  "dota 2": dota2,
  "league of legends": leagueOfLegends,
  valorant,
  "pubg: battlegrounds": pubg,
  // The name the desktop app gives the running game.
  pubg,
  minecraft,
  fortnite,
  roblox,
  "mobile legends": mobileLegends,
};

/** The game's own logo in a tile, or the common icon for games without one. */
export function GameLogo({ name, size, className }: { name: string; size: number; className: string }) {
  const logo = LOGOS[name.trim().toLowerCase()];
  return (
    <span className={logo ? `${className} has-logo` : className}>
      {logo ? <img src={logo} alt="" draggable={false} /> : <Game size={size} variant="Linear" color="currentColor" />}
    </span>
  );
}
