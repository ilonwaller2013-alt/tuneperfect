import { createMemo, For, Show } from "solid-js";

import { MAX_POSSIBLE_SCORE } from "~/lib/utils/score";

export interface ScoreProgressPoint {
  index: number;
  label: string;
  score: number;
}

interface ScoreProgressChartProps {
  points: ScoreProgressPoint[];
  class?: string;
}

const CHART_WIDTH = 640;
const CHART_HEIGHT = 240;
const PADDING = { top: 16, right: 16, bottom: 40, left: 56 };

export function ScoreProgressChart(props: ScoreProgressChartProps) {
  const plotWidth = CHART_WIDTH - PADDING.left - PADDING.right;
  const plotHeight = CHART_HEIGHT - PADDING.top - PADDING.bottom;

  const chartData = createMemo(() => {
    const points = props.points;
    if (points.length === 0) return null;

    const maxScore = Math.max(MAX_POSSIBLE_SCORE, ...points.map((point) => point.score));

    const coordinates = points.map((point, index) => {
      const x = PADDING.left + (points.length === 1 ? plotWidth / 2 : (index / (points.length - 1)) * plotWidth);
      const y = PADDING.top + plotHeight - (point.score / maxScore) * plotHeight;
      return { ...point, x, y };
    });

    const linePath = coordinates.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`).join(" ");

    const yTicks = [0, maxScore * 0.25, maxScore * 0.5, maxScore * 0.75, maxScore];

    return { coordinates, linePath, maxScore, yTicks };
  });

  return (
    <div class={props.class}>
      <svg viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`} class="h-full w-full" role="img">
        <Show when={chartData()}>
          {(data) => (
            <>
              <For each={data().yTicks}>
                {(tick) => {
                  const y = PADDING.top + plotHeight - (tick / data().maxScore) * plotHeight;
                  return (
                    <g>
                      <line
                        x1={PADDING.left}
                        x2={CHART_WIDTH - PADDING.right}
                        y1={y}
                        y2={y}
                        class="stroke-white/10"
                        stroke-width="1"
                      />
                      <text x={PADDING.left - 8} y={y + 4} text-anchor="end" class="fill-white/50 text-[10px]">
                        {Math.round(tick).toLocaleString("en-US", { maximumFractionDigits: 0 })}
                      </text>
                    </g>
                  );
                }}
              </For>

              <path d={data().linePath} fill="none" class="stroke-cyan-400" stroke-width="3" stroke-linejoin="round" />

              <For each={data().coordinates}>
                {(point) => (
                  <g>
                    <circle cx={point.x} cy={point.y} r="5" class="fill-cyan-300" />
                    <title>{`${point.label}: ${point.score.toLocaleString("en-US", { maximumFractionDigits: 0 })}`}</title>
                  </g>
                )}
              </For>

              <For each={data().coordinates}>
                {(point) => (
                  <text x={point.x} y={CHART_HEIGHT - 8} text-anchor="middle" class="fill-white/60 text-[10px]">
                    #{point.index}
                  </text>
                )}
              </For>
            </>
          )}
        </Show>
      </svg>
    </div>
  );
}
