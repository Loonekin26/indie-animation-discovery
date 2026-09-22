import { useState } from "react"
import videos from "./videos"

function App() {
  const [category, setCategory] = useState("all")

  const randomVideo = () => {
    let filteredVideos

    if (category === "all") {
      filteredVideos = videos
    } else {
      filteredVideos = videos.filter(
        (video) => video.category === category
      )
    }

    if (filteredVideos.length === 0) {
      alert("No videos found in this category.")
      return
    }

    const randomIndex = Math.floor(
      Math.random() * filteredVideos.length
    )

    const selectedVideo = filteredVideos[randomIndex]

    window.location.href = selectedVideo.url
  }

  return (
    <div>
      <h1>The Wonders of Indie Animation</h1>

      <p>
        The path to indie animation videos on YouTube.
      </p>

      <label htmlFor="category">
        Choose a category:
      </label>

      <select
        id="category"
        value={category}
        onChange={(event) => setCategory(event.target.value)}
      >
        <option value="all">All</option>
        <option value="comedy">Comedy</option>
        <option value="horror">Horror</option>
        <option value="action">Action</option>
        <option value="drama">Drama</option>
        <option value="experimental">Experimental</option>
      </select>

      <br />
      <br />

      <button onClick={randomVideo}>
        Explore Here!
      </button>
    </div>
  )
}

export default App