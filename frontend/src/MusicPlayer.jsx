//MusicPlayer.jsx
import { useEffect, useRef, useState } from "react";
import "./MusicPlayer.css";

function MusicPlayer({ pauseSignal }) {
  const audioRef = useRef(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState("");

  // Listen for audio events
  useEffect(() => {
    const audio = audioRef.current;

    if (!audio) return;

    const updateTime = () => setCurrentTime(audio.currentTime);
    const updateDuration = () => setDuration(audio.duration || 0);
    const handlePlay = () => setIsPlaying(true);
    const handlePause = () => setIsPlaying(false);
    const handleEnded = () => setIsPlaying(false);
    const handleError = () =>
      setError("Unable to load the music file.");

    audio.addEventListener("timeupdate", updateTime);
    audio.addEventListener("loadedmetadata", updateDuration);
    audio.addEventListener("play", handlePlay);
    audio.addEventListener("pause", handlePause);
    audio.addEventListener("ended", handleEnded);
    audio.addEventListener("error", handleError);

    return () => {
      audio.removeEventListener("timeupdate", updateTime);
      audio.removeEventListener("loadedmetadata", updateDuration);
      audio.removeEventListener("play", handlePlay);
      audio.removeEventListener("pause", handlePause);
      audio.removeEventListener("ended", handleEnded);
      audio.removeEventListener("error", handleError);
    };
  }, []);

  // Pause music whenever App.jsx sends a new signal
  useEffect(() => {
    if (pauseSignal > 0) {
      audioRef.current?.pause();
    }
  }, [pauseSignal]);

  const playMusic = async () => {
    if (!audioRef.current) return;

    try {
      setError("");
      await audioRef.current.play();
    } catch (err) {
      setError("Unable to play music. Check that the MP3 file exists.");
      console.error("Unable to play music:", err);
    }
  };

  const pauseMusic = () => {
    audioRef.current?.pause();
  };

  const stopMusic = () => {
    if (!audioRef.current) return;

    audioRef.current.pause();
    audioRef.current.currentTime = 0;
    setCurrentTime(0);
  };

  const seekMusic = (event) => {
    if (!audioRef.current) return;

    const newTime = Number(event.target.value);
    audioRef.current.currentTime = newTime;
    setCurrentTime(newTime);
  };

  const formatTime = (time) => {
    if (!Number.isFinite(time)) return "0:00";

    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);

    return `${minutes}:${String(seconds).padStart(2, "0")}`;
  };

  return (
    <section className="music-player">
      <div className="music-info">
        <h2>Now Playing</h2>
        <p>White Rabbit — Jefferson Airplane</p>
      </div>

      <audio
        ref={audioRef}
        src="/audio/white-rabbit.mp3"
        preload="metadata"
      />

      <div className="music-controls">
        <div className="music-buttons">
          <button
            type="button"
            onClick={playMusic}
            disabled={isPlaying}
          >
            Play
          </button>

          <button
            type="button"
            onClick={pauseMusic}
            disabled={!isPlaying}
          >
            Pause
          </button>

          <button type="button" onClick={stopMusic}>
            Stop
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
            aria-label="Seek through song"
            disabled={!duration}
          />

          <span>{formatTime(duration)}</span>
        </div>
      </div>

      {error && <p className="music-error">{error}</p>}
    </section>
  );
}

export default MusicPlayer;
