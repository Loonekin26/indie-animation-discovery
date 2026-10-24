import { useRef, useState, useEffect } from "react";
import "./MusicPlayer.css";

export default function MusicPlayer() {
  const audioRef = useRef(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const updateTime = () => setCurrentTime(audio.currentTime);
    const updateDuration = () =>
      setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);

    audio.addEventListener("timeupdate", updateTime);
    audio.addEventListener("loadedmetadata", updateDuration);
    audio.addEventListener("durationchange", updateDuration);

    return () => {
      audio.removeEventListener("timeupdate", updateTime);
      audio.removeEventListener("loadedmetadata", updateDuration);
      audio.removeEventListener("durationchange", updateDuration);
    };
  }, []);

  const formatTime = (seconds) => {
    if (!Number.isFinite(seconds)) return "0:00";

    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = Math.floor(seconds % 60);

    return `${minutes}:${String(remainingSeconds).padStart(2, "0")}`;
  };

  const playMusic = async () => {
    try {
      setError("");
      await audioRef.current.play();
      setIsPlaying(true);
    } catch (err) {
      console.error("Audio playback error:", err);
      setError("Unable to play the MP3. Check that the file exists.");
      setIsPlaying(false);
    }
  };

  const stopMusic = () => {
    const audio = audioRef.current;
    if (!audio) return;

    audio.pause();
    audio.currentTime = 0;
    setCurrentTime(0);
    setIsPlaying(false);
  };

  const pauseMusic = () => {
    audioRef.current?.pause();
  };

  const seekMusic = (event) => {
    const audio = audioRef.current;
    const newTime = Number(event.target.value);

    if (!audio || !Number.isFinite(audio.duration)) return;

    audio.currentTime = newTime;
    setCurrentTime(newTime);
  };

  return (
    <div className="music-player">
      <audio
        ref={audioRef}
        src="/audio/white-rabbit.mp3"
        preload="metadata"
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => setIsPlaying(false)}
        onError={() => setError("Could not load the MP3 file.")}
        onLoadedMetadata={(event) =>
          setDuration(
            Number.isFinite(event.currentTarget.duration)
              ? event.currentTarget.duration
              : 0
          )
        }
      />

      <div className="music-info">
        <strong>White Rabbit</strong>
        <span>Jefferson Airplane</span>
      </div>

      <div className="music-controls">
        <div className="music-buttons">
          <button
            type="button"
            onClick={playMusic}
            disabled={isPlaying}
          >
            ▶ Play
          </button>

          <button
            type="button"
            onClick={pauseMusic}
            disabled={!isPlaying}
          >
            ⏸ Pause
          </button>

          <button
            type="button"
            onClick={stopMusic}
            disabled={!isPlaying && currentTime === 0}
          >
            ■ Stop
          </button>
        </div>

        <div className="seek-controls">
          <span>{formatTime(currentTime)}</span>

          <input
            className="seek-slider"
            type="range"
            min="0"
            max={duration || 0}
            step="0.1"
            value={Math.min(currentTime, duration || 0)}
            onChange={seekMusic}
            disabled={!duration}
            aria-label="Seek through White Rabbit"
          />

          <span>{formatTime(duration)}</span>
        </div>
      </div>

      {error && <p className="music-error">{error}</p>}
    </div>
  );
}
