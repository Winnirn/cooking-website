"use client";
import { useState, useRef, useEffect, useMemo, useCallback } from "react";

export default function Home() {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [segments, setSegments] = useState([]);
  const [ingredients, setIngredients] = useState("");
  const [error, setError] = useState("");
  const [videoId, setVideoId] = useState("");
  const [currentTime, setCurrentTime] = useState(0);

  const playerRef = useRef(null);
  const intervalRef = useRef(null);
  const stepRefs = useRef([]);

  const extractVideoId = (inputUrl) => {
    try {
      const urlObj = new URL(inputUrl);
      if (urlObj.hostname.includes("youtube.com")) return urlObj.searchParams.get("v");
      if (urlObj.hostname === "youtu.be") return urlObj.pathname.slice(1);
    } catch (e) {}
    return null;
  };

  const resetApp = () => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    if (playerRef.current?.destroy) playerRef.current.destroy();
    playerRef.current = null;
    setVideoId("");
    setSegments([]);
    setIngredients("");
    setUrl("");
    setError("");
    setCurrentTime(0);
  };

  // ── Initialise YouTube IFrame Player once videoId + segments are ready ──
  useEffect(() => {
    if (!videoId || segments.length === 0) return;

    const createPlayer = () => {
      if (!document.getElementById("yt-player")) return;
      if (playerRef.current?.destroy) playerRef.current.destroy();

      playerRef.current = new window.YT.Player("yt-player", {
        videoId,
        playerVars: { enablejsapi: 1, origin: window.location.origin },
        events: {
          onReady: () => {
            if (intervalRef.current) clearInterval(intervalRef.current);
            intervalRef.current = setInterval(() => {
              if (playerRef.current?.getCurrentTime) {
                setCurrentTime(Math.floor(playerRef.current.getCurrentTime()));
              }
            }, 500);
          },
        },
      });
    };

    if (window.YT?.Player) {
      createPlayer();
    } else {
      if (!document.getElementById("yt-api-script")) {
        const s = document.createElement("script");
        s.id = "yt-api-script";
        s.src = "https://www.youtube.com/iframe_api";
        document.body.appendChild(s);
      }
      window.onYouTubeIframeAPIReady = createPlayer;
    }

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [videoId, segments.length]);

  const seekTo = useCallback((seconds) => {
    playerRef.current?.seekTo?.(seconds, true);
  }, []);

  const fetchTranscript = async () => {
    if (!url.trim()) { setError("Please enter a valid YouTube URL"); return; }

    setLoading(true);
    setError("");
    setSegments([]);
    setIngredients("");
    setCurrentTime(0);

    const id = extractVideoId(url);
    if (id) setVideoId(id);

    try {
      const res = await fetch("/api/transcript", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to fetch transcript");

      setSegments(data.segments || []);

      const ingRes = await fetch("/api/extract-ingredients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript: data.transcript }),
      });
      const ingData = await ingRes.json();
      if (ingRes.ok) setIngredients(ingData.ingredients || "No ingredients detected.");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Active step = last segment whose offset ≤ currentTime
  const activeIdx = useMemo(() => {
    if (!segments.length) return -1;
    let idx = 0;
    for (let i = 0; i < segments.length; i++) {
      if (segments[i].offset <= currentTime) idx = i;
      else break;
    }
    return idx;
  }, [currentTime, segments]);

  // Auto-scroll active step into view
  useEffect(() => {
    const el = stepRefs.current[activeIdx];
    if (el) el.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [activeIdx]);

  const fmt = (s) => `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`;

  return (
    <div className="container">
      {!videoId && (
        <header>
          <div className="brand">🍳</div>
          <h1>Recipe Transcript</h1>
          <p className="subtitle">
            Paste any cooking video URL to get the transcript and ingredients list.
          </p>
        </header>
      )}

      {error && <div className="error-message">{error}</div>}

      {videoId && (
        <button className="reset-btn" onClick={resetApp} title="Load another video">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
        </button>
      )}

      {!videoId && (
        <div className="input-section">
          <input
            id="youtube-url-input"
            type="text"
            placeholder="Paste a cooking video URL (e.g. https://www.youtube.com/watch?v=...)"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && fetchTranscript()}
            disabled={loading}
          />
          <button id="get-transcript-btn" onClick={fetchTranscript} disabled={loading || !url.trim()}>
            {loading ? (<><span className="loader"></span>Extracting...</>) : "Get Recipe"}
          </button>
        </div>
      )}

      {videoId && segments.length > 0 && (
        <div className="content-grid">
          {/* ── Left 2/3: video + ingredients ── */}
          <div className="video-col">
            <div className="video-wrapper">
              {/* YT IFrame API replaces this div with the player */}
              <div id="yt-player"></div>
            </div>

            <div className="panel ingredients-panel">
              <div className="panel-header">
                <span className="panel-icon">🥕</span>
                <h2>Ingredients</h2>
              </div>
              <textarea
                id="ingredients-textarea"
                className="editable-area"
                value={ingredients}
                onChange={(e) => setIngredients(e.target.value)}
                placeholder="Ingredients will appear here after loading..."
                spellCheck={false}
              />
            </div>
          </div>

          {/* ── Right 1/3: steps ── */}
          <div className="transcript-col">
            <div className="panel transcript-panel">
              <div className="panel-header">
                <span className="panel-icon">📝</span>
                <h2>Steps</h2>
              </div>
              <div className="steps-list">
                {segments.map((seg, i) => (
                  <div
                    key={i}
                    ref={(el) => (stepRefs.current[i] = el)}
                    className={`step-item${i === activeIdx ? " step-item--active" : ""}`}
                  >
                    <button
                      className="timestamp-btn"
                      onClick={() => seekTo(seg.offset)}
                      title={`Jump to ${fmt(seg.offset)}`}
                    >
                      {fmt(seg.offset)}
                    </button>
                    <p className="step-text">{seg.text}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
