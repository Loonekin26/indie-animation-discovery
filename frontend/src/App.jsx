// App.jsx
import { useEffect, useState } from "react"
import Register from "./Register"
import Login from "./Login"
import MusicPlayer from "./MusicPlayer"
import AdminDashboard from "./AdminDashboard"
import "./App.css"

const API_URL = "http://localhost:5000"
const VIDEOS_PER_PAGE = 9

// Include the logged-in user's JWT with protected API requests.
const getAuthHeaders = (includeJson = false) => {
  const token = localStorage.getItem("token")

  return {
    ...(includeJson ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  }
}

function App() {
  const [videos, setVideos] = useState([])
  const [category, setCategory] = useState("all")
  const [searchText, setSearchText] = useState("")
  const [sortOrder, setSortOrder] = useState("az")
  const [lastVideoId, setLastVideoId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [accountPage, setAccountPage] = useState(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [pauseMusicSignal, setPauseMusicSignal] = useState(0)

  // Pagination
  const [currentPage, setCurrentPage] = useState(1)

  const [currentUser, setCurrentUser] = useState(() => {
    const savedUser = localStorage.getItem("user")

    try {
      return savedUser ? JSON.parse(savedUser) : null
    } catch {
      return null
    }
  })

  // Check whether the signed-in user has administrator access
  useEffect(() => {
    const checkAdminStatus = async () => {
      const token = localStorage.getItem("token")

      if (!currentUser?.id || !token) {
        setIsAdmin(false)
        return
      }

      try {
        const response = await fetch(`${API_URL}/api/admin/check`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        })

        if (!response.ok) {
          setIsAdmin(false)
          return
        }

        const data = await response.json()
        setIsAdmin(Boolean(data.isAdmin))
      } catch (err) {
        console.error("Check admin status error:", err)
        setIsAdmin(false)
      }
    }

    checkAdminStatus()
  }, [currentUser])

  // Favorites
  const [favorites, setFavorites] = useState([])
  const [showFavorites, setShowFavorites] = useState(false)
  const [favoriteError, setFavoriteError] = useState("")

  // Ratings
  const [ratings, setRatings] = useState({})

  // Watch history
  const [showHistory, setShowHistory] = useState(false)
  const [watchHistory, setWatchHistory] = useState([])
  const [historyError, setHistoryError] = useState("")

  // Signal the music player to pause
  const pauseSiteMusic = () => {
    setPauseMusicSignal((previousSignal) => previousSignal + 1)
  }

  // Load all videos from the existing backend API
  useEffect(() => {
    const loadVideos = async () => {
      try {
        setLoading(true)
        setError("")

        const response = await fetch(`${API_URL}/api/videos`)

        if (!response.ok) {
          throw new Error("Failed to load videos.")
        }

        const data = await response.json()
        setVideos(data)
      } catch (err) {
        console.error("Load videos error:", err)
        setError(
          "Unable to load videos. Make sure the backend is running."
        )
      } finally {
        setLoading(false)
      }
    }

    loadVideos()
  }, [])

  // Reset pagination when filters change
  useEffect(() => {
    setCurrentPage(1)
  }, [category, searchText, showFavorites, sortOrder])

  // Load the current user's favorites
  useEffect(() => {
    if (!currentUser?.id) {
      setFavorites([])
      setFavoriteError("")
      return
    }

    const loadFavorites = async () => {
      try {
        const response = await fetch(
          `${API_URL}/api/favorites/${currentUser.id}`,
          {
            headers: getAuthHeaders(),
          }
        )

        if (!response.ok) {
          throw new Error("Failed to load favorites.")
        }

        setFavorites(await response.json())
        setFavoriteError("")
      } catch (err) {
        console.error("Load favorites error:", err)
        setFavoriteError("Unable to load favorites.")
      }
    }

    loadFavorites()
  }, [currentUser])

  // Load ratings for all videos
  useEffect(() => {
    if (videos.length === 0) return

    const loadRatings = async () => {
      try {
        const results = await Promise.all(
          videos.map(async (video) => {
            const query = currentUser?.id
              ? `?userId=${currentUser.id}`
              : ""

            const response = await fetch(
              `${API_URL}/api/ratings/${video.id}${query}`,
              {
                headers: getAuthHeaders(),
              }
            )

            if (!response.ok) {
              throw new Error("Failed to load ratings.")
            }

            return [video.id, await response.json()]
          })
        )

        setRatings(Object.fromEntries(results))
      } catch (err) {
        console.error("Load ratings error:", err)
      }
    }

    loadRatings()
  }, [videos, currentUser])

  // Load watch history for the current user
  useEffect(() => {
    if (!currentUser?.id) {
      setWatchHistory([])
      setHistoryError("")
      return
    }

    const loadHistory = async () => {
      try {
        const response = await fetch(
          `${API_URL}/api/history/${currentUser.id}`,
          {
            headers: getAuthHeaders(),
          }
        )

        if (!response.ok) {
          throw new Error("Failed to load watch history.")
        }

        setWatchHistory(await response.json())
        setHistoryError("")
      } catch (err) {
        console.error("Load history error:", err)
        setHistoryError("Unable to load watch history.")
      }
    }

    loadHistory()
  }, [currentUser])

  // Handle successful login
  const handleLogin = (user) => {
    setCurrentUser(user)
    localStorage.setItem("user", JSON.stringify(user))
    setAccountPage(null)
  }

  // Log out
  const handleLogout = () => {
    localStorage.removeItem("user")
    localStorage.removeItem("token")

    setCurrentUser(null)
    setIsAdmin(false)
    setFavorites([])
    setRatings({})
    setWatchHistory([])
    setShowFavorites(false)
    setShowHistory(false)
    setFavoriteError("")
    setHistoryError("")
    setAccountPage(null)
    setCurrentPage(1)
  }

  // Record a video opening in watch history
  const recordWatch = async (video) => {
    if (!currentUser?.id) return

    try {
      const response = await fetch(`${API_URL}/api/history`, {
        method: "POST",
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          userId: currentUser.id,
          videoId: video.id,
        }),
      })

      if (!response.ok) {
        throw new Error("Failed to record watch history.")
      }

      const historyResponse = await fetch(
        `${API_URL}/api/history/${currentUser.id}`,
        {
          headers: getAuthHeaders(),
        }
      )

      if (!historyResponse.ok) {
        throw new Error("Failed to refresh watch history.")
      }

      setWatchHistory(await historyResponse.json())
      setHistoryError("")
    } catch (err) {
      console.error("Record watch error:", err)
      setHistoryError("Unable to update watch history.")
    }
  }

  // Open a random video without immediately repeating it
  const randomVideo = () => {
    const availableVideos = showFavorites
      ? videos.filter((video) =>
          favorites.some((favorite) => favorite.id === video.id)
        )
      : videos

    if (availableVideos.length === 0) {
      alert("There are no videos available to choose from.")
      return
    }

    const choices =
      availableVideos.length > 1
        ? availableVideos.filter(
            (video) => video.id !== lastVideoId
          )
        : availableVideos

    const selectedVideo =
      choices[Math.floor(Math.random() * choices.length)]

    setLastVideoId(selectedVideo.id)
    recordWatch(selectedVideo)

    // Pause website music before opening YouTube
    pauseSiteMusic()

    window.open(
      selectedVideo.url,
      "_blank",
      "noopener,noreferrer"
    )
  }

  // Add or remove a favorite
  const toggleFavorite = async (video) => {
    if (!currentUser?.id) {
      alert("Please log in to save favorites.")
      setAccountPage("login")
      return
    }

    const isFavorite = favorites.some(
      (favorite) => favorite.id === video.id
    )

    try {
      const response = await fetch(
        isFavorite
          ? `${API_URL}/api/favorites/${currentUser.id}/${video.id}`
          : `${API_URL}/api/favorites`,
        {
          method: isFavorite ? "DELETE" : "POST",
          headers: getAuthHeaders(true),
          ...(isFavorite
            ? {}
            : {
                body: JSON.stringify({
                  userId: currentUser.id,
                  videoId: video.id,
                }),
              }),
        }
      )

      if (!response.ok) {
        throw new Error("Failed to update favorite.")
      }

      setFavorites((previousFavorites) =>
        isFavorite
          ? previousFavorites.filter(
              (favorite) => favorite.id !== video.id
            )
          : [...previousFavorites, video]
      )

      setFavoriteError("")
    } catch (err) {
      console.error("Update favorite error:", err)
      setFavoriteError(
        "Unable to update favorite. Please try again."
      )
    }
  }

  // Rate an animation from 1 to 5
  const rateVideo = async (video, rating) => {
    if (!currentUser?.id) {
      alert("Please log in to rate animations.")
      setAccountPage("login")
      return
    }

    try {
      const response = await fetch(`${API_URL}/api/ratings`, {
        method: "POST",
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          userId: currentUser.id,
          videoId: video.id,
          rating,
        }),
      })

      if (!response.ok) {
        throw new Error("Failed to save rating.")
      }

      const ratingResponse = await fetch(
        `${API_URL}/api/ratings/${video.id}?userId=${currentUser.id}`,
        {
          headers: getAuthHeaders(),
        }
      )

      if (!ratingResponse.ok) {
        throw new Error("Failed to refresh rating.")
      }

      const updatedRating = await ratingResponse.json()

      setRatings((previous) => ({
        ...previous,
        [video.id]: updatedRating,
      }))
    } catch (err) {
      console.error("Submit rating error:", err)
      alert("Unable to save your rating. Please try again.")
    }
  }

  // Clear watch history
  const clearHistory = async () => {
    if (!currentUser?.id) return

    try {
      const response = await fetch(
        `${API_URL}/api/history/${currentUser.id}`,
        {
          method: "DELETE",
          headers: getAuthHeaders(),
        }
      )

      if (!response.ok) {
        throw new Error("Failed to clear history.")
      }

      setWatchHistory([])
      setHistoryError("")
    } catch (err) {
      console.error("Clear history error:", err)
      setHistoryError("Unable to clear watch history.")
    }
  }

  // Get categories from loaded videos
  const categories = [
    ...new Set(videos.map((video) => video.category)),
  ].sort()

  // Apply search, category, and favorites filters
  const filteredVideos = videos.filter((video) => {
    const matchesCategory =
      category === "all" || video.category === category

    const search = searchText.toLowerCase().trim()

    const matchesSearch =
      (video.title || "").toLowerCase().includes(search) ||
      (video.creator || "").toLowerCase().includes(search) ||
      (video.category || "").toLowerCase().includes(search)

    const isFavorite = favorites.some(
      (favorite) => favorite.id === video.id
    )

    const matchesFavorites = !showFavorites || isFavorite

    return matchesCategory && matchesSearch && matchesFavorites
  })

  // Sort filtered videos alphabetically by title
  const sortedVideos = [...filteredVideos].sort((a, b) => {
    const titleA = (a.title || "").trim()
    const titleB = (b.title || "").trim()

    if (sortOrder === "az") {
      return titleA.localeCompare(titleB, undefined, {
        sensitivity: "base",
      })
    }

    return titleB.localeCompare(titleA, undefined, {
      sensitivity: "base",
    })
  })

  // Pagination: calculate the number of pages and visible videos
  const totalPages = Math.ceil(
    sortedVideos.length / VIDEOS_PER_PAGE
  )

  const startIndex = (currentPage - 1) * VIDEOS_PER_PAGE
  const paginatedVideos = sortedVideos.slice(
    startIndex,
    startIndex + VIDEOS_PER_PAGE
  )

  // Account pages
  if (accountPage === "register") {
    return (
      <Register
        onSwitchToLogin={() => setAccountPage("login")}
        onBackToWebsite={() => setAccountPage(null)}
      />
    )
  }

  if (accountPage === "login") {
    return (
      <Login
        onLogin={handleLogin}
        onSwitchToRegister={() => setAccountPage("register")}
        onBackToWebsite={() => setAccountPage(null)}
      />
    )
  }

  if (accountPage === "admin" && isAdmin) {
    return (
      <AdminDashboard
        token={localStorage.getItem("token")}
        onBackToWebsite={() => setAccountPage(null)}
        onVideosUpdated={async () => {
          try {
            const response = await fetch(`${API_URL}/api/videos`)
            if (!response.ok) throw new Error("Failed to refresh videos.")
            setVideos(await response.json())
          } catch (err) {
            console.error("Refresh videos error:", err)
            setError("Unable to refresh animations.")
          }
        }}
      />
    )
  }

  return (
    <div className="website-layout">

      {/* Left-side image */}
      <aside className="side-image left-image">
        <img
          src="/Falling(A).jpg"
          alt="Falling animation artwork - left"
        />
      </aside>

      {/* Main website content */}
      <div className="app">
        <header className="header">
          <div className="header-content">
            <div className="header-top">
              <div>
                <h1>Indie Animation Discovery</h1>
                <p>
                  Discover independent animations from creators
                  around the world.
                </p>
              </div>

              <div className="account-buttons">
                {currentUser ? (
                  <>
                    <span className="welcome-message">
                      Welcome, {currentUser.username}!
                    </span>

                    {isAdmin && (
                      <button
                        type="button"
                        className="account-button"
                        onClick={() => setAccountPage("admin")}
                      >
                        Admin Dashboard
                      </button>
                    )}

                    <button
                      type="button"
                      className="account-button"
                      onClick={handleLogout}
                    >
                      Log Out
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="account-button"
                      onClick={() => setAccountPage("login")}
                    >
                      Log In
                    </button>

                    <button
                      type="button"
                      className="account-button"
                      onClick={() => setAccountPage("register")}
                    >
                      Create Account
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </header>

        <MusicPlayer pauseSignal={pauseMusicSignal} />

        <main className="main-content">
          {favoriteError && (
            <p className="favorite-error">{favoriteError}</p>
          )}

          <section className="discovery-controls">
            <h2>Discover an Animation</h2>

            <div className="controls">
              <div className="control-group">
                <label htmlFor="search">
                  Search animations
                </label>

                <input
                  id="search"
                  type="text"
                  placeholder="Search title, creator, or category..."
                  value={searchText}
                  onChange={(event) =>
                    setSearchText(event.target.value)
                  }
                />
              </div>

              <div className="control-group">
                <label htmlFor="sortOrder">
                  Sort by name
                </label>

                <select
                  id="sortOrder"
                  value={sortOrder}
                  onChange={(event) => setSortOrder(event.target.value)}
                >
                  <option value="az">Alphabetical (A–Z)</option>
                  <option value="za">Alphabetical (Z–A)</option>
                </select>
              </div>

              <div className="control-group">
                <label htmlFor="category">
                  Filter by category
                </label>

                <select
                  id="category"
                  value={category}
                  onChange={(event) =>
                    setCategory(event.target.value)
                  }
                >
                  <option value="all">All Categories</option>

                  {categories.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                className={`favorites-filter ${
                  showFavorites ? "active" : ""
                }`}
                onClick={() => {
                  setShowFavorites((previous) => !previous)
                  setShowHistory(false)
                }}
              >
                {showFavorites
                  ? "Show All Videos"
                  : "Show Favorites"}
              </button>

              <button
                type="button"
                className={`favorites-filter ${
                  showHistory ? "active" : ""
                }`}
                onClick={() => {
                  setShowHistory((previous) => !previous)
                  setShowFavorites(false)
                }}
              >
                {showHistory
                  ? "Hide Watch History"
                  : "Watch History"}
              </button>

              <button
                type="button"
                className="random-button"
                onClick={randomVideo}
              >
                Random Video
              </button>
            </div>
          </section>

          <section className="results-section">
            <div className="results-header">
              <h2>
                {showFavorites
                  ? "My Favorite Animations"
                  : "Available Animations"}
              </h2>

              <span>
                {filteredVideos.length} video
                {filteredVideos.length !== 1 ? "s" : ""}
              </span>
            </div>

            {loading ? (
              <div className="no-results">
                <p>Loading animations...</p>
              </div>
            ) : error ? (
              <div className="no-results">
                <p>{error}</p>
              </div>
            ) : filteredVideos.length === 0 ? (
              <div className="no-results">
                <p>
                  {showFavorites
                    ? currentUser
                      ? "You have no matching favorites yet. Add a video using the favorite button."
                      : "Please log in to view your favorites."
                    : "No animations match your search."}
                </p>
              </div>
            ) : (
              <>
                <div className="video-grid">
                  {paginatedVideos.map((video) => {
                    const isFavorite = favorites.some(
                      (favorite) => favorite.id === video.id
                    )

                    const videoRating = ratings[video.id]

                    return (
                      <article
                        className="video-card"
                        key={video.id}
                      >
                        <div className="video-image">
                          <img
                            src={
                              video.image && video.image.trim() !== ""
                                ? video.image.startsWith("http")
                                  ? video.image
                                  : `/images/${video.image}`
                                : `https://img.youtube.com/vi/${new URL(video.url).searchParams.get("v")}/hqdefault.jpg`
                            }
                            alt={`${video.title} thumbnail`}
                            onError={(event) => {
                              event.currentTarget.style.display = "none"
                            }}
                          />
                        </div>

                        <div className="video-info">
                          <button
                            type="button"
                            className={`favorite-button ${
                              isFavorite ? "is-favorite" : ""
                            }`}
                            onClick={() => toggleFavorite(video)}
                            aria-label={
                              isFavorite
                                ? "Remove from favorites"
                                : "Add to favorites"
                            }
                          >
                            {isFavorite
                              ? "♥ Remove Favorite"
                              : "♡ Add to Favorites"}
                          </button>

                          <div className="rating-section">
                            <p className="rating-average">
                              Average rating:{" "}
                              {videoRating?.ratingCount > 0
                                ? `${videoRating.averageRating} / 5`
                                : "Not rated yet"}

                              {videoRating?.ratingCount > 0 &&
                                ` (${videoRating.ratingCount} ratings)`}
                            </p>

                            <label htmlFor={`rating-${video.id}`}>
                              Your rating
                            </label>

                            <select
                              id={`rating-${video.id}`}
                              value={videoRating?.userRating ?? ""}
                              onChange={(event) =>
                                rateVideo(
                                  video,
                                  Number(event.target.value)
                                )
                              }
                            >
                              <option value="" disabled>
                                Select a rating
                              </option>
                              <option value="1">1 star</option>
                              <option value="2">2 stars</option>
                              <option value="3">3 stars</option>
                              <option value="4">4 stars</option>
                              <option value="5">5 stars</option>
                            </select>
                          </div>

                          <h3>{video.title}</h3>
                          <p className="creator">{video.creator}</p>

                          <span className="category">
                            {video.category}
                          </span>

                          <a
                            className="watch-button"
                            href={video.url}
                            target="_blank"
                            rel="noreferrer"
                            onClick={() => {
                              pauseSiteMusic()
                              recordWatch(video)
                            }}
                          >
                            Watch on YouTube
                          </a>
                        </div>
                      </article>
                    )
                  })}
                </div>

                {/* Pagination controls */}
                {totalPages > 1 && (
                  <nav
                    className="pagination"
                    aria-label="Video pages"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setCurrentPage((page) =>
                          Math.max(1, page - 1)
                        )
                      }
                      disabled={currentPage === 1}
                    >
                      Previous
                    </button>

                    <span aria-live="polite">
                      Page {currentPage} of {totalPages}
                    </span>

                    <button
                      type="button"
                      onClick={() =>
                        setCurrentPage((page) =>
                          Math.min(totalPages, page + 1)
                        )
                      }
                      disabled={currentPage === totalPages}
                    >
                      Next
                    </button>
                  </nav>
                )}
              </>
            )}
          </section>

          {showHistory && (
            <section className="history-section">
              <div className="results-header">
                <h2>Recently Watched</h2>

                {currentUser?.id &&
                  watchHistory.length > 0 && (
                    <button
                      type="button"
                      className="clear-history-button"
                      onClick={clearHistory}
                    >
                      Clear History
                    </button>
                  )}
              </div>

              {historyError && (
                <p className="favorite-error">
                  {historyError}
                </p>
              )}

              {!currentUser?.id ? (
                <div className="no-results">
                  Please log in to view your watch history.
                </div>
              ) : watchHistory.length === 0 ? (
                <div className="no-results">
                  You haven't watched any animations yet.
                </div>
              ) : (
                <div className="history-list">
                  {watchHistory.map((video) => (
                    <article
                      className="history-item"
                      key={video.historyId}
                    >
                      <div>
                        <h3>{video.title}</h3>
                        <p>{video.creator}</p>

                        <small>
                          Watched:{" "}
                          {new Date(
                            video.watchedAt.endsWith("Z")
                              ? video.watchedAt
                              : `${video.watchedAt.replace(" ", "T")}Z`
                          ).toLocaleString()}
                        </small>
                      </div>

                      <a
                        className="watch-button history-watch-button"
                        href={video.url}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => {
                          pauseSiteMusic()
                          recordWatch(video)
                        }}
                      >
                        Watch Again
                      </a>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}
        </main>

        <footer className="footer">
          <p>Indie Animation Discovery Application</p>
        </footer>
      </div>

      {/* Right-side image */}
      <aside className="side-image right-image">
        <img
          src="/Falling(B).jpg"
          alt="Falling animation artwork - right"
        />
      </aside>
    </div>
  )
}

export default App
