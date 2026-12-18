import { useRef, useState, useEffect } from "react";
import { MediaControls, PlayIcon, useFullscreen, useMediaVolume } from "./MediaControls";

/** Player for video files (and Instagram videos that expose a direct URL). */
export function VideoMessagePlayer({
  src,
  fileName,
  isMine,
  poster,
  autoPlay,
}: {
  src: string;
  fileName?: string | null;
  isMine?: boolean;
  poster?: string;
  autoPlay?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const hideTimerRef = useRef<number>(0);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [showControls, setShowControls] = useState(true);
  const [volume, setVolume] = useMediaVolume();
  const [isFullscreen, toggleFullscreen] = useFullscreen(containerRef);

  useEffect(() => {
    if (videoRef.current) videoRef.current.volume = volume;
  }, [volume]);

  // In fullscreen the controls float over the picture and fade while it plays.
  const wakeControls = () => {
    setShowControls(true);
    window.clearTimeout(hideTimerRef.current);
    if (isFullscreen && playing) {
      hideTimerRef.current = window.setTimeout(() => setShowControls(false), 3000);
    }
  };
  useEffect(() => {
    wakeControls();
    return () => window.clearTimeout(hideTimerRef.current);
  }, [isFullscreen, playing]);

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  };

  return (
    <div
      className={`video-player${isMine ? " mine" : ""}${isFullscreen ? " fullscreen" : ""}`}
      ref={containerRef}
      onMouseMove={isFullscreen ? wakeControls : undefined}
    >
      <div className="video-container" onClick={togglePlay}>
        <video
          ref={videoRef}
          src={src}
          poster={poster}
          autoPlay={autoPlay}
          playsInline
          preload="metadata"
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
          onDurationChange={(e) => setDuration(e.currentTarget.duration)}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={(e) => {
            setPlaying(false);
            e.currentTarget.currentTime = 0;
          }}
        />
        {!playing && (
          <div className="video-play-overlay">
            <div className="mp-play-circle">
              <PlayIcon playing={false} size={24} />
            </div>
          </div>
        )}
      </div>
      <div className={`mp-bar${isFullscreen && !showControls ? " hidden" : ""}`}>
        <MediaControls
          playing={playing}
          currentTime={currentTime}
          duration={duration}
          volume={volume}
          onToggle={togglePlay}
          onSeek={(s) => {
            if (videoRef.current) videoRef.current.currentTime = s;
            setCurrentTime(s);
          }}
          onVolume={setVolume}
          onFullscreen={toggleFullscreen}
        />
        {fileName && <div className="video-filename">{fileName}</div>}
      </div>
    </div>
  );
}
