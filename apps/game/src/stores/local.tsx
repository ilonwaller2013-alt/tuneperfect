import * as v from "valibot";

import type { LocalUser } from "~/lib/types";

import { createPersistentStore } from "../lib/utils/store";

const difficultySchema = v.picklist(["easy", "medium", "hard"]);

const scoreAttemptSchema = v.object({
  songHash: v.string(),
  score: v.number(),
  difficulty: difficultySchema,
  timestamp: v.number(),
});

export type ScoreAttempt = v.InferOutput<typeof scoreAttemptSchema>;

const localStoreSchema1_2_0 = v.object({
  version: v.literal("1.2.0"),
  players: v.array(
    v.object({
      id: v.string(),
      username: v.string(),
      image: v.optional(v.string()),
      type: v.literal("local"),
    }),
  ),
  scores: v.record(
    v.string(), // userId
    v.record(
      v.string(), // songHash
      v.record(difficultySchema, v.optional(v.number())), // difficulty -> score
    ),
  ),
  playedSongs: v.optional(
    v.record(
      v.string(), // songHash
      v.number(), // last played timestamp (ms since epoch)
    ),
    {},
  ),
  scoreHistory: v.optional(
    v.record(
      v.string(), // userId
      v.array(scoreAttemptSchema),
    ),
    {},
  ),
});

// Migration schema from v1.1.0 to v1.2.0
const localStoreSchema1_1_0 = v.pipe(
  v.object({
    version: v.literal("1.1.0"),
    players: v.array(
      v.object({
        id: v.string(),
        username: v.string(),
        image: v.optional(v.string()),
        type: v.literal("local"),
      }),
    ),
    scores: v.record(
      v.string(),
      v.record(v.string(), v.record(difficultySchema, v.optional(v.number()))),
    ),
    playedSongs: v.optional(
      v.record(v.string(), v.number()),
      {},
    ),
  }),
  v.transform(
    (data): v.InferInput<typeof localStoreSchema1_2_0> => ({
      ...data,
      version: "1.2.0",
      scoreHistory: {},
    }),
  ),
  localStoreSchema1_2_0,
);

// Migration schema from v1.0.0 to v1.2.0
const localStoreSchema1_0_0 = v.pipe(
  v.object({
    version: v.literal("1.0.0"),
    players: v.array(
      v.object({
        id: v.string(),
        username: v.string(),
        type: v.literal("local"),
      }),
    ),
    scores: v.record(v.string(), v.record(v.string(), v.number())),
  }),
  v.transform(
    (data): v.InferInput<typeof localStoreSchema1_2_0> => ({
      version: "1.2.0",
      players: data.players,
      playedSongs: {},
      scoreHistory: {},
      scores: Object.fromEntries(
        Object.entries(data.scores).map(([userId, userScores]) => [
          userId,
          Object.fromEntries(Object.entries(userScores).map(([songHash, score]) => [songHash, { easy: score }])),
        ]),
      ),
    }),
  ),
  localStoreSchema1_2_0,
);

const localStoreSchema = v.union([localStoreSchema1_0_0, localStoreSchema1_1_0, localStoreSchema1_2_0]);

export type LocalStore = v.InferOutput<typeof localStoreSchema>;
export type Difficulty = v.InferOutput<typeof difficultySchema>;

export interface SongScoreSummary {
  songHash: string;
  firstPlayedAt: number;
  bestScore: number;
  attempts: number;
  latestScore: number;
}

const defaultLocalSettings: LocalStore = {
  version: "1.2.0",
  players: [],
  scores: {},
  playedSongs: {},
  scoreHistory: {},
};

const localStoreInstance = createPersistentStore({
  filename: "local.json",
  schema: localStoreSchema,
  defaults: defaultLocalSettings,
});

export const localSettings = localStoreInstance.settings;
export const setLocalSettings = localStoreInstance.setSettings;
export const updateLocalSettings = localStoreInstance.updateSettings;
export const initializeLocalSettings = async () => {
  await localStoreInstance.initialize();

  if (!localSettings().scoreHistory) {
    updateLocalSettings("scoreHistory", () => ({}));
  }
};

