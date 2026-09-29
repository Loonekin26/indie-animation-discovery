import { useState } from "react"
import videos from "./videos"
import "./App.css"

function App() {
	const [category, setCategory] = useState("all")
	const [searchText, setSearchText] = useState("")
	const [lastVideoId, setLastVideoId] = useState(null)

	const filteredVideos = videos.filter((video) => {
		const matchesCategory =
			category === "all" || video.category === category

		const search = searchText.toLowerCase()

		const matchesSearch =
			video.title.toLowerCase().includes(search) ||
			video.creator.toLowerCase().includes(search) ||
			video.category.toLowerCase().includes(search)

		return matchesCategory && matchesSearch
	})

  const randomVideo = () => {
    if (filteredVideos.length === 0) {
      alert("No videos match your search.")
      return
    }

    let availableVideos = filteredVideos.filter(
      (video) => video.id !== lastVideoId
    )

    if (availableVideos.length === 0) {
      availableVideos = filteredVideos
    }

    const randomIndex = Math.floor(
      Math.random() * availableVideos.length
    )

    const selectedVideo = availableVideos[randomIndex]

    setLastVideoId(selectedVideo.id)

    window.location.href = selectedVideo.url
  }

  return (
    <div className="app">
      <header className="header">
        <div className="header-content">
          <h1>Indie Animation Discovery</h1>

          <p>
            Discover independent animation from creators on YouTube.
          </p>
        </div>
      </header>

      <main className="main-content">
        <section className="discovery-controls">
          <h2>Discover an Animation</h2>

          <div className="controls">
            <div className="control-group">
              <label htmlFor="search">
                Search
              </label>

              <input
                id="search"
                type="text"
                placeholder="Title, creator, or category"
                value={searchText}
                onChange={(event) =>
                  setSearchText(event.target.value)
                }
              />
            </div>

            <div className="control-group">
              <label htmlFor="category">
                Category
              </label>

              <select
                id="category"
                value={category}
                onChange={(event) =>
                  setCategory(event.target.value)
                }
              >
                <option value="all">All</option>
                <option value="action">Action</option>
                <option value="comedy">Comedy</option>
                <option value="experimental">
                  Experimental
                </option>
                <option value="fantasy">Fantasy</option>
                <option value="music">Music</option>
              </select>
            </div>

            <button
              className="random-button"
              onClick={randomVideo}
            >
              Random Video
            </button>
          </div>
        </section>

        <section className="results-section">
          <div className="results-header">
            <h2>Available Animations</h2>

            <span>
              {filteredVideos.length} video
              {filteredVideos.length !== 1 ? "s" : ""}
            </span>
          </div>

          {filteredVideos.length === 0 ? (
            <div className="no-results">
              <h3>No videos found</h3>

              <p>
                Try another search or category.
              </p>
            </div>
          ) : (
            <div className="video-grid">
              {filteredVideos.map((video) => (
                <article
                  className="video-card"
                  key={video.id}
                >
                  <div className="video-placeholder">
                    <span>INDIE ANIMATION</span>
                  </div>

                  <div className="video-info">
                    <h3>{video.title}</h3>

                    <p className="creator">
                      {video.creator}
                    </p>

                    <span className="category">
                      {video.category}
                    </span>

                    <a
                      className="watch-button"
                      href={video.url}
                    >
                      Watch on YouTube
                    </a>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>

      <footer className="footer">
        <p>
          Indie Animation Discovery &copy; 2026
        </p>
      </footer>
    </div>
  )
}

export default App