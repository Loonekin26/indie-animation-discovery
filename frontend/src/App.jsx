import {useEffect, useState} from "react"
import Register from "./Register"
import Login from "./Login"
import "./App.css"

function App() {
  const [videos, setVideos] = useState([])
  const [category, setCategory] = useState("all")
  const [searchText, setSearchText] = useState("")
  const [lastVideoId, setLastVideoId] = useState(null)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  // Account state
  const [accountPage, setAccountPage] = useState(null)
  const [currentUser, setCurrentUser] = useState(() => {
  const savedUser = localStorage.getItem("user")

  return savedUser
    ? JSON.parse(savedUser)
    : null
})

  // Get videos from the backend database
  useEffect(() => {
    fetch("http://localhost:5000/api/videos")
      .then((response) => {
        if (!response.ok) {
          throw new Error("Failed to load videos.")
        }

        return response.json()
      })
      .then((data) => {
        setVideos(data)
        setLoading(false)
      })
      .catch((error) => {
        console.error(error)
        setError("Unable to connect to the backend.")
        setLoading(false)
      })
  }, [])

  // Restore the signed-in account only when its saved JWT is still valid.
  useEffect(() => {
    const token = localStorage.getItem("token")
    if (!token) return

    fetch("http://localhost:5000/api/me", {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Session expired")
        const data = await response.json()
        setCurrentUser(data.user)
        localStorage.setItem("user", JSON.stringify(data.user))
      })
      .catch(() => {
        localStorage.removeItem("token")
        localStorage.removeItem("user")
        setCurrentUser(null)
      })
  }, [])

  // Filter videos by category and search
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

  // Select a random video without immediately repeating the previous video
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

    // Redirect to YouTube
    window.location.href = selectedVideo.url
  }

  // Show registration page
  if (accountPage === "register") {
    return (
      <Register
        onSwitchToLogin={() => setAccountPage("login")}
      />
    )
  }

  // Show login page
  if (accountPage === "login") {
    return (
      <Login
        onLogin={(user) => {
          setCurrentUser(user)
          setAccountPage(null)
        }}
        onSwitchToRegister={() =>
          setAccountPage("register")
        }
      />
    )
  }

  // Loading screen
  if (loading) {
    return (
      <div className="app">
        <main className="main-content">
          <h1>Indie Animation Discovery</h1>
          <p>Loading videos...</p>
        </main>
      </div>
    )
  }

  // Backend error screen
  if (error) {
    return (
      <div className="app">
        <main className="main-content">
          <h1>Indie Animation Discovery</h1>
          <p>{error}</p>
          <p>
            Make sure the backend server is running on port 5000.
          </p>
        </main>
      </div>
    )
  }

  return (
    <div className="app">
      <header className="header">
        <div className="header-content">

          <div className="header-top">
            <div>
              <h1>Indie Animation Discovery</h1>

              <p>
                Discover independent animation from creators
                on YouTube.
              </p>
            </div>

            <div className="account-buttons">
			{currentUser ? (
			  <>
				<span>
				  Welcome, {currentUser.username}
				</span>

				<button
				  onClick={() => {
					localStorage.removeItem("token")
					localStorage.removeItem("user")
					setCurrentUser(null)
				  }}
				>
				  Log Out
				</button>
			  </>
			) : (
                <>
                  <button
                    onClick={() => setAccountPage("login")}
                  >
                    Log In
                  </button>

                  <button
                    onClick={() =>
                      setAccountPage("register")
                    }
                  >
                    Create Account
                  </button>
                </>
              )}
            </div>
          </div>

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
				<option value="drama">Drama</option>
                <option value="experimental">
                  Experimental
                </option>
                <option value="fantasy">Fantasy</option>
				<option value="horror">Horror</option>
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

                  <div className="video-image">
                    <img
                      src={`/images/${video.image}`}
                      alt={video.title}
                    />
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
