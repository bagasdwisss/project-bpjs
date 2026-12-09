// src/components/Common/BentoCharts.jsx
// Neo-Dark Bento AI Data Visualization Primitives
// Powered by Chart.js (Glowing Line, Hatched Donut) + Tactile SVG (Segmented Radial Gauge, Segmented Bars, Heatmap)

import React, { useMemo, useId } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  ArcElement,
  Filler,
  Tooltip,
  Legend
} from 'chart.js';
import { Line, Doughnut } from 'react-chartjs-2';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  ArcElement,
  Filler,
  Tooltip,
  Legend
);

/**
 * Generates a CanvasPattern diagonal hatching for Chart.js Donut/Area slices
 */
function createDiagonalHatchPattern(bgColor = '#1E1E24', stripeColor = 'rgba(255,255,255,0.14)') {
  if (typeof document === 'undefined') return bgColor;
  const pCanvas = document.createElement('canvas');
  pCanvas.width = 10;
  pCanvas.height = 10;
  const pCtx = pCanvas.getContext('2d');
  if (!pCtx) return bgColor;

  pCtx.fillStyle = bgColor;
  pCtx.fillRect(0, 0, 10, 10);
  pCtx.strokeStyle = stripeColor;
  pCtx.lineWidth = 1.5;
  pCtx.beginPath();
  pCtx.moveTo(-2, 10);
  pCtx.lineTo(10, -2);
  pCtx.moveTo(4, 12);
  pCtx.lineTo(12, 4);
  pCtx.stroke();

  return pCtx.createPattern(pCanvas, 'repeat') || bgColor;
}

/**
 * 1. GlowingLineChart — Chart.js with Neon Glow Canvas Plugin & Crisp White Capsule Tooltip
 */
export const GlowingLineChart = ({
  labels = [],
  data = [],
  label = 'Metrik',
  accent = 'emerald', // 'emerald' | 'violet'
  height = 190,
  unit = ''
}) => {
  const isViolet = accent === 'violet';
  const strokeHex = isViolet ? '#A78BFA' : '#10B981';
  const glowRgba = isViolet ? 'rgba(139, 92, 246, 0.7)' : 'rgba(16, 185, 129, 0.6)';

  const glowPlugin = useMemo(
    () => ({
      id: `neonGlow_${accent}`,
      beforeDatasetsDraw(chart) {
        const { ctx } = chart;
        ctx.save();
        ctx.shadowColor = glowRgba;
        ctx.shadowBlur = 12;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
      },
      afterDatasetsDraw(chart) {
        chart.ctx.restore();
      }
    }),
    [accent, glowRgba]
  );

  const chartData = useMemo(
    () => ({
      labels,
      datasets: [
        {
          label,
          data,
          borderColor: strokeHex,
          borderWidth: 2.5,
          tension: 0.4,
          fill: true,
          backgroundColor: (context) => {
            const { chart } = context;
            const { ctx, chartArea } = chart;
            if (!chartArea) return isViolet ? 'rgba(139, 92, 246, 0.14)' : 'rgba(16, 185, 129, 0.14)';
            const grad = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
            grad.addColorStop(0, isViolet ? 'rgba(139, 92, 246, 0.28)' : 'rgba(16, 185, 129, 0.28)');
            grad.addColorStop(1, 'rgba(9, 9, 11, 0)');
            return grad;
          },
          pointRadius: 3,
          pointHoverRadius: 6,
          pointBackgroundColor: '#09090B',
          pointBorderColor: strokeHex,
          pointBorderWidth: 2,
          pointHoverBackgroundColor: '#FFFFFF',
          pointHoverBorderColor: strokeHex,
          pointHoverBorderWidth: 2.5
        }
      ]
    }),
    [labels, data, label, strokeHex, isViolet]
  );

  const options = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#18181D',
          titleColor: '#FFFFFF',
          bodyColor: '#E4E4E7',
          borderColor: isViolet ? 'rgba(167, 139, 250, 0.45)' : 'rgba(16, 185, 129, 0.45)',
          borderWidth: 1,
          titleFont: { family: 'Plus Jakarta Sans, sans-serif', weight: '700', size: 11 },
          bodyFont: { family: 'Inter, sans-serif', weight: '600', size: 11 },
          padding: { top: 8, bottom: 8, left: 12, right: 12 },
          cornerRadius: 10,
          caretSize: 5,
          displayColors: false,
          callbacks: {
            label: (ctx) => `${label}: ${ctx.parsed.y}${unit ? ` ${unit}` : ''}`
          }
        }
      },
      scales: {
        x: {
          grid: { color: 'rgba(255, 255, 255, 0.04)', drawTicks: false },
          border: { display: false },
          ticks: {
            color: '#63636E',
            font: { size: 10, family: 'Inter, sans-serif' },
            padding: 8,
            autoSkip: true,
            maxRotation: 0
          }
        },
        y: {
          beginAtZero: true,
          grid: {
            color: 'rgba(255, 255, 255, 0.05)',
            drawTicks: false
          },
          border: { display: false, dash: [3, 4] },
          ticks: {
            color: '#63636E',
            font: { size: 10, family: 'Inter, sans-serif' },
            padding: 8,
            maxTicksLimit: 5
          }
        }
      }
    }),
    [label, unit, isViolet]
  );

  return (
    <div
      style={{
        height: `${height}px`,
        backgroundImage: 'radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)',
        backgroundSize: '14px 14px'
      }}
      className="relative w-full min-w-0 overflow-hidden rounded-xl p-1"
    >
      <Line data={chartData} options={options} plugins={[glowPlugin]} />
    </div>
  );
};

