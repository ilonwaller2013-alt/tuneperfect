import { createFileRoute, useNavigate } from "@tanstack/solid-router";
import { createEffect, createMemo, createSignal, For, on, Show } from "solid-js";
import IconHash from "~icons/lucide/hash";

import { ScoreProgressChart, type ScoreProgressPoint } from "~/components/analytics/score-progress-chart";
import Layout from "~/components/layout";
import SettingsFooter from "~/components/settings-footer";
import TitleBar from "~/components/title-bar";
import Avatar from "~/components/ui/avatar";
import { createLoop } from "~/hooks/loop";
import { useNavigation } from "~/hooks/navigation";
import { t } from "~/lib/i18n";
import { playSound } from "~/lib/sound";
import { lobbyStore } from "~/stores/lobby";
import { localStore } from "~/stores/local";
import { settingsStore } from "~/stores/settings";
import { songsStore } from "~/stores/songs";

export const Route = createFileRoute("/settings/analytics/")({
  component: AnalyticsComponent,
});

function AnalyticsComponent() {
  const navigate = useNavigate();
  const difficulty = () => settingsStore.general().difficulty;

  const onBack = () => {
    playSound("confirm");
    navigate({ to: "/settings" });
  };

  const availablePlayers = createMemo(() => {
    const lobbyPlayers = lobbyStore.localPlayersInLobby();
    if (lobbyPlayers.length > 0) return lobbyPlayers;
    return localStore.players();
  });

  const [selectedPlayerId, setSelectedPlayerId] = createSignal<string | null>(null);

  createEffect(() => {
    const players = availablePlayers();
    const current = selectedPlayerId();

    if (players.length === 0) {
      setSelectedPlayerId(null);
      return;
    }

    if (!current || !players.some((player) => player.id === current)) {
      setSelectedPlayerId(players[0]?.id ?? null);
    }
  });

  const selectedPlayer = createMemo(() => {
    const id = selectedPlayerId();
    if (!id) return null;
    return localStore.getPlayer(id);
  });

  const songSummaries = createMemo(() => {
    const playerId = selectedPlayerId();
    if (!playerId) return [];
    return localStore.getSongSummariesInPlayOrder(playerId, difficulty());
  });

  const songsByHash = createMemo(() => {
    const map = new Map<string, { title: string; artist: string }>();
    for (const song of songsStore.songs()) {
      map.set(song.hash, { title: song.title, artist: song.artist });
    }
    return map;
  });

  const chartPoints = createMemo((): ScoreProgressPoint[] => {
    return songSummaries().map((summary, index) => {
      const song = songsByHash().get(summary.songHash);
      const label = song ? `${song.artist} - ${song.title}` : summary.songHash.slice(0, 8);

      return {
        index: index + 1,
        label,
        score: summary.bestScore,
      };
    });
  });

  const selectedSongSummary = createMemo(() => {
    const summaries = songSummaries();
    if (summaries.length === 0) return null;
    return summaries[summaries.length - 1] ?? null;
  });

  const selectedSongAttempts = createMemo(() => {
    const playerId = selectedPlayerId();
    const summary = selectedSongSummary();
    if (!playerId || !summary) return [];
    return localStore.getScoreAttemptsForSong(playerId, summary.songHash, difficulty());
  });

  const playerCount = createMemo(() => Math.max(availablePlayers().length, 1));
  const playerLoop = createLoop(playerCount);

  useNavigation(() => ({
    layer: 0,
    onKeydown(event) {
      if (event.action === "back") {
        onBack();
      } else if (event.action === "left" && availablePlayers().length > 1) {
        playerLoop.decrement();
      } else if (event.action === "right" && availablePlayers().length > 1) {
        playerLoop.increment();
      }
    },
  }));

  createEffect(
    on(
      () => playerLoop.position(),
      (index) => {
        const players = availablePlayers();
        if (players.length === 0) return;
        const player = players[Math.min(index, players.length - 1)];
        if (player) setSelectedPlayerId(player.id);
      },
      { defer: true },
    ),
  );

  createEffect(
    on(
      playerLoop.position,
      () => {
        if (availablePlayers().length > 1) {
          playSound("select");
        }
      },
      { defer: true },
    ),
  );

  return (
    <Layout
      intent="secondary"
      header={<TitleBar title={t("settings.title")} description={t("analytics.title")} onBack={onBack} />}
      footer={<SettingsFooter />}
    >
      <div class="flex h-full min-h-0 flex-col gap-6">
        <Show
          when={availablePlayers().length > 0}
          fallback={<p class="text-center text-white/60">{t("analytics.noPlayers")}</p>}
        >
          <div class="flex items-center justify-center gap-3">
            <For each={availablePlayers()}>
              {(player, index) => (
                <button
                  type="button"
                  class="flex items-center gap-2 rounded-lg px-3 py-2 transition-all"
                  classList={{
                    "bg-white/20 ring-2 ring-white/40": selectedPlayerId() === player.id,
                    "bg-black/20 opacity-60": selectedPlayerId() !== player.id,
                    "ring-2 ring-cyan-300": playerLoop.position() === index(),
                  }}
                  onClick={() => {
                    setSelectedPlayerId(player.id);
                    playerLoop.set(index());
                    playSound("select");
                  }}
                >
                  <Avatar user={player} class="h-8 w-8" />
                  <span class="font-medium">{player.username}</span>
                </button>
              )}
            </For>
          </div>
        </Show>

        <Show
          when={chartPoints().length > 0}
          fallback={<p class="text-center text-white/60">{t("analytics.noData")}</p>}
        >
          <div class="flex min-h-0 grow flex-col gap-4">
            <div>
              <h2 class="text-lg font-semibold">{t("analytics.progressTitle")}</h2>
              <p class="text-sm text-white/60">{t("analytics.progressDescription")}</p>
            </div>

            <div class="min-h-60 rounded-xl bg-black/20 p-4">
              <ScoreProgressChart points={chartPoints()} class="h-60 w-full" />
            </div>

            <div class="styled-scrollbars min-h-0 flex-1 overflow-y-auto">
              <table class="w-full text-left text-sm">
                <thead class="sticky top-0 bg-black/40 text-white/60">
                  <tr>
                    <th class="px-3 py-2">#</th>
                    <th class="px-3 py-2">{t("analytics.song")}</th>
                    <th class="px-3 py-2">{t("analytics.best")}</th>
                    <th class="px-3 py-2">{t("analytics.latest")}</th>
                    <th class="px-3 py-2">{t("analytics.attempts")}</th>
                  </tr>
                </thead>
                <tbody>
                  <For each={songSummaries()}>
                    {(summary, index) => {
                      const song = () => songsByHash().get(summary.songHash);
                      return (
                        <tr class="border-t border-white/10">
                          <td class="px-3 py-2 tabular-nums">{index() + 1}</td>
                          <td class="px-3 py-2">
                            <div class="font-medium">{song()?.title ?? summary.songHash.slice(0, 8)}</div>
                            <div class="text-xs text-white/50">{song()?.artist ?? t("analytics.unknownSong")}</div>
                          </td>
                          <td class="px-3 py-2 tabular-nums">
                            <span class="inline-flex items-center gap-1">
                              <IconHash class="h-3.5 w-3.5" />
                              {summary.bestScore.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                            </span>
                          </td>
                          <td class="px-3 py-2 tabular-nums">
                            {summary.latestScore.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                          </td>
                          <td class="px-3 py-2 tabular-nums">{summary.attempts}</td>
                        </tr>
                      );
                    }}
                  </For>
                </tbody>
              </table>
            </div>

            <Show when={selectedSongSummary() && selectedSongAttempts().length > 0}>
              <div class="rounded-xl bg-black/20 p-4">
                <h3 class="mb-2 font-semibold">{t("analytics.latestSongAttempts")}</h3>
                <div class="flex flex-wrap gap-2">
                  <For each={selectedSongAttempts()}>
                    {(attempt, index) => (
                      <span class="rounded-md bg-white/10 px-2 py-1 text-sm tabular-nums">
                        #{index() + 1}: {attempt.score.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                      </span>
                    )}
                  </For>
                </div>
              </div>
            </Show>
          </div>
        </Show>

        <Show when={selectedPlayer()}>
          {(player) => (
            <p class="text-center text-xs text-white/40">
              {t("analytics.summaryFor", { player: player().username })}
            </p>
          )}
        </Show>
      </div>
    </Layout>
  );
}
