
import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import CumulativeTimeline from "./CumulativeTimeline.jsx";
import { followRun, requestJson, runStatuses } from "./api.js";


import { DEFAULT_PROMPT } from "./prompt.js";

function MetricCard({
  label,
  value,
  note,
  color = "#174c38",
  icon = "●"
}) {
  return (
    <div
      className="metric-card enhanced-metric"
      style={{ "--metric-color": color }}
    >
      <div className="metric-icon">
        {icon}
      </div>

      <div className="metric-label">
        {label}
      </div>

      <div className="metric-value">
        {value ?? "N/A"}
      </div>

      <div className="metric-note">
        {note}
      </div>
    </div>
  );
}

// function BarChart({ title, data, max, suffix = "" }) {
//   const [hovered, setHovered] = useState(null);

//   const explanations = {
//     "Touches": "AI-estimated visible foot-to-ball contacts.",
//     "Left foot": "Contacts attributed to the left foot.",
//     "Right foot": "Contacts attributed to the right foot."
//   };

//   return (
//     <section className="chart-card">
//       <h3>{title}</h3>

//       {data.length === 0 ? (
//         <p>No structured data returned for this chart.</p>
//       ) : (
//         <>
//           <div className="bars">
//             {data.map((item) => (
//               <div
//                 className={`bar-row ${hovered?.label === item.label ? "bar-row-active" : ""
//                   }`}
//                 key={item.label}
//                 onMouseEnter={() => setHovered(item)}
//                 onMouseLeave={() => setHovered(null)}
//                 onFocus={() => setHovered(item)}
//                 onBlur={() => setHovered(null)}
//                 tabIndex={0}
//                 title={explanations[item.label] || item.label}
//                 aria-label={`${item.label}: ${item.value}${suffix}`}
//               >
//                 <div className="bar-label">{item.label}</div>

//                 <div className="bar-track">
//                   <div
//                     className="bar-fill"
//                     style={{
//                       width: `${max > 0
//                         ? Math.max(0, Math.min(100, (item.value / max) * 100))
//                         : 0
//                         }%`
//                     }}
//                   />
//                 </div>

//                 <div className="bar-value">
//                   {item.value}{suffix}
//                 </div>
//               </div>
//             ))}
//           </div>

//           {hovered && (
//             <div className="chart-tooltip" role="status">
//               <strong>
//                 {hovered.label}: {hovered.value}{suffix}
//               </strong>
//               <p>
//                 {explanations[hovered.label] ||
//                   "Value returned by the analysis."}
//               </p>
//             </div>
//           )}
//         </>
//       )}
//     </section>
//   );
// }

