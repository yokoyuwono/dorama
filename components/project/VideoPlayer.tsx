"use client";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/format";
import { formatDuration } from "./meta";

/** 9:16 player with custom play/pause, mute and seekable progress (Stitch "Video Final 9:16"). */
export function VideoPlayer({ src, poster, title }: { src: string; poster?: string; title: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState(false);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const onTime = () => setTime(v.currentTime);
    const onMeta = () => setDuration(v.duration || 0);
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onErr = () => setError(true);
    v.addEventListener("timeupdate", onTime);
    v.addEventListener("loadedmetadata", onMeta);
    v.addEventListener("durationchange", onMeta);
    v.addEventListener("play", onPlay);
    v.addEventListener("pause", onPause);
    v.addEventListener("ended", onPause);
    v.addEventListener("error", onErr);
    return () => {
      v.removeEventListener("timeupdate", onTime);
      v.removeEventListener("loadedmetadata", onMeta);
      v.removeEventListener("durationchange", onMeta);
      v.removeEventListener("play", onPlay);
      v.removeEventListener("pause", onPause);
      v.removeEventListener("ended", onPause);
      v.removeEventListener("error", onErr);
    };
  }, []);

  const toggle = () => {
    const v = ref.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => setError(true));
    else v.pause();
  };
  const toggleMute = () => {
    const v = ref.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
  };
  const seek = (t: number) => {
    const v = ref.current;
    if (!v) return;
    v.currentTime = t;
    setTime(t);
  };

  const pct = duration ? (time / duration) * 100 : 0;

  return (
    <div className="relative aspect-[9/16] w-full max-w-[300px] mx-auto rounded-md overflow-hidden border border-light-outline bg-light-secondary">
      <video
        ref={ref}
        src={src}
        poster={poster}
        playsInline
        preload="metadata"
        onClick={toggle}
        aria-label={title}
        className="w-full h-full object-cover cursor-pointer"
      />

      {error ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-gutter-md text-center bg-light-secondary/85 text-light-on-secondary">
          <Icon name="videocam_off" className="text-headline-lg" />
          <p className="font-body text-body-sm">Video belum bisa diputar di browser ini. Silakan download MP4-nya.</p>
        </div>
      ) : (
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? "Jeda video" : "Putar video"}
          className={cn(
            "absolute inset-0 m-auto w-14 h-14 rounded-full bg-light-primary text-light-on-primary inline-flex items-center justify-center shadow-lg hover:bg-lime-hover transition-all duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-surface",
            playing && "opacity-0 hover:opacity-100 focus-visible:opacity-100",
          )}
        >
          <Icon name={playing ? "pause" : "play_arrow"} fill className="text-headline-lg" />
        </button>
      )}

      <div className="absolute inset-x-3 bottom-3 px-3 py-2 rounded-md bg-light-secondary/90 text-light-on-secondary flex items-center gap-gutter-sm">
        <button
          type="button"
          onClick={toggleMute}
          aria-label={muted ? "Nyalakan suara" : "Matikan suara"}
          aria-pressed={muted}
          className="inline-flex items-center justify-center rounded-full hover:text-light-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
        >
          <Icon name={muted ? "volume_off" : "volume_up"} className="text-body-lg" />
        </button>
        <span className="font-label text-label-sm tabular-nums whitespace-nowrap">
          {formatDuration(time)} / {formatDuration(duration)}
        </span>
        <input
          type="range"
          min={0}
          max={duration || 0}
          step={0.1}
          value={Math.min(time, duration || 0)}
          onChange={(e) => seek(Number(e.target.value))}
          aria-label="Posisi video"
          aria-valuetext={`${formatDuration(time)} dari ${formatDuration(duration)}`}
          className="flex-1 min-w-0 h-1.5 rounded-full appearance-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-light-primary [&::-moz-range-thumb]:w-3 [&::-moz-range-thumb]:h-3 [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-light-primary"
          style={{ background: `linear-gradient(to right, var(--color-light-primary) ${pct}%, rgb(255 255 255 / 0.3) ${pct}%)` }}
        />
        <span className="font-label text-label-sm text-light-primary">9:16</span>
      </div>
    </div>
  );
}
