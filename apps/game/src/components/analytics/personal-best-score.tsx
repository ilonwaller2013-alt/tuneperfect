import { createMemo, Show } from "solid-js";
import IconHash from "~icons/lucide/hash";
import IconTrendingUp from "~icons/lucide/trending-up";

import { t } from "~/lib/i18n";
import { lobbyStore } from "~/stores/lobby";
import { localStore } from "~/stores/local";
import { settingsStore } from "~/stores/settings";

interface PersonalBestScoreProps {
  songHash: string;
}

export function PersonalBestScore(props: PersonalBestScoreProps) {
  const difficulty = () => settingsStore.general().difficulty;

  const bestScore = createMemo(() => {
    const players = lobbyStore.localPlayersInLobby();
    const candidates = players.length > 0 ? players : localStore.players();

    let best: number | undefined;

    for (const player of candidates) {
      const score = localStore.getScore(player.id, props.songHash, difficulty());
      if (score !== undefined && (best === undefined || score > best)) {
        best = score;
      }
    }

    return best;
  });

  const attemptCount = createMemo(() => {
    const players = lobbyStore.localPlayersInLobby();
    const candidates = players.length > 0 ? players : localStore.players();

    return candidates.reduce((total, player) => {
      return total + localStore.getScoreAttemptsForSong(player.id, props.songHash, difficulty()).length;
    }, 0);
  });

  return (
    <Show when={bestScore()}>
      {(score) => (
        <div class="flex items-center gap-3 text-sm text-white/80">
          <span class="flex items-center gap-1 font-semibold text-white">
            <IconTrendingUp class="h-4 w-4" />
            {t("analytics.personalBest")}
          </span>
          <span class="flex items-center gap-1 tabular-nums">
            <IconHash class="h-3.5 w-3.5" />
            {score().toLocaleString("en-US", { maximumFractionDigits: 0 })}
          </span>
          <Show when={attemptCount() > 1}>
            <span class="text-white/50">
              {t("analytics.attemptCount", { count: attemptCount().toString() })}
            </span>
          </Show>
        </div>
      )}
    </Show>
  );
}
