import React, { useEffect, useRef } from 'react';
import { Chart, registerables, type ChartConfiguration } from 'chart.js';

Chart.register(...registerables);

export function ChartCanvas({
  config,
  heightClass = 'h-64',
  darkMode,
  testId,
}: {
  config: ChartConfiguration;
  heightClass?: string;
  darkMode: boolean;
  testId?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (chartRef.current) {
      chartRef.current.destroy();
      chartRef.current = null;
    }

    const tickColor = darkMode ? '#94a3b8' : '#475569';
    const gridColor = darkMode ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.07)';
    const legendColor = darkMode ? '#e2e8f0' : '#1e293b';

    const mergedConfig: ChartConfiguration = {
      ...config,
      options: {
        responsive: true,
        maintainAspectRatio: false,
        ...config.options,
        plugins: {
          ...config.options?.plugins,
          legend: {
            labels: {
              color: legendColor,
              font: { family: "'Plus Jakarta Sans', sans-serif", size: 12 },
            },
            ...config.options?.plugins?.legend,
          },
        },
        scales: config.options?.scales
          ? Object.fromEntries(
              Object.entries(config.options.scales).map(([key, scale]) => [
                key,
                {
                  ...scale,
                  ticks: { color: tickColor, ...(scale as { ticks?: object }).ticks },
                  grid: { color: gridColor, ...(scale as { grid?: object }).grid },
                },
              ])
            )
          : undefined,
      },
    };

    chartRef.current = new Chart(canvas, mergedConfig);

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [config, darkMode]);

  return (
    <div className={`relative w-full ${heightClass}`} data-testid={testId}>
      <canvas ref={canvasRef} />
    </div>
  );
}