function createLocalStore() {
  const generateId = () => {
    return crypto.randomUUID();
  };

  const addPlayer = (username: string) => {
    const newPlayer: LocalUser = {
      id: generateId(),
      username: username.trim(),
      type: "local",
    };

    updateLocalSettings("players", (prev) => [...prev, newPlayer]);
    return newPlayer;
  };

  const updatePlayer = (id: string, updates: Partial<Pick<LocalUser, "username" | "image">>) => {
    updateLocalSettings("players", (prev) =>
      prev.map((player) => (player.id === id ? { ...player, ...updates } : player)),
    );
  };

  const deletePlayer = (id: string) => {
    updateLocalSettings("players", (prev) => prev.filter((player) => player.id !== id));
    updateLocalSettings("scores", (prev) => {
      const newScores = { ...prev };
      delete newScores[id];
      return newScores;
    });
    updateLocalSettings("scoreHistory", (prev) => {
      const newHistory = { ...prev };
      delete newHistory[id];
      return newHistory;
    });
  };

  const getPlayer = (id: string) => {
    return localSettings().players.find((player) => player.id === id) || null;
  };

  const getScoreHistory = (userId?: string): ScoreAttempt[] => {
    const history = localSettings().scoreHistory ?? {};
    if (!userId) {
      return Object.values(history).flat();
    }
    return history[userId] ?? [];
  };

  const addScoreAttempt = (userId: string, songHash: string, difficulty: Difficulty, score: number) => {
    if (score <= 0) return;

    const attempt: ScoreAttempt = {
      songHash,
      score,
      difficulty,
      timestamp: Date.now(),
    };

    updateLocalSettings("scoreHistory", (prev) => {
      const history = prev ?? {};
      const userHistory = history[userId] ?? [];

      return {
        ...history,
        [userId]: [...userHistory, attempt],
      };
    });
  };

  const updateBestScore = (userId: string, songHash: string, difficulty: Difficulty, score: number) => {
    updateLocalSettings("scores", (prev) => {
      const userScores = prev[userId] || {};
      const songScores = userScores[songHash] || {};

      const existingScore = songScores[difficulty] || 0;

      if (score > existingScore) {
        return {
          ...prev,
          [userId]: {
            ...userScores,
            [songHash]: {
              ...songScores,
              [difficulty]: score,
            },
          },
        };
      }

      return prev;
    });
  };

  const addScore = (userId: string, songHash: string, difficulty: Difficulty, score: number) => {
    addScoreAttempt(userId, songHash, difficulty, score);
    updateBestScore(userId, songHash, difficulty, score);
  };

  const getScore = (userId: string, songHash: string, difficulty: Difficulty) => {
    return localSettings().scores[userId]?.[songHash]?.[difficulty];
  };

  const getScoreAttemptsForSong = (userId: string, songHash: string, difficulty?: Difficulty) => {
    return getScoreHistory(userId).filter((attempt) => {
      if (attempt.songHash !== songHash) return false;
      if (difficulty && attempt.difficulty !== difficulty) return false;
      return true;
    });
  };

  const getSongSummariesInPlayOrder = (userId: string, difficulty?: Difficulty): SongScoreSummary[] => {
    const history = getScoreHistory(userId);
    const filtered = difficulty ? history.filter((attempt) => attempt.difficulty === difficulty) : history;

    const bySong = new Map<string, ScoreAttempt[]>();

    for (const attempt of filtered) {
      const attempts = bySong.get(attempt.songHash) ?? [];
      attempts.push(attempt);
      bySong.set(attempt.songHash, attempts);
    }

    const summaries: SongScoreSummary[] = [];

    for (const [songHash, attempts] of bySong.entries()) {
      const sortedAttempts = [...attempts].sort((a, b) => a.timestamp - b.timestamp);
      const firstAttempt = sortedAttempts[0];
      const latestAttempt = sortedAttempts[sortedAttempts.length - 1];

      if (!firstAttempt || !latestAttempt) continue;

      summaries.push({
        songHash,
        firstPlayedAt: firstAttempt.timestamp,
        bestScore: Math.max(...sortedAttempts.map((attempt) => attempt.score)),
        attempts: sortedAttempts.length,
        latestScore: latestAttempt.score,
      });
    }

    return summaries.sort((a, b) => a.firstPlayedAt - b.firstPlayedAt);
  };

  const markSongPlayed = (songHash: string) => {
    updateLocalSettings("playedSongs", (prev) => ({
      ...prev,
      [songHash]: Date.now(),
    }));
  };

  const isSongPlayed = (songHash: string) => {
    return localSettings().playedSongs[songHash] !== undefined;
  };

  const getScoresForSong = (songHash: string, difficulty: Difficulty) => {
    const currentScores = localSettings().scores;
    const result: { user: LocalUser; score: number }[] = [];

    for (const [userId, userScores] of Object.entries(currentScores)) {
      const scoreData = userScores[songHash];
      const score = scoreData?.[difficulty];
      if (score !== undefined) {
        const user = getPlayer(userId);
        if (user) {
          result.push({ user, score });
        }
      }
    }

    return result;
  };

  return {
    players: () => localSettings().players,
    addPlayer,
    updatePlayer,
    deletePlayer,
    getPlayer,
    addScore,
    addScoreAttempt,
    updateBestScore,
    getScore,
    getScoreAttemptsForSong,
    getSongSummariesInPlayOrder,
    getScoresForSong,
    markSongPlayed,
    isSongPlayed,
  };
}

export const localStore = createLocalStore();
