// Charts drawn as inline SVG strings: a line chart (spending against plan, debt balances) and a column chart
// (month by month). No library; colours come from the stylesheet through class names.

import { escapeHtml, formatWhole } from './money.js';

// Charts are drawn on a canvas this many units wide and scaled to their sheet; a chart in a narrow column passes a
// smaller `width` so its labels stay a readable size.
const WIDE = 640;
const PAD = { left: 52, right: 14, top: 12, bottom: 26 };

/** Round a maximum up to a tidy axis top (1, 2, 2.5, 5 or 10 times a power of ten). */
export function tidyMax(value) {
  if (value <= 0) return 100;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find((multiple) => multiple * power >= value);
  return step * power;
}

function axis(WIDTH, height, yMax, formatY) {
  const plotHeight = height - PAD.top - PAD.bottom;
  let lines = '';
  for (let tick = 0; tick <= 4; tick++) {
    const y = PAD.top + plotHeight - (plotHeight * tick) / 4;
    lines += `<line class="chart-grid" x1="${PAD.left}" x2="${WIDTH - PAD.right}" y1="${y}" y2="${y}"/>`;
    lines += `<text class="chart-label" x="${PAD.left - 8}" y="${y + 4}" text-anchor="end">${formatY((yMax * tick) / 4)}</text>`;
  }
  return lines;
}

/**
 * Lines over a shared x axis. `series` is [{ values, kind }] where kind is "actual", "plan" or "compare";
 * `xLabels` is [{ index, text }]; `marker` is an optional { index, seriesIndex, text } dot with a note.
 */
export function lineChart({ series, xLabels, marker, label, height = 210, width: WIDTH = WIDE, formatY = formatWhole }) {
  const count = Math.max(...series.map((line) => line.values.length));
  const yMax = tidyMax(Math.max(1, ...series.flatMap((line) => line.values)));
  const plotWidth = WIDTH - PAD.left - PAD.right;
  const plotHeight = height - PAD.top - PAD.bottom;
  const x = (index) => PAD.left + (count > 1 ? (plotWidth * index) / (count - 1) : 0);
  const y = (value) => PAD.top + plotHeight - (plotHeight * value) / yMax;
  const path = (values) => values.map((value, index) => `${index ? 'L' : 'M'}${x(index).toFixed(1)} ${y(value).toFixed(1)}`).join(' ');

  let marks = axis(WIDTH, height, yMax, formatY);
  for (const tick of xLabels) {
    const anchor = tick.index >= count - 1 ? 'end' : tick.index === 0 ? 'start' : 'middle';
    marks += `<text class="chart-label" x="${x(tick.index).toFixed(1)}" y="${height - 6}" text-anchor="${anchor}">${escapeHtml(tick.text)}</text>`;
  }
  for (const line of series) {
    if (line.values.length === 0) continue;
    if (line.kind === 'actual') {
      const last = line.values.length - 1;
      marks += `<path class="chart-area" d="${path(line.values)} L${x(last).toFixed(1)} ${y(0)} L${x(0)} ${y(0)} Z"/>`;
    }
    marks += `<path class="chart-line chart-line-${line.kind}" d="${path(line.values)}"/>`;
  }
  if (marker) {
    const value = series[marker.seriesIndex].values[marker.index];
    const cx = x(marker.index);
    const anchor = cx > WIDTH - 150 ? 'end' : 'start';
    marks += `<circle class="chart-dot" cx="${cx.toFixed(1)}" cy="${y(value).toFixed(1)}" r="5"/>`;
    marks += `<text class="chart-note" x="${(cx + (anchor === 'end' ? -10 : 10)).toFixed(1)}" y="${Math.max(PAD.top + 12, y(value) - 10).toFixed(1)}" text-anchor="${anchor}">${escapeHtml(marker.text)}</text>`;
  }
  return `<svg class="chart" viewBox="0 0 ${WIDTH} ${height}" role="img" aria-label="${escapeHtml(label)}">${marks}</svg>`;
}

/** Upright columns, one per { label, value, current }, with the value written above each. */
export function columnChart({ columns, label, height = 190, width: WIDTH = WIDE, formatY = formatWhole }) {
  const yMax = tidyMax(Math.max(1, ...columns.map((column) => column.value)));
  const plotWidth = WIDTH - PAD.left - PAD.right;
  const plotHeight = height - PAD.top - PAD.bottom;
  const slot = plotWidth / columns.length;
  const barWidth = Math.min(56, slot * 0.62);
  let marks = axis(WIDTH, height, yMax, formatY);
  columns.forEach((column, index) => {
    const barHeight = (plotHeight * column.value) / yMax;
    const left = PAD.left + slot * index + (slot - barWidth) / 2;
    const top = PAD.top + plotHeight - barHeight;
    marks += `<rect class="chart-column${column.current ? ' chart-column-current' : ''}" x="${left.toFixed(1)}" y="${top.toFixed(1)}" width="${barWidth.toFixed(1)}" height="${barHeight.toFixed(1)}" rx="3"/>`;
    marks += `<text class="chart-value" x="${(left + barWidth / 2).toFixed(1)}" y="${(top - 5).toFixed(1)}" text-anchor="middle">${formatY(column.value)}</text>`;
    marks += `<text class="chart-label" x="${(left + barWidth / 2).toFixed(1)}" y="${height - 6}" text-anchor="middle">${escapeHtml(column.label)}</text>`;
  });
  return `<svg class="chart" viewBox="0 0 ${WIDTH} ${height}" role="img" aria-label="${escapeHtml(label)}">${marks}</svg>`;
}

/** A plan bar: how much of `planned` is used, with a tick where an even pace through the month would be. */
export function planBar(actual, planned, pace) {
  const used = planned > 0 ? actual / planned : actual > 0 ? 1.2 : 0;
  const state = used > 1 ? 'over' : pace > 0 && pace < 1 && used > pace + 0.08 ? 'ahead' : 'steady';
  const tick = pace > 0 && pace < 1 ? `<i class="plan-bar-pace" style="left:${(pace * 100).toFixed(1)}%"></i>` : '';
  return `<span class="plan-bar plan-bar-${state}"><i class="plan-bar-fill" style="width:${Math.min(100, used * 100).toFixed(1)}%"></i>${tick}</span>`;
}