function BarChart({ title, data, max, suffix = "", chartType, onChartTypeChange }) {
  const [hovered, setHovered] = useState(null);

  const colors = {
    "Touches": "#6366f1",
    "Combined": "#6366f1",
    "Left foot": "#2563eb",
    "Right foot": "#0d9488",
    "Manual count": "#64748b",
    "AI count": "#6366f1"
  };

  const isFrequency = suffix.includes("sec");

  const unit = isFrequency
    ? "Touches per second"
    : "Number of touches";

  const descriptions = {
    "Touches": "Total AI-estimated foot-to-ball contacts.",
    "Combined": "Average combined contacts per second.",
    "Left foot": isFrequency
      ? "Average left-foot contacts per second."
      : "AI-estimated contacts using the left foot.",
    "Right foot": isFrequency
      ? "Average right-foot contacts per second."
      : "AI-estimated contacts using the right foot.",
    "Manual count": "Reference count entered by the reviewer.",
    "AI count": "Total contacts estimated by TwelveLabs."
  };

  const validData = data.filter(
    (item) =>
      typeof item.value === "number" &&
      Number.isFinite(item.value) &&
      item.value >= 0
  );

  const highestValue = Math.max(
    1,
    Number(max) || 0,
    ...validData.map((item) => item.value)
  );

  const chartMax = isFrequency
    ? Math.ceil(highestValue * 2) / 2
    : Math.ceil(highestValue / 4) * 4;

  const ticks = Array.from(
    { length: 5 },
    (_, index) => (chartMax / 4) * index
  );

  // Line graph coordinates
  const getX = (index) =>
    validData.length === 1
      ? 220
      : 80 + (index * 280) / (validData.length - 1);

  const getY = (value) =>
    190 - (value / chartMax) * 150;

  const linePoints = validData
    .map(
      (item, index) =>
        `${getX(index)},${getY(item.value)}`
    )
    .join(" ");

  return (
    <section className="chart-card enhanced-chart">

      {/* Chart heading and toggle */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "8px",
          marginBottom: "8px"
        }}
      >
        <h3 style={{ margin: 0 }}>{title}</h3>

        <div
          style={{
            display: "flex",
            gap: "4px",
            background: "#f1f5f9",
            padding: "4px",
            borderRadius: "8px"
          }}
        >
          {["line", "bar"].map((type) => (
            <button
              key={type}
              type="button"
              aria-pressed={chartType === type}
              onClick={() => {
                onChartTypeChange(type);
                setHovered(null);
              }}
              style={{
                padding: "7px 14px",
                border: "none",
                borderRadius: "6px",
                cursor: "pointer",
                fontSize: "12px",
                fontWeight: "600",
                background:
                  chartType === type
                    ? "#174c38"
                    : "transparent",
                color:
                  chartType === type
                    ? "#ffffff"
                    : "#64748b"
              }}
            >
              {type === "line" ? "Line" : "Bar"}
            </button>
          ))}
        </div>
      </div>

      {isFrequency && (
        <p className="chart-description">Compare the average ball-contact rate.</p>
      )}

      {validData.length === 0 ? (
        <div className="chart-empty">
          No reliable numerical data available.
        </div>
      ) : (
        <>
          <div className="chart-unit">{unit}</div>

          {/* LINE GRAPH */}
          {chartType === "line" ? (
            <div style={{ width: "100%" }}>
              <svg
                viewBox="0 16 440 208"
                width="100%"
                role="img"
                aria-label={`${title} - line graph`}
                style={{
                  display: "block",
                  overflow: "visible"
                }}
              >
                {/* Horizontal gridlines */}
                {ticks.map((tick) => {
                  const y = getY(tick);

                  return (
                    <g key={tick}>
                      <line
                        x1="45"
                        x2="405"
                        y1={y}
                        y2={y}
                        stroke="#e2e8f0"
                        strokeWidth="1"
                      />

                      <text
                        x="35"
                        y={y + 4}
                        textAnchor="end"
                        fontSize="11"
                        fill="#64748b"
                      >
                        {Number(tick.toFixed(2))}
                      </text>
                    </g>
                  );
                })}

                {/* Y-axis */}
                <line
                  x1="45"
                  x2="45"
                  y1="40"
                  y2="190"
                  stroke="#cbd5e1"
                />

                {/* X-axis */}
                <line
                  x1="45"
                  x2="405"
                  y1="190"
                  y2="190"
                  stroke="#cbd5e1"
                />

                {/* Connecting line */}
                {validData.length > 1 && (
                  <polyline
                    points={linePoints}
                    fill="none"
                    stroke="#6366f1"
                    strokeWidth="3"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                )}

                {/* Data points */}
                {validData.map((item, index) => {
                  const x = getX(index);
                  const y = getY(item.value);

                  return (
                    <g
                      key={item.label}
                      tabIndex={0}
                      onMouseEnter={() => setHovered(item)}
                      onMouseLeave={() => setHovered(null)}
                      onFocus={() => setHovered(item)}
                      onBlur={() => setHovered(null)}
                      aria-label={`${item.label}: ${item.value}${suffix}`}
                      style={{ cursor: "pointer" }}
                    >
                      <title>
                        {`${item.label}: ${item.value}${suffix}`}
                      </title>

                      <circle
                        cx={x}
                        cy={y}
                        r={
                          hovered?.label === item.label
                            ? 8
                            : 5
                        }
                        fill={
                          colors[item.label] || "#16a34a"
                        }
                        stroke="#ffffff"
                        strokeWidth="2"
                      />

                      {/* Numerical value */}
                      <text
                        x={x}
                        y={y - 14}
                        textAnchor="middle"
                        fontSize="13"
                        fontWeight="600"
                        fill="#334155"
                      >
                        {item.value}
                      </text>

                      {/* Category label */}
                      <text
                        x={x}
                        y="215"
                        textAnchor="middle"
                        fontSize="11"
                        fill="#64748b"
                      >
                        {item.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          ) : (

            /* BAR GRAPH */
            <div className="vertical-chart">
              <div className="chart-axis">
                {[...ticks].reverse().map((tick) => (
                  <span key={tick}>
                    {isFrequency
                      ? Number(tick.toFixed(2))
                      : tick}
                  </span>
                ))}
              </div>

              <div className="chart-plot">
                <div className="chart-gridlines">
                  {ticks.map((tick) => (
                    <div key={tick} />
                  ))}
                </div>

                <div className="chart-columns">
                  {validData.map((item) => (
                    <div
                      className="chart-column"
                      key={item.label}
                    >
                      <div className="chart-bar-area">
                        <div
                          className="vertical-bar"
                          tabIndex={0}
                          onMouseEnter={() =>
                            setHovered(item)
                          }
                          onMouseLeave={() =>
                            setHovered(null)
                          }
                          onFocus={() => setHovered(item)}
                          onBlur={() => setHovered(null)}
                          aria-label={`${item.label}: ${item.value}${suffix}`}
                          style={{
                            height: `${
                              (item.value / chartMax) * 100
                            }%`,
                            background:
                              colors[item.label] ||
                              "#16a34a"
                          }}
                        >
                          <span className="vertical-bar-value">
                            {item.value}
                          </span>
                        </div>
                      </div>

                      <div className="chart-category">
                        {item.label}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Common legend */}
          <div className="chart-legend">
            {validData.map((item) => (
              <div
                className="legend-item"
                key={item.label}
              >
                <span
                  className="legend-color"
                  style={{
                    background:
                      colors[item.label] || "#16a34a"
                  }}
                />
                {item.label}
              </div>
            ))}
          </div>

          {/* Common graph insight */}
          <div className="chart-insight">
            <strong>
              {hovered
                ? `${hovered.label}: ${hovered.value}${suffix}`
                : ""}
            </strong>

            <p>
              {hovered
                ? descriptions[hovered.label] ||
                  "Value returned by the analysis."
                : isFrequency
                  ? "Higher values indicate more estimated ball contacts per second, not greater physical speed."
                  : "Higher values indicate more reported contacts. AI counts require manual validation."}
            </p>

            {chartType === "line" && (
              <p className="metric-note">
                {validData.length === 1
                  ? "Single data point available."
                  : "Category comparison, not a time-based trend."}
              </p>
            )}
          </div>
        </>
      )}
    </section>
  );
}


function FootDistributionChart({ left, right, total }) {
  const [hovered, setHovered] = useState(null);

  const isValidCount = (value) =>
    typeof value === "number" &&
    Number.isFinite(value) &&
    Number.isInteger(value) &&
    value >= 0;

  const validCounts =
    isValidCount(left) && isValidCount(right);

  const classifiedTotal = validCounts
    ? left + right
    : 0;

  const hasData = validCounts && classifiedTotal > 0;

  const leftPercentage = hasData
    ? (left / classifiedTotal) * 100
    : 0;

  const rightPercentage = hasData
    ? (right / classifiedTotal) * 100
    : 0;

  const touchDifference = hasData
    ? Math.abs(left - right)
    : 0;

  const percentageDifference = Math.abs(
    leftPercentage - rightPercentage
  );

  const radius = 78;
  const circumference = 2 * Math.PI * radius;

  const leftLength =
    (leftPercentage / 100) * circumference;

  const rightLength =
    (rightPercentage / 100) * circumference;

  const countsMatch =
    isValidCount(total) &&
    total === classifiedTotal;

  const insight = !hasData
    ? "Foot distribution cannot be calculated."
    : left === right
      ? "The AI-estimated counts indicate equal usage of both feet during this drill."
      : left > right
        ? `The player has ${touchDifference} more AI-estimated left-foot contacts than right-foot contacts.`
        : `The player has ${touchDifference} more AI-estimated right-foot contacts than left-foot contacts.`;

  return (
    <section className="chart-card foot-distribution-card">

      <h3>Foot Usage Distribution</h3>

      <p className="chart-description">
        Understand how estimated ball contacts
        are distributed between the left and right foot.
      </p>

      {!hasData ? (
        <div className="chart-empty">
          Sufficient foot-contact data is not available.
        </div>
      ) : (
        <>
          <div className="foot-distribution-layout">

            <div className="donut-container">

              <svg
                viewBox="0 0 220 220"
                className="foot-donut"
                role="img"
                aria-label={`Left foot ${leftPercentage.toFixed(1)} percent, right foot ${rightPercentage.toFixed(1)} percent`}
              >

                <circle
                  cx="110"
                  cy="110"
                  r={radius}
                  fill="none"
                  stroke="#e2e8f0"
                  strokeWidth="28"
                />

                {left > 0 && (
                  <circle
                    cx="110"
                    cy="110"
                    r={radius}
                    fill="none"
                    stroke="#2563eb"
                    strokeWidth={
                      hovered === "left" ? 34 : 28
                    }
                    strokeDasharray={`${leftLength} ${circumference - leftLength}`}
                    transform="rotate(-90 110 110)"
                    className="donut-segment"
                    onMouseEnter={() => setHovered("left")}
                    onMouseLeave={() => setHovered(null)}
                  />
                )}

                {right > 0 && (
                  <circle
                    cx="110"
                    cy="110"
                    r={radius}
                    fill="none"
                    stroke="#0d9488"
                    strokeWidth={
                      hovered === "right" ? 34 : 28
                    }
                    strokeDasharray={`${rightLength} ${circumference - rightLength}`}
                    strokeDashoffset={-leftLength}
                    transform="rotate(-90 110 110)"
                    className="donut-segment"
                    onMouseEnter={() => setHovered("right")}
                    onMouseLeave={() => setHovered(null)}
                  />
                )}

                <text
                  x="110"
                  y="108"
                  textAnchor="middle"
                  className="donut-center-value"
                >
                  {hovered === "left"
                    ? left
                    : hovered === "right"
                      ? right
                      : classifiedTotal}
                </text>

                <text
                  x="110"
                  y="129"
                  textAnchor="middle"
                  className="donut-center-label"
                >
                  {hovered === "left"
                    ? "Left foot"
                    : hovered === "right"
                      ? "Right foot"
                      : "Classified touches"}
                </text>

              </svg>

            </div>

            <div className="foot-distribution-legend">

              <div
                className="foot-legend-item"
                tabIndex={0}
                onMouseEnter={() => setHovered("left")}
                onMouseLeave={() => setHovered(null)}
                onFocus={() => setHovered("left")}
                onBlur={() => setHovered(null)}
              >
                <div className="foot-legend-label">
                  <span className="foot-dot left-dot" />
                  Left foot
                </div>

                <strong className="foot-percentage left-text">
                  {leftPercentage.toFixed(1)}%
                </strong>

                <span className="foot-count">
                  {left} estimated touches
                </span>
              </div>

              <div
                className="foot-legend-item"
                tabIndex={0}
                onMouseEnter={() => setHovered("right")}
                onMouseLeave={() => setHovered(null)}
                onFocus={() => setHovered("right")}
                onBlur={() => setHovered(null)}
              >
                <div className="foot-legend-label">
                  <span className="foot-dot right-dot" />
                  Right foot
                </div>

                <strong className="foot-percentage right-text">
                  {rightPercentage.toFixed(1)}%
                </strong>

                <span className="foot-count">
                  {right} estimated touches
                </span>
              </div>

            </div>

          </div>

          <div className="foot-balance-track">
            <div
              style={{
                width: `${leftPercentage}%`,
                background: "#2563eb"
              }}
            />
            <div
              style={{
                width: `${rightPercentage}%`,
                background: "#0d9488"
              }}
            />
          </div>

          <div className="foot-balance-labels">
            <span>Left: {leftPercentage.toFixed(1)}%</span>
            <span>Right: {rightPercentage.toFixed(1)}%</span>
          </div>

          <div className="foot-stat-grid">

            <div className="foot-stat">
              <span>Touch difference</span>
              <strong>{touchDifference}</strong>
              <small>Absolute count difference</small>
            </div>

            <div className="foot-stat">
              <span>Usage difference</span>
              <strong>
                {percentageDifference.toFixed(1)} pp
              </strong>
              <small>Percentage-point difference</small>
            </div>

          </div>

          <div className="chart-insight">
            <strong>Performance insight</strong>

            <p>{insight}</p>

            <p>
              Contact distribution does not establish
              equal technical proficiency or foot dominance.
            </p>
          </div>

          {!countsMatch && (
            <p className="foot-validation-warning">
              The classified foot counts do not match
              the reported total, or the total is unavailable.
              Percentages are based only on left and right
              classified contacts.
            </p>
          )}

          <p className="metric-note">
            Based on AI-estimated contacts across the full
            video. Manual verification is required.
          </p>
        </>
      )}

    </section>
  );
}

function dashboardResult(result) {
  const timeline = [
    { label: "Touches", value: result.total },
    { label: "Left foot", value: result.left },
    { label: "Right foot", value: result.right }
  ].filter(({ value }) => value !== null);
  return {
    ...result,
    originalTotal: result.total,
    confidence: result.confidence === null ? null : Math.round(result.confidence * 100),
    timeline,
    notes: [
      ...(result.description ? [result.description] : []),
      ...result.warnings,
      "Touch estimates and event times require independent verification."
    ]
  };
}

function App() {
  const [video, setVideo] = useState(null);
  const [videoUrl, setVideoUrl] = useState("");
  const [streamSource, setStreamSource] = useState(null);
  const [nativeHls] = useState(() => Boolean(document.createElement("video").canPlayType("application/vnd.apple.mpegurl")));
  const [selectedVideo, setSelectedVideo] = useState(null);
  const [selectedRun, setSelectedRun] = useState("");
  const [videos, setVideos] = useState([]);
  const [history, setHistory] = useState([]);
  const [providerVideos, setProviderVideos] = useState(null);
  const [libraryMessage, setLibraryMessage] = useState("");
  const [playbackMessage, setPlaybackMessage] = useState("");
  const [importing, setImporting] = useState(false);
  const [prompt, setPrompt] = useState(DEFAULT_PROMPT);
  const [footFilter, setFootFilter] = useState("both");
  const [graphView, setGraphView] = useState("all");
  const [chartTypes, setChartTypes] = useState({});
  const [visibleMetrics, setVisibleMetrics] = useState({
    total: true,
    left: true,
    right: true,
    speed: true,
    accuracy: true,
  });
  const [resolution, setResolution] = useState("Original");
  const [status, setStatus] = useState("");
  const [results, setResults] = useState(null);
  const [manualTouches, setManualTouches] = useState("");
  const [busy, setBusy] = useState(false);
  const controlsRef = useRef(null);
  const fileRef = useRef(null);
  const videoRef = useRef(null);
  const activeRequest = useRef(null);
  const pendingSubmission = useRef(null);
  const [videoDuration, setVideoDuration] = useState(0);
  const streamUrl = streamSource?.videoId === selectedVideo?.id ? streamSource?.url : "";

  useEffect(() => {
    const controls = controlsRef.current;
    const observer = new ResizeObserver(() => {
      controls.style.setProperty("--controls-height", `${controls.getBoundingClientRect().height}px`);
    });
    observer.observe(controls, { box: "border-box" });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  useEffect(() => {
    const savedRun = sessionStorage.getItem("pathway.activeRun");
    if (savedRun) void monitorRun(savedRun, null, true);
    void refreshLibrary();
    return () => activeRequest.current?.abort();
  }, []);

  useEffect(() => {
    if (!selectedVideo?.id) return;
    const request = new AbortController();
    requestJson(`/api/runs?videoId=${encodeURIComponent(selectedVideo.id)}`, { signal: request.signal })
      .then((runs) => { if (!request.signal.aborted) setHistory(runs); })
      .catch(() => {});
    return () => request.abort();
  }, [selectedVideo?.id, selectedRun, busy]);

  useEffect(() => {
    if (selectedVideo?.id) {
      setManualTouches(sessionStorage.getItem(`pathway.manual.${selectedVideo.id}`) || "");
    }
  }, [selectedVideo?.id]);

  useEffect(() => {
    if (videoUrl || !selectedVideo?.id || selectedVideo.expired || !selectedVideo.playbackAvailable) return;
    const request = new AbortController();
    async function loadPlayback() {
      for (let attempt = 0; attempt < 10 && !request.signal.aborted; attempt++) {
        const playback = await requestJson(`/api/videos/${encodeURIComponent(selectedVideo.id)}/playback`, {
          signal: request.signal
        });
        if (request.signal.aborted) return;
        if (playback.url) {
          setStreamSource({ videoId: selectedVideo.id, url: playback.url });
          setPlaybackMessage("");
          return;
        }
        if (!["pending", "processing"].includes(playback.status)) break;
        setPlaybackMessage("TwelveLabs is preparing video playback.");
        await new Promise((resolve) => setTimeout(resolve, 3000));
      }
      if (!request.signal.aborted) setPlaybackMessage("Video playback is currently unavailable.");
    }
    loadPlayback().catch((error) => { if (!request.signal.aborted) setPlaybackMessage(error.message); });
    return () => request.abort();
  }, [videoUrl, selectedVideo?.id, selectedVideo?.expired, selectedVideo?.playbackAvailable]);

  useEffect(() => {
    const player = videoRef.current;
    if (videoUrl || !streamUrl || !player || nativeHls) return;
    let hls;
    let canceled = false;
    import("hls.js/light").then(({ default: Hls }) => {
      if (canceled) return;
      if (!Hls.isSupported()) {
        setPlaybackMessage("This browser cannot play the saved HLS stream.");
        return;
      }
      hls = new Hls();
      hls.on(Hls.Events.ERROR, (_event, details) => {
        if (details.fatal) setPlaybackMessage("The saved video stream could not be loaded.");
      });
      hls.loadSource(streamUrl);
      hls.attachMedia(player);
    }).catch(() => { if (!canceled) setPlaybackMessage("The video player could not load."); });
    return () => { canceled = true; hls?.destroy(); };
  }, [videoUrl, streamUrl, nativeHls]);

  async function refreshLibrary() {
    try { setVideos(await requestJson("/api/videos")); }
    catch (error) { setLibraryMessage(error.message); }
  }

  async function browseProvider(page = 1) {
    setImporting(true);
    try {
      const data = await requestJson(`/api/provider/videos?page=${page}`);
      setProviderVideos({ ...data, page });
      setLibraryMessage("");
    } catch (error) { setLibraryMessage(error.message); }
    finally { setImporting(false); }
  }

  async function importVideo(assetId) {
    setImporting(true);
    try {
      const data = await requestJson("/api/videos/import", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assetId })
      });
      await refreshLibrary();
      selectLibraryVideo(data.video);
      setLibraryMessage(data.importWarning || `Imported ${data.importedRuns} prior runs. ${data.skippedRuns} were incompatible.`);
    } catch (error) { setLibraryMessage(error.message); }
    finally { setImporting(false); }
  }

  function selectLibraryVideo(chosen) {
    activeRequest.current?.abort();
    activeRequest.current = null;
    pendingSubmission.current = null;
    setBusy(false);
    setVideo(null);
    setVideoUrl("");
    setStreamSource(null);
    setSelectedVideo(chosen);
    setSelectedRun("");
    setHistory([]);
    setResults(null);
    setManualTouches("");
    setPlaybackMessage("");
    setVideoDuration(chosen?.durationSeconds ?? 0);
    setStatus(chosen ? "Library video selected." : "Choose a video to begin.");
    sessionStorage.removeItem("pathway.activeRun");
    if (fileRef.current) fileRef.current.value = "";
  }

  function chartPreference(id) {
    return {
      chartType: chartTypes[id] ?? "line",
      onChartTypeChange: (type) =>
        setChartTypes((previous) => ({ ...previous, [id]: type }))
    };
  }

  function onVideoChange(event) {
    if (activeRequest.current) return;
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("video/")) {
      setStatus(
        "Please choose a video file. Audio-only files are not supported."
      );
      event.target.value = "";
      return;
    }

    setVideo(file);
    pendingSubmission.current = null;
    setSelectedVideo(null);
    setSelectedRun("");
    setHistory([]);
    setStreamSource(null);
    setPlaybackMessage("");
    sessionStorage.removeItem("pathway.activeRun");
    setVideoUrl(URL.createObjectURL(file));
    setResults(null);
    setManualTouches("");
    setStatus("Video selected. Click Submit to run AI analysis.");
    setVideoDuration(0);
  }

  async function runDemo(force = false) {
    if (activeRequest.current) return;
    if (!video && !selectedVideo?.reusable) {
      setStatus("Upload a video first.");
      return;
    }

    if (video && !video.type.startsWith("video/")) {
      setStatus("Only video files are supported.");
      return;
    }

    if (!prompt.trim()) {
      setStatus("Enter an analysis prompt before submitting.");
      return;
    }

    const form = new FormData();
    if (video) form.append("video", video);
    else form.append("videoId", selectedVideo.id);
    form.append("prompt", prompt);
    form.append("force", String(force));
    const selection = video || selectedVideo.id;
    const previous = pendingSubmission.current;
    const id = previous?.selection === selection && previous.prompt === prompt && previous.force === force
      ? previous.id : Array.from(crypto.getRandomValues(new Uint8Array(16)),
        (byte) => byte.toString(16).padStart(2, "0")).join("");
    pendingSubmission.current = { id, selection, prompt, force };
    form.append("requestId", id);
    await monitorRun(null, form);
  }

  async function monitorRun(runId, form, restorePrompt = false) {
    activeRequest.current?.abort();
    const request = new AbortController();
    let reused = false;
    activeRequest.current = request;
    setBusy(true);
    try {
      if (!runId) {
        setStatus("Submitting video.");
        const accepted = await requestJson("/api/runs", {
          method: "POST", body: form, signal: request.signal
        });
        if (activeRequest.current !== request) return;
        runId = accepted.id;
        reused = accepted.reused;
        pendingSubmission.current = null;
        void refreshLibrary();
      }
      if (runId !== selectedRun) setResults(null);
      setSelectedRun(runId);
      sessionStorage.setItem("pathway.activeRun", runId);
      await followRun(runId, request.signal, (run) => {
        if (activeRequest.current !== request) return;
        if (run.video?.id) setSelectedVideo(run.video);
        if (restorePrompt && typeof run.prompt === "string") {
          setPrompt(run.prompt);
          restorePrompt = false;
        }
        setStatus(run.error || (reused && run.status === "completed"
          ? "Opened the saved analysis." : runStatuses[run.status] || "Analysis in progress."));
        if (run.analysis) {
          setResults(dashboardResult(run.analysis));
          if (run.video.durationSeconds > 0) setVideoDuration(run.video.durationSeconds);
        }
      });
    } catch (error) {
      if (activeRequest.current !== request || request.signal.aborted) return;
      if (error.statusCode === 404) sessionStorage.removeItem("pathway.activeRun");
      if (error.statusCode && error.statusCode < 500) pendingSubmission.current = null;
      setStatus("Analysis failed: " + error.message);
    } finally {
      if (activeRequest.current === request) {
        activeRequest.current = null;
        setBusy(false);
      }
    }
  }

  const manualCount = Number(manualTouches);
  const aiCount = results?.originalTotal;
  const canCompareCounts = manualTouches.trim() !== "" &&
    Number.isSafeInteger(manualCount) && manualCount >= 0 &&
    Number.isSafeInteger(aiCount) && aiCount >= 0;

  const touchDifference = canCompareCounts ? Math.abs(manualCount - aiCount) : null;
  const errorPercentage = canCompareCounts && manualCount > 0
    ? (touchDifference / manualCount) * 100 : null;
  const accuracyPercentage = errorPercentage === null ? null : Math.max(0, 100 - errorPercentage);

  function seekToTimestamp(seconds) {
    if (!videoRef.current) return;
    const duration = videoRef.current.duration;

    if (
      !Number.isFinite(duration) ||
      seconds < 0 ||
      seconds >= duration
    ) {
      setStatus("Timestamp is outside the video duration.");
      return;
    }

    videoRef.current.currentTime = seconds;
    videoRef.current.pause();

    setStatus(`Video positioned at ${seconds.toFixed(2)}s.`);
  }

  function calculateTouchRate(count) {
    if (
      !Number.isFinite(videoDuration) ||
      videoDuration <= 0 ||
      typeof count !== "number" ||
      !Number.isFinite(count) ||
      count < 0
    ) {
      return null;
    }

    return Number((count / videoDuration).toFixed(2));
  }

  const totalTouchRate = calculateTouchRate(
    results?.originalTotal
  );

  const leftTouchRate = calculateTouchRate(
    results?.left
  );

  const rightTouchRate = calculateTouchRate(
    results?.right
  );

  const touchesPerMinute =
    totalTouchRate !== null
      ? Number(
        ((results.originalTotal / videoDuration) * 60)
          .toFixed(2)
      )
      : null;

  const touchRateData = [
    { label: "Combined", value: totalTouchRate },
    { label: "Left foot", value: leftTouchRate },
    { label: "Right foot", value: rightTouchRate }
  ].filter((item) => item.value !== null);

  const filteredTouchRateData = touchRateData.filter(
    (item) => {
      if (footFilter === "left") {
        return item.label === "Left foot";
      }

      if (footFilter === "right") {
        return item.label === "Right foot";
      }

      return true;
    }
  );
  const selectedTouchCount =
    footFilter === "left"
      ? results?.left
      : footFilter === "right"
        ? results?.right
        : results?.originalTotal;
  function clearSession() {
    activeRequest.current?.abort();
    activeRequest.current = null;
    setBusy(false);
    sessionStorage.removeItem("pathway.activeRun");
    pendingSubmission.current = null;
    setSelectedVideo(null);
    setSelectedRun("");
    setHistory([]);
    setStreamSource(null);
    setPlaybackMessage("");

    setVideo(null);
    setVideoUrl("");
    setResults(null);
    setManualTouches("");
    setPrompt(DEFAULT_PROMPT);
    setFootFilter("both");
    setResolution("Original");
    setStatus("Session cleared. Upload a video to begin.");
    setVideoDuration(0);

    if (fileRef.current) {
      fileRef.current.value = "";
    }
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-mark">P</div>
        <div>
          <h1>Pathway</h1>
        </div>
      </header>

      <div className="intro">
        <div>
          <h2>Football skills assessment</h2>
        </div>
        <button
          className="button secondary"
          onClick={clearSession}
        >
          Clear session
        </button>
      </div>

      <div className="layout">
        <aside className="panel controls" ref={controlsRef}>
          <div className="section-heading">
            <span className="step">01</span>
            <div>
              <h2>Video input</h2>
            </div>
          </div>

          <label className="upload-zone">
            <input
              ref={fileRef}
              type="file"
              accept="video/*"
              disabled={busy}
              onChange={onVideoChange}
            />
            <div className="upload-icon">↑</div>
            <strong>{video ? video.name : "Choose a video file"}</strong>
            <span>
              {video
                ? `${(video.size / 1024 / 1024).toFixed(2)} MB · ${video.type || "video file"
                }`
                : "MP4, MOV, WebM and other browser-supported formats"}
            </span>
            <span className="browse-text">Browse files</span>
          </label>

          {(videoUrl || streamUrl) && (
            <video
              key={videoUrl || streamUrl}
              ref={videoRef}
              className="video-preview"
              src={videoUrl || (nativeHls ? streamUrl : undefined)}
              controls
              onLoadedMetadata={(event) => {
                if (event.currentTarget !== videoRef.current) return;
                const duration = event.currentTarget.duration;

                setVideoDuration(
                  Number.isFinite(duration) && duration > 0
                    ? duration
                    : 0
                );
              }}
            />)}

          <div className="field video-library">
            <label htmlFor="library-video">Video library</label>
            <select id="library-video" value={selectedVideo?.id || ""}
              onChange={(event) => selectLibraryVideo(videos.find((item) => item.id === event.target.value))}>
              <option value="">Choose a saved video</option>
              {videos.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}{item.expired ? " (video expired)" : ""}
                </option>
              ))}
            </select>
            {selectedVideo?.expired && <p className="metric-note">Video expired. Saved analysis may still be available.</p>}
            {playbackMessage && <p className="metric-note">{playbackMessage}</p>}
            <button className="button secondary" type="button" disabled={importing}
              onClick={() => providerVideos ? setProviderVideos(null) : browseProvider()}>
              {providerVideos ? "Close TwelveLabs videos" : "Browse TwelveLabs videos"}
            </button>
            {providerVideos && (
              <div className="field">
                <label htmlFor="provider-video">TwelveLabs videos</label>
                <select id="provider-video" value="" disabled={importing}
                  onChange={(event) => importVideo(event.target.value)}>
                  <option value="">Choose a video to import</option>
                  {providerVideos.videos.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                </select>
                <div className="library-actions">
                  {providerVideos.page > 1 && <button className="button secondary" type="button"
                    disabled={importing} onClick={() => browseProvider(providerVideos.page - 1)}>Previous</button>}
                  {providerVideos.hasMore && <button className="button secondary" type="button"
                    disabled={importing} onClick={() => browseProvider(providerVideos.page + 1)}>Next</button>}
                </div>
              </div>
            )}
            {libraryMessage && <p role="status" className="metric-note">{libraryMessage}</p>}
            {selectedVideo && (
              <>
                <label htmlFor="run-history">Run history</label>
                <select id="run-history" value={selectedRun} onChange={(event) => {
                  if (!event.target.value) return;
                  setResults(null);
                  void monitorRun(event.target.value, null, true);
                }}>
                  <option value="">Choose a run</option>
                  {history.map((run) => (
                    <option key={run.id} value={run.id}>
                      {new Date(run.createdAt).toLocaleString()} · {run.status} · {run.model} · {run.prompt.slice(0, 48)}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>

          <div className="field">
            <label htmlFor="resolution">Resolution label</label>
            <select
              id="resolution"
              value={resolution}
              onChange={(event) => setResolution(event.target.value)}
            >
              <option>Original</option>
              <option>240p</option>
              <option>360p</option>
              <option>480p</option>
              <option>720p</option>
              <option>1080p</option>
            </select>
          </div>

          <p className="metric-note">
            Resolution label only; it does not convert the uploaded video.
          </p>

          <div className="divider" />

          <div className="section-heading">
            <span className="step">02</span>
            <div>
              <h2>Analysis prompt</h2>
              <p>Edit the instruction sent to the model</p>
            </div>
          </div>

          <textarea
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            rows={7}
            spellCheck="false"
          />

          <div className="field">
            <label htmlFor="foot-filter">Foot filter</label>
            <select
              id="foot-filter"
              value={footFilter}
              onChange={(event) => setFootFilter(event.target.value)}
            >
              <option value="both">Both feet</option>
              <option value="left">Left foot only</option>
              <option value="right">Right foot only</option>
            </select>
          </div>

          <button
            className="button primary run-button"
            onClick={() => runDemo()}
            disabled={busy}
          >
            {busy ? "Analyzing…" : "Submit"}
          </button>
          {selectedRun && (
            <button className="button secondary" type="button" disabled={busy || (!video && !selectedVideo?.reusable)}
              onClick={() => runDemo(true)}>Run again</button>
          )}

          <p className="status" role="status" aria-live="polite">
            {status}
          </p>
        </aside>

        <section className="results-area" aria-labelledby="results-title">
          <div className="section-heading results-heading">
            <span className="step">03</span>
            <div>
              <h2 id="results-title">Football Performance Overview</h2>
            </div>
          </div>

          {!results ? (
            <div className="empty-state">
              <div className="empty-graphic">
                <div className="empty-circle">▶</div>
                <div className="empty-line line-one" />
                <div className="empty-line line-two" />
                <div className="empty-line line-three" />
              </div>
              <h3>Your results will appear here</h3>
              <p>
                Choose a video and submit it for analysis. Results will be
                populated from the TwelveLabs API response.
              </p>
            </div>
          ) : (
            <>

              <section className="performance-overview">



                <div className="metrics-grid overview-grid">

                  <MetricCard
                    label={
                      footFilter === "both"
                        ? "TOTAL BALL TOUCHES"
                        : "SELECTED FOOT TOUCHES"
                    }
                    value={selectedTouchCount ?? "N/A"}
                    note={
                      footFilter === "both"
                        ? "AI-estimated ball contacts"
                        : footFilter === "left"
                          ? "Selected: Left foot"
                          : "Selected: Right foot"
                    }
                    color="#6366f1"
                    icon="⚽"
                  />

                  <MetricCard
                    label="LEFT FOOT TOUCHES"
                    value={results.left}
                    note={
                      typeof results.left === "number" &&
                        typeof results.right === "number" &&
                        results.left + results.right > 0
                        ? `${(
                          (results.left /
                            (results.left + results.right)) *
                          100
                        ).toFixed(1)}% of classified contacts`
                        : "AI-estimated left-foot contacts"
                    }
                    color="#2563eb"
                    icon="L"
                  />

                  <MetricCard
                    label="RIGHT FOOT TOUCHES"
                    value={results.right}
                    note={
                      typeof results.left === "number" &&
                        typeof results.right === "number" &&
                        results.left + results.right > 0
                        ? `${(
                          (results.right /
                            (results.left + results.right)) *
                          100
                        ).toFixed(1)}% of classified contacts`
                        : "AI-estimated right-foot contacts"
                    }
                    color="#0d9488"
                    icon="R"
                  />

                  <MetricCard
                    label="MOVEMENT SPEED"
                    value={results.speed || "N/A"}
                    note="Qualitative AI assessment"
                    color="#d97706"
                    icon="↗"
                  />

                  <MetricCard
                    label="VIDEO DURATION"
                    value={
                      videoDuration > 0
                        ? `${videoDuration.toFixed(2)}s`
                        : "N/A"
                    }
                    note="Actual video duration"
                    color="#475569"
                    icon="◷"
                  />

                  <MetricCard
                    label="TOUCH FREQUENCY"
                    value={
                      totalTouchRate !== null
                        ? `${totalTouchRate.toFixed(2)}/s`
                        : "N/A"
                    }
                    note={
                      touchesPerMinute !== null
                        ? `${touchesPerMinute.toFixed(2)} estimated touches/min`
                        : "Average combined contacts per second"
                    }
                    color="#7c3aed"
                    icon="≈"
                  />

                </div>

              </section>


              <div className="chart-card graph-controls">
                <h3>Graph Filters</h3>

                <div className="field">
                  <label htmlFor="graph-view">Graph view</label>

                  <select
                    id="graph-view"
                    value={graphView}
                    onChange={(event) =>
                      setGraphView(event.target.value)
                    }
                  >
                    <option value="all">All graphs</option>
                    <option value="combined">Combined graph</option>
                    <option value="separate">Separate graphs</option>
                  </select>
                </div>

                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: "8px 12px",
                    marginTop: "10px"
                  }}
                >
                  {[
                    ["total", "Total touches"],
                    ["left", "Left foot"],
                    ["right", "Right foot"],
                    ["speed", "Speed"],
                    ["accuracy", "Accuracy"]
                  ].map(([key, label]) => (
                    <label
                      key={key}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                        cursor: "pointer"
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={visibleMetrics[key]}
                        onChange={(event) =>
                          setVisibleMetrics((previous) => ({
                            ...previous,
                            [key]: event.target.checked
                          }))
                        }
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </div>

              {/* <div className="charts-grid">
  <BarChart
    title="Touch count by category"
    data={results.timeline}
    max={Math.max(10, ...results.timeline.map(x => x.value))}
  />

  <BarChart
    title="Speed distribution"
    data={results.speedSeries}
    max={100}
    suffix="%"
  />
</div> */}

              <div className="charts-grid">
                {(visibleMetrics.total ||
                  visibleMetrics.left ||
                  visibleMetrics.right) &&
                  graphView !== "separate" && (
                    <BarChart
                      title="Touch count: combined (AI estimates)"
                      {...chartPreference("combined")}
                      data={[
                        {
                          label: "Touches",
                          value: results.originalTotal,
                          visible: visibleMetrics.total && footFilter === "both"
                        },
                        {
                          label: "Left foot",
                          value: results.left,
                          visible: visibleMetrics.left &&
                            footFilter !== "right"
                        },
                        {
                          label: "Right foot",
                          value: results.right,
                          visible: visibleMetrics.right &&
                            footFilter !== "left"
                        }
                      ].filter(
                        (item) =>
                          item.visible &&
                          typeof item.value === "number" &&
                          Number.isFinite(item.value)
                      )}
                      max={Math.max(
                        10,
                        ...((results.timeline || [])
                          .filter(
                            (item) =>
                              ["Touches", "Left foot", "Right foot"].includes(item.label) &&
                              Number.isFinite(Number(item.value))
                          )
                          .map((item) => Number(item.value)))
                      )}
                      
                    />
                  )}

                {visibleMetrics.total &&
                  footFilter === "both" &&
                  graphView !== "combined" && (
                    <BarChart
                      title="Total touches (AI estimate)"
                      {...chartPreference("total")}
                      data={(results.timeline || []).filter(
                        (item) =>
                          item.label === "Touches" &&
                          Number.isFinite(Number(item.value))
                      )}
                      max={Math.max(10, Number(results.total) || 0)}
                    />
                  )}

                {visibleMetrics.left &&
                  footFilter !== "right" &&
                  graphView !== "combined" && (
                    <BarChart
                      title="Left-foot touches (AI estimate)"
                      {...chartPreference("left")}
                      data={(results.timeline || []).filter(
                        (item) =>
                          item.label === "Left foot" &&
                          Number.isFinite(Number(item.value))
                      )}
                      max={Math.max(10, Number(results.left) || 0)}
                    />
                  )}

                {visibleMetrics.right &&
                  footFilter !== "left" &&
                  graphView !== "combined" && (
                    <BarChart
                      title="Right-foot touches (AI estimate)"
                      {...chartPreference("right")}
                      data={(results.timeline || []).filter(
                        (item) =>
                          item.label === "Right foot" &&
                          Number.isFinite(Number(item.value))
                      )}
                      max={Math.max(10, Number(results.right) || 0)}
                    />
                  )}

                {/* {visibleMetrics.speed && (
    <section className="chart-card">
      <h3>Movement speed</h3>
      <p>
        {results.speed && results.speed !== "N/A"
          ? `AI-estimated speed: ${results.speed}`
          : "Speed could not be determined from the analysis."}
      </p>
      <p>Numeric speed data is not available to plot yet.</p>
    </section>
  )} */}

                {visibleMetrics.speed && (
                  <section className="chart-card">
                    <h3>Movement Speed & Touch Frequency</h3>

                    <p>
                      AI-estimated movement speed:{" "}
                      <strong>{results.speed || "N/A"}</strong>
                    </p>

                    {/* <div className="metrics-grid">
                      <MetricCard
                        label="VIDEO DURATION"
                        value={`${videoDuration.toFixed(2)}s`}
                        note="Actual video duration"
                      />

                      <MetricCard
                        label="TOUCHES / SECOND"
                        value={totalTouchRate ?? "N/A"}
                        note="Combined AI-estimated rate"
                      />

                      <MetricCard
                        label="TOUCHES / MINUTE"
                        value={touchesPerMinute ?? "N/A"}
                        note="Combined normalized touch rate"
                      />
                    </div> */}


                    <BarChart
                      {...chartPreference("frequency")}
                      title="Touch frequency by foot"
                      data={filteredTouchRateData}
                      max={Math.max(
                        1,
                        ...touchRateData.map((item) => item.value)
                      )}
                      suffix=" / sec"
                    />

                    <p className="metric-note">
                      Touch frequency is calculated using AI-estimated
                      touch counts and actual video duration. It does
                      not represent physical player or ball speed.
                    </p>
                  </section>
                )}

                {visibleMetrics.accuracy && (
                  <section className="chart-card">
                    <h3>Touch count agreement</h3>

                    <div className="field">
                      <label htmlFor="manual-touches">
                        Manually counted total touches
                      </label>

                      <input
                        id="manual-touches"
                        type="number"
                        min="0"
                        step="1"
                        placeholder="Enter manual count"
                        value={manualTouches}
                        onChange={(event) => {
                          const value = event.target.value;
                          setManualTouches(value);
                          if (selectedVideo?.id) {
                            sessionStorage.setItem(`pathway.manual.${selectedVideo.id}`, value);
                          }
                        }}
                        style={{
                          width: "100%",
                          padding: "10px",
                          border: "1px solid #d1d5db",
                          borderRadius: "8px",
                          boxSizing: "border-box"
                        }}
                      />
                    </div>

                    {canCompareCounts && (
                      <>
                        <BarChart
                          {...chartPreference("agreement")}
                          title="Manual vs AI touch count"
                          data={[
                            {
                              label: "Manual count",
                              value: manualCount
                            },
                            {
                              label: "AI count",
                              value: aiCount
                            }
                          ]}
                          max={Math.max(manualCount, aiCount, 1)}
                        />

                        <div className="metrics-grid">
                          <MetricCard
                            label="COUNT AGREEMENT"
                            value={accuracyPercentage === null ? "N/A" : `${accuracyPercentage.toFixed(2)}%`}
                            note="Manual vs AI count"
                          />

                          <MetricCard
                            label="ERROR MARGIN"
                            value={errorPercentage === null ? "N/A" : `${errorPercentage.toFixed(2)}%`}
                            note="Relative count error"
                          />

                          <MetricCard
                            label="TOUCH DIFFERENCE"
                            value={touchDifference}
                            note="Absolute count difference"
                          />
                        </div>
                      </>
                    )}
                  </section>
                )}
              </div>


              <CumulativeTimeline
                key={selectedRun}
                analysis={results}
                footFilter={footFilter}
                canSeek={Boolean(videoUrl || streamUrl)}
                onSeek={seekToTimestamp}
              />

              <section className="chart-card quality-card">
                <div className="chart-title-row">
                  <div>
                    <h3>Quality & validation notes</h3>
                    <p>
                      AI-reported observations; validate against the source
                      video.
                    </p>
                  </div>

                  <div className="confidence">
                    <strong>
                      {results.confidence === null
                        ? "N/A"
                        : `${results.confidence}%`}
                    </strong>
                  </div>
                </div>

                <div className="confidence-track">
                  <div
                    style={{
                      width: `${results.confidence ?? 0}%`
                    }}
                  />
                </div>

                <ul className="notes-list">
                  {results.notes.map((note, index) => (
                    <li key={`${index}-${note}`}>{note}</li>
                  ))}
                </ul>
              </section>

              <section className="chart-card">
                <div className="chart-title-row">
                  <div>
                    <h3>AI Enhanced Analysis</h3>
                    <p>
                      Advanced AI-powered football performance assessment.
                    </p>
                  </div>

                  <span
                    style={{
                      padding: "6px 12px",
                      borderRadius: "20px",
                      background: "#e5e7eb",
                      color: "#374151",
                      fontSize: "12px"
                    }}
                  >
                    Coming soon
                  </span>
                </div>

                <ul className="notes-list">
                  <li>Improved ball-touch detection</li>
                  <li>Personalized AI coaching feedback</li>
                  <li>Player and ball tracking</li>
                  <li>Physical movement speed estimation</li>
                  <li>Advanced performance assessment</li>
                </ul>

                <button
                  type="button"
                  className="button secondary"
                  disabled
                  style={{
                    marginTop: "16px",
                    opacity: 0.6,
                    cursor: "not-allowed"
                  }}
                >
                  Enable AI Enhanced Analysis
                </button>


              </section>


              {/*To track Ball curve*/}
              {/*<section className="chart-card">
                <div className="chart-title-row">
                  <div>
                    <h3>Ball Trajectory & Curve Tracking</h3>
                    <p>
                      Track ball movement, direction and trajectory
                      throughout the drill.
                    </p>
                  </div>

                  <span
                    style={{
                      padding: "6px 12px",
                      borderRadius: "20px",
                      background: "#e5e7eb",
                      color: "#374151",
                      fontSize: "12px"
                    }}
                  >
                    Future scope
                  </span>
                </div>

                <div
                  style={{
                    background: "#317b50",
                    borderRadius: "12px",
                    padding: "16px",
                    margin: "16px 0"
                  }}
                >
                  <svg
                    viewBox="0 0 320 180"
                    width="100%"
                    role="img"
                    aria-label="Football field placeholder. No tracking data."
                  >
                    <g
                      stroke="white"
                      strokeWidth="1.5"
                      fill="none"
                      opacity="0.7"
                    >
                      <rect x="10" y="10" width="300" height="160" />
                      <line x1="160" y1="10" x2="160" y2="170" />
                      <circle cx="160" cy="90" r="28" />
                      <rect x="10" y="45" width="45" height="90" />
                      <rect x="265" y="45" width="45" height="90" />
                    </g>

                    <rect
                      x="70"
                      y="60"
                      width="180"
                      height="60"
                      rx="8"
                      fill="#153c29"
                    />

                    <text
                      x="160"
                      y="85"
                      textAnchor="middle"
                      fill="white"
                      fontSize="13"
                    >
                      No tracking data
                    </text>

                    <text
                      x="160"
                      y="104"
                      textAnchor="middle"
                      fill="white"
                      fontSize="10"
                    >
                      Ball coordinates required
                    </text>
                  </svg>
                </div>

                <div className="metrics-grid">
                  <MetricCard
                    label="BALL SPEED"
                    value="N/A"
                    note="Tracking required"
                  />

                  <MetricCard
                    label="DISTANCE TRAVELLED"
                    value="N/A"
                    note="Tracking required"
                  />

                  <MetricCard
                    label="DIRECTION CHANGES"
                    value="N/A"
                    note="Tracking required"
                  />

                  <MetricCard
                    label="BALL COORDINATES"
                    value="N/A"
                    note="Tracking required"
                  />
                </div>

                <button
                  type="button"
                  className="button secondary"
                  disabled
                  style={{
                    marginTop: "16px",
                    opacity: 0.6,
                    cursor: "not-allowed"
                  }}
                >
                  Enable Ball Tracking
                </button>

              </section>
              */}

            </>
          )}
        </section>
      </div>
    </main>
  );
}

createRoot(document.getElementById("root")).render(<App />);
