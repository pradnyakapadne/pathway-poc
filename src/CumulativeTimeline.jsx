import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cumulativeWindows } from "./timeline.js";

const metrics = [
  { key: "total", label: "Total" },
  { key: "left", label: "Left foot" },
  { key: "right", label: "Right foot" }
];
const intervalSeconds = 5;
const pixelsPerSecond = 70;
const chartGutter = 120;
const axisY = 170;
const chartHeight = 340;
const markerHitOffsets = [-24, -8, 8, 24];

function time(seconds) {
  const minutes = Math.floor(seconds / 60);
  const remainder = Number((seconds % 60).toFixed(2));
  if (remainder === 60) return `${minutes + 1}:00`;
  return `${minutes}:${remainder < 10 ? "0" : ""}${remainder}`;
}

function intervalLabel({ start, end }) {
  return `${time(start)} to ${time(end)}`;
}

function IntervalCounts({ interval, channels }) {
  return (
    <table className="timeline-counts" aria-label="Reported touches">
      <thead>
        <tr>
          <td />
          <th scope="col">In interval</th>
          <th scope="col">Cumulative</th>
        </tr>
      </thead>
      <tbody>
        {channels.map(({ key, label }) => (
          <tr key={key}>
            <th scope="row">{label}</th>
            <td>{interval.counts[key]}</td>
            <td>{interval.cumulative[key]}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function TimelinePreview({ id, preview, channels }) {
  const tooltip = useRef(null);
  const { anchor, interval, marker: item } = preview;

  useLayoutEffect(() => {
    function placeTooltip() {
      const hint = tooltip.current;
      const { width, height } = hint.getBoundingClientRect();
      const marker = anchor.getBoundingClientRect();
      const margin = 12;
      const gap = 8;
      const viewportWidth = document.documentElement.clientWidth;
      const above = marker.top - gap - height;
      const left = marker.left + marker.width / 2 - width / 2;
      hint.style.left = `${Math.max(margin, Math.min(left, viewportWidth - width - margin))}px`;
      hint.style.top = `${Math.max(margin, Math.min(
        above >= margin ? above : marker.bottom + gap,
        window.innerHeight - height - margin
      ))}px`;
      const rail = anchor.closest(".timeline-scroll").getBoundingClientRect();
      hint.style.visibility = marker.right > rail.left && marker.left < rail.right &&
        marker.bottom > 0 && marker.top < window.innerHeight
        ? "visible" : "hidden";
    }
    placeTooltip();
    window.addEventListener("scroll", placeTooltip, true);
    window.addEventListener("resize", placeTooltip);
    return () => {
      window.removeEventListener("scroll", placeTooltip, true);
      window.removeEventListener("resize", placeTooltip);
    };
  }, [anchor, preview, channels]);

  return createPortal(
    <div className="timeline-tooltip" role="tooltip" id={id} ref={tooltip}>
      {interval ? (
        <>
          <strong>{intervalLabel(interval)}</strong>
          <span className="timeline-tooltip-detail">{interval.covered ? "Complete coverage reported" : "Partial coverage"}</span>
          <IntervalCounts interval={interval} channels={channels} />
        </>
      ) : (
        <>
          <strong>{markerLabel(item)}</strong>
          {item.kind === "observation" && item.visibility && (
            <span className="timeline-tooltip-detail">Visibility: {item.visibility}</span>
          )}
          {item.note && <p className="timeline-tooltip-note">{item.note}</p>}
        </>
      )}
    </div>,
    document.body
  );
}

function markerLabel({ timeSeconds, kind, foot, phase }) {
  const label = kind === "observation" ? phase || "Observation" :
    foot === "left" || foot === "right" ? `${foot} foot` : "Touch";
  return `${time(timeSeconds)} · ${label}`;
}

export default function CumulativeTimeline({ analysis, footFilter, canSeek, onSeek }) {
  const windows = useMemo(() => cumulativeWindows(analysis, intervalSeconds), [analysis]);
  const markers = useMemo(() => windows.flatMap(({ events, observations }) => [
    ...events.filter(({ foot }) => footFilter === "both" || footFilter === foot)
      .map((event) => ({ ...event, kind: "touch" })),
    ...observations.map((observation) => ({ ...observation, kind: "observation" }))
  ]).sort((first, second) => first.timeSeconds - second.timeSeconds), [windows, footFilter]);
  const [hovered, setHovered] = useState(null);
  const [focused, setFocused] = useState(null);
  const tooltipId = useId();
  const preview = hovered ?? focused;

  useEffect(() => {
    if (!preview) return;
    function dismissPreview(event) {
      if (event.key === "Escape") {
        setHovered(null);
        setFocused(null);
      }
    }
    document.addEventListener("keydown", dismissPreview);
    return () => document.removeEventListener("keydown", dismissPreview);
  }, [preview]);

  if (!windows.length) {
    return (
      <section className="chart-card cumulative-timeline">
        <h3>Cumulative touch timeline</h3>
        <p>Five-second event data is unavailable for this run.</p>
      </section>
    );
  }

  const channels = metrics.filter(({ key }) => footFilter === "both" || footFilter === key);
  const duration = windows.at(-1).end;
  const chartWidth = chartGutter * 2 + duration * pixelsPerSecond;
  const ticks = Array.from({ length: Math.floor(duration) + 1 }, (_value, index) => index);
  if (duration - Math.floor(duration) > 0.01) ticks.push(duration);

  function previewTarget(id, data) {
    return {
      "aria-describedby": preview?.id === id ? tooltipId : undefined,
      onMouseEnter: (event) => setHovered({ id, ...data, anchor: event.currentTarget }),
      onMouseLeave: () => setHovered(null),
      onFocus: (event) => setFocused({ id, ...data, anchor: event.currentTarget }),
      onBlur: () => setFocused(null)
    };
  }

  return (
    <section className="chart-card cumulative-timeline">
      <h3>Cumulative touch timeline</h3>
      <p className="metric-note">
        Touches are positioned at their reported times. Hover or focus a milestone or marker for details.
      </p>
      <ul className="timeline-legend" aria-label="Timeline markers">
        <li data-marker="left">Left foot</li>
        <li data-marker="right">Right foot</li>
      </ul>
      <div className="timeline-scroll" role="region" aria-label="Scrollable video timeline" tabIndex={0}>
        <div className="timeline-chart" aria-label="Touch timeline graph"
          style={{
            width: `max(100%, ${chartWidth}px)`,
            height: `${chartHeight}px`,
            "--timeline-axis-y": `${axisY}px`
          }}>
          <div className="timeline-axis" aria-hidden="true"
            style={{ left: `${chartGutter}px`, width: `${duration * pixelsPerSecond}px` }} />
          {ticks.map((tick) => (
            <span className="timeline-tick timeline-time" aria-hidden="true" key={tick}
              style={{ left: `${chartGutter + tick * pixelsPerSecond}px` }}>{time(tick)}</span>
          ))}
          {windows.map((interval, index) => {
            const midpoint = (interval.start + interval.end) / 2;
            const side = index % 2 === 0 ? "above" : "below";
            return (
              <div key={interval.start}
                className={`timeline-milestone timeline-milestone-${side}`}
                style={{ left: `${chartGutter + midpoint * pixelsPerSecond}px` }}
                role="group" tabIndex={0}
                aria-label={`Interval ${intervalLabel(interval)}`}
                {...previewTarget(`interval-${index}`, { interval })}>
                <div className="timeline-milestone-content">
                  <div className="timeline-milestone-heading">
                    <strong className="timeline-time">{intervalLabel(interval)}</strong>
                    <span className={`timeline-coverage${interval.covered ? "" : " timeline-coverage-partial"}`}>
                      {interval.covered ? "Complete coverage reported" : "Partial coverage"}
                    </span>
                  </div>
                  <ul className="timeline-milestone-counts">
                    {channels.map(({ key, label }) => (
                      <li key={key}>
                        <span>{label}</span>
                        <strong>{interval.counts[key]}</strong>
                        <small>{interval.cumulative[key]} cumulative</small>
                      </li>
                    ))}
                  </ul>
                </div>
                <span className="timeline-milestone-stem" aria-hidden="true" />
                <span className="timeline-milestone-node" aria-hidden="true" />
              </div>
            );
          })}
          {markers.map((marker, index) => {
            const isTouch = marker.kind === "touch";
            const Marker = isTouch ? "button" : "span";
            return (
              <Marker key={`${marker.timeSeconds}-${index}`}
                className="timeline-marker" aria-label={markerLabel(marker)}
                data-marker={isTouch ? marker.foot : "observation"}
                style={{
                  left: `${chartGutter + marker.timeSeconds * pixelsPerSecond}px`,
                  "--timeline-marker-hit-offset": `${markerHitOffsets[index % markerHitOffsets.length]}px`
                }}
                {...(isTouch ? {
                  type: "button", "aria-disabled": !canSeek,
                  onClick: canSeek ? () => onSeek(marker.timeSeconds) : undefined
                } : { role: "img", tabIndex: 0 })}
                {...previewTarget(`marker-${index}`, { marker })}>
                <span className="timeline-marker-label" aria-hidden="true">{time(marker.timeSeconds)}</span>
              </Marker>
            );
          })}
        </div>
      </div>
      {preview && <TimelinePreview id={tooltipId} preview={preview} channels={channels} />}
    </section>
  );
}