/**
 * 2. SegmentedRadialGauge — 20 Curved Capsule SVG Segments (Grade / Pass Rate / System Health)
 */
export const SegmentedRadialGauge = ({
  value = 0,
  max = 100,
  segments = 20,
  accent = 'emerald', // 'emerald' | 'violet'
  centerLabel = '',
  subLabel = '',
  size = 176
}) => {
  const uid = useId();
  const filterId = `segGlow_${accent}_${uid.replace(/:/g, '')}`;
  const clamped = Math.max(0, Math.min(max, Number(value) || 0));
  const pct = max > 0 ? clamped / max : 0;
  const activeCount = Math.round(pct * segments);

  const cx = 100;
  const cy = 100;
  const radius = 78;
  const startAngleDeg = -215;
  const sweepDeg = 250;
  const stepDeg = sweepDeg / (segments - 1);

  const activeColor = accent === 'violet' ? '#8B5CF6' : '#10B981';
  const activeGlow = accent === 'violet' ? 'rgba(139,92,246,0.55)' : 'rgba(16,185,129,0.55)';

  return (
    <div className="w-full max-w-full flex flex-col items-center justify-center relative select-none">
      <svg
        width={size}
        height={Math.round(size * 0.84)}
        viewBox="0 0 200 168"
        className="overflow-visible max-w-full h-auto"
        role="img"
        aria-label={`${centerLabel || `${Math.round(pct * 100)}%`} ${subLabel}`}
      >
        <defs>
          <filter id={filterId} x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy="0" stdDeviation="2.5" floodColor={activeGlow} />
          </filter>
        </defs>

        {Array.from({ length: segments }).map((_, idx) => {
          const angleDeg = startAngleDeg + idx * stepDeg;
          const angleRad = (angleDeg * Math.PI) / 180;
          const x = cx + radius * Math.cos(angleRad);
          const y = cy + radius * Math.sin(angleRad);
          const isActive = idx < activeCount;

          return (
            <rect
              key={idx}
              x={x - 3.5}
              y={y - 10}
              width="7"
              height="20"
              rx="3.5"
              fill={isActive ? activeColor : '#1E1E24'}
              stroke={isActive ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.05)'}
              strokeWidth="0.6"
              transform={`rotate(${angleDeg + 90}, ${x}, ${y})`}
              filter={isActive ? `url(#${filterId})` : undefined}
              className="transition-all duration-300"
            />
          );
        })}

        <text
          x="100"
          y="104"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="34"
          fontWeight="500"
          className="tabular-nums"
          style={{ fontFamily: 'Plus Jakarta Sans, sans-serif' }}
        >
          {centerLabel || `${Math.round(pct * 100)}%`}
        </text>
        {subLabel && (
          <text
            x="100"
            y="128"
            textAnchor="middle"
            fill="#A1A1AA"
            fontSize="11"
            fontWeight="600"
            style={{ fontFamily: 'Inter, sans-serif' }}
          >
            {subLabel}
          </text>
        )}
      </svg>
    </div>
  );
};

/**
 * 3. SegmentedBarComparison — Tactile Block-Segmented Horizontal KPI Progress Bars
 */
export const SegmentedBarComparison = ({ items = [], blocks = 12 }) => {
  return (
    <div className="w-full min-w-0 space-y-3">
      {items.map((item, idx) => {
        const val = Number(item.value || 0);
        const target = Math.max(1, Number(item.target || 1));
        const pct = Math.min(100, Math.round((val / target) * 100));
        const filledBlocks = Math.min(blocks, Math.round((pct / 100) * blocks));

        let activeBg = 'bg-[#10B981] shadow-[0_0_8px_rgba(16,185,129,0.45)]';
        if (item.accent === 'violet') {
          activeBg = 'bg-[#8B5CF6] shadow-[0_0_8px_rgba(139,92,246,0.45)]';
        } else if (item.accent === 'negative') {
          activeBg = 'bg-[#E85432] shadow-[0_0_8px_rgba(232,84,50,0.4)]';
        } else if (item.accent === 'warning') {
          activeBg = 'bg-[#F59E0B] shadow-[0_0_8px_rgba(245,158,11,0.35)]';
        } else if (item.accent === 'positive' || pct >= 100) {
          activeBg = 'bg-[#9AE636] shadow-[0_0_8px_rgba(154,230,54,0.4)]';
        } else if (pct < 45) {
          activeBg = 'bg-[#E85432] shadow-[0_0_8px_rgba(232,84,50,0.4)]';
        } else if (pct < 75) {
          activeBg = 'bg-[#F59E0B] shadow-[0_0_8px_rgba(245,158,11,0.35)]';
        }

        return (
          <div key={item.label || idx} className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-[#A1A1AA] font-medium truncate min-w-0 flex-1">{item.label}</span>
              <span className="text-white font-semibold tabular-nums shrink-0">
                {item.displayValue ?? `${val}/${target}`}
                {item.showPct !== false && (
                  <span className="text-[10px] text-[#63636E] ml-1.5">({pct}%)</span>
                )}
              </span>
            </div>
            <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${blocks}, minmax(0, 1fr))` }}>
              {Array.from({ length: blocks }).map((_, bIdx) => (
                <div
                  key={bIdx}
                  className={`h-2.5 rounded-[4px] transition-all duration-300 ${
                    bIdx < filledBlocks ? activeBg : 'pattern-hatch border border-white/[0.04]'
                  }`}
                />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
};

/**
 * 4. HatchedDonutChart — Chart.js Doughnut with Diagonal Hatching for Empty/Secondary Segment
 */
export const HatchedDonutChart = ({
  segments = [], // [{ label, value, color, hatched?: boolean }]
  centerValue = '',
  centerLabel = '',
  size = 148
}) => {
  const safeSegments = segments.length > 0 ? segments : [{ label: 'Kosong', value: 1, color: '#1E1E24', hatched: true }];
  const total = safeSegments.reduce((s, x) => s + Number(x.value || 0), 0);

  const chartData = useMemo(() => {
    const bgColors = safeSegments.map((seg) =>
      seg.hatched ? createDiagonalHatchPattern('#1E1E24', 'rgba(255,255,255,0.16)') : seg.color
    );
    return {
      labels: safeSegments.map((s) => s.label),
      datasets: [
        {
          data: total > 0 ? safeSegments.map((s) => Number(s.value || 0)) : [1],
          backgroundColor: total > 0 ? bgColors : [createDiagonalHatchPattern('#1E1E24')],
          borderColor: '#121216',
          borderWidth: 3,
          hoverOffset: 4
        }
      ]
    };
  }, [safeSegments, total]);

  const options = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      cutout: '72%',
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#18181D',
          titleColor: '#FFFFFF',
          bodyColor: '#E4E4E7',
          borderColor: 'rgba(255, 255, 255, 0.14)',
          borderWidth: 1,
          cornerRadius: 10,
          padding: 10,
          titleFont: { family: 'Plus Jakarta Sans, sans-serif', weight: '700', size: 11 },
          bodyFont: { family: 'Inter, sans-serif', weight: '600', size: 11 }
        }
      }
    }),
    []
  );

  return (
    <div className="@container w-full min-w-0">
      <div className="flex flex-col @[270px]:flex-row items-center gap-4">
        <div style={{ width: size, height: size }} className="relative shrink-0 max-w-full">
          <Doughnut data={chartData} options={options} />
          {(centerValue || centerLabel) && (
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-2">
              <span className="text-xl font-medium text-white tabular-nums leading-none max-w-[74%] truncate text-center">{centerValue}</span>
              {centerLabel && <span className="text-[10px] text-[#A1A1AA] mt-1 font-medium max-w-[74%] truncate text-center">{centerLabel}</span>}
            </div>
          )}
        </div>
        <div className="flex-1 w-full space-y-2 min-w-0">
          {safeSegments.map((seg, i) => {
            const pct = total > 0 ? Math.round((Number(seg.value || 0) / total) * 100) : 0;
            return (
              <div key={seg.label || i} className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-2.5 h-2.5 rounded-[4px] shrink-0 ${seg.hatched ? 'pattern-hatch border border-white/15' : ''}`}
                    style={seg.hatched ? undefined : { backgroundColor: seg.color }}
                  />
                  <span className="text-[#A1A1AA] truncate">{seg.label}</span>
                </div>
                <span className="text-white font-semibold tabular-nums shrink-0">
                  {seg.value} <span className="text-[10px] text-[#63636E]">({pct}%)</span>
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/**
 * 5. AttendanceHeatmap — Day x Week Density Grid with Diagonal Hatching for Empty/Holiday Slots
 */
export const AttendanceHeatmap = ({
  weeks = [], // Array of weeks, each week has 6 items [{ dayLabel, value: 0..100, isHoliday, tooltip }]
  dayLabels = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']
}) => {
  const getCellStyle = (cell) => {
    if (!cell || cell.isHoliday || cell.value === null || cell.value === undefined) {
      return 'pattern-hatch border border-white/[0.06] text-[#63636E]';
    }
    if (cell.value >= 85) {
      return 'bg-[#10B981]/85 border border-[#10B981] text-[#09090B] shadow-[0_0_10px_rgba(16,185,129,0.3)]';
    }
    if (cell.value >= 60) {
      return 'bg-[#008F4C]/60 border border-[#10B981]/40 text-white';
    }
    if (cell.value >= 30) {
      return 'bg-[#F59E0B]/45 border border-[#F59E0B]/50 text-amber-100';
    }
    if (cell.value > 0) {
      return 'bg-[#E85432]/50 border border-[#E85432]/60 text-rose-100';
    }
    return 'pattern-hatch border border-white/[0.06] text-[#63636E]';
  };

  return (
    <div className="@container w-full min-w-0 space-y-2">
      <div className="grid grid-cols-6 gap-1.5 text-center">
        {dayLabels.map((d) => (
          <span key={d} className="text-[10px] font-medium text-[#63636E] uppercase tracking-wider truncate">
            {d}
          </span>
        ))}
      </div>
      <div className="space-y-1.5">
        {weeks.map((week, wIdx) => (
          <div key={wIdx} className="grid grid-cols-6 gap-1.5">
            {week.map((cell, dIdx) => (
              <div
                key={dIdx}
                title={cell?.tooltip || (cell?.isHoliday ? 'Libur / Non-Operasional' : `${cell?.value ?? 0}%`)}
                className={`h-8 rounded-lg flex items-center justify-center overflow-hidden text-[9px] @[250px]:text-[10px] font-semibold tabular-nums transition-transform hover:scale-105 ${getCellStyle(cell)}`}
              >
                {cell?.isHoliday || cell?.value === null || cell?.value === undefined ? '' : `${cell.value}%`}
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 pt-1 text-[10px] text-[#63636E]">
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="w-2.5 h-2.5 rounded-[3px] pattern-hatch border border-white/10 inline-block" />
          <span>Libur/Kosong</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span>Rendah</span>
          <span className="w-2.5 h-2.5 rounded-[3px] bg-[#E85432]/60 inline-block" />
          <span className="w-2.5 h-2.5 rounded-[3px] bg-[#F59E0B]/60 inline-block" />
          <span className="w-2.5 h-2.5 rounded-[3px] bg-[#008F4C]/70 inline-block" />
          <span className="w-2.5 h-2.5 rounded-[3px] bg-[#10B981] inline-block" />
          <span>Optimal</span>
        </div>
      </div>
    </div>
  );
};

export default {
  GlowingLineChart,
  SegmentedRadialGauge,
  SegmentedBarComparison,
  HatchedDonutChart,
  AttendanceHeatmap
};
