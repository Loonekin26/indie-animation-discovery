import { useEffect, useMemo, useState } from "react"
import "./AdminDashboard.css"

const API_URL = "http://localhost:5000"

const emptyForm = {
  title: "",
  creator: "",
  category: "",
  url: "",
  image: "",
}

function AdminDashboard({ token, onBackToWebsite, onVideosUpdated }) {
  const [videos, setVideos] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [checkingLinks, setCheckingLinks] = useState(false)
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")
  const [linkResults, setLinkResults] = useState(null)

  const authHeaders = useMemo(
    () => ({ Authorization: `Bearer ${token}` }),
    [token]
  )

  const loadVideos = async () => {
    const response = await fetch(`${API_URL}/api/videos`)

    if (!response.ok) {
      throw new Error("Unable to load animations.")
    }

    setVideos(await response.json())
  }

  useEffect(() => {
    let cancelled = false

    const initialize = async () => {
      try {
        const check = await fetch(`${API_URL}/api/admin/check`, {
          headers: authHeaders,
        })

        if (check.status === 401 || check.status === 403) {
          throw new Error(
            "Administrator access was denied. Log in with an administrator account."
          )
        }

        if (!check.ok) {
          throw new Error("Could not verify administrator access.")
        }

        const status = await check.json()

        if (!status.isAdmin) {
          throw new Error(
            "This account does not have administrator privileges."
          )
        }

        const response = await fetch(`${API_URL}/api/videos`)

        if (!response.ok) {
          throw new Error("Unable to load animations.")
        }

        const data = await response.json()

        if (!cancelled) {
          setVideos(data)
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Unable to open the dashboard.")
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    if (!token) {
      setError("Your login token is missing. Log out and sign in again.")
      setLoading(false)
    } else {
      initialize()
    }

    return () => {
      cancelled = true
    }
  }, [authHeaders, token])

  const updateField = (event) => {
    setForm((old) => ({
      ...old,
      [event.target.name]: event.target.value,
    }))
  }

  const resetForm = () => {
    setForm(emptyForm)
    setEditingId(null)
    setMessage("")
    setError("")
  }

  const editVideo = (video) => {
    setEditingId(video.id)

    setForm({
      title: video.title || "",
      creator: video.creator || "",
      category: video.category || "",
      url: video.url || "",
      image: video.image || "",
    })

    setMessage("")
    setError("")
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  const submitVideo = async (event) => {
    event.preventDefault()

    setSaving(true)
    setMessage("")
    setError("")

    const endpoint = editingId
      ? `${API_URL}/api/admin/videos/${editingId}`
      : `${API_URL}/api/admin/videos`

    try {
      const response = await fetch(endpoint, {
        method: editingId ? "PUT" : "POST",
        headers: {
          ...authHeaders,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(form),
      })

      const data = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(
          data.error || data.message || "Could not save animation."
        )
      }

      const wasEditing = Boolean(editingId)

      resetForm()

      setMessage(
        wasEditing
          ? "Animation updated successfully."
          : "Animation added successfully."
      )

      await loadVideos()
      await onVideosUpdated?.()
    } catch (err) {
      setError(err.message || "Unable to save animation.")
    } finally {
      setSaving(false)
    }
  }

  const deleteVideo = async (video) => {
    const confirmed = window.confirm(
      `Delete "${video.title}" from the collection? This cannot be undone.`
    )

    if (!confirmed) return

    setMessage("")
    setError("")

    try {
      const response = await fetch(
        `${API_URL}/api/admin/videos/${video.id}`,
        {
          method: "DELETE",
          headers: authHeaders,
        }
      )

      const data = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(
          data.error || data.message || "Could not delete animation."
        )
      }

      if (editingId === video.id) {
        resetForm()
      }

      setMessage("Animation deleted successfully.")

      await loadVideos()
      await onVideosUpdated?.()
    } catch (err) {
      setError(err.message || "Unable to delete animation.")
    }
  }

  const checkLinks = async () => {
    setCheckingLinks(true)
    setMessage("")
    setError("")
    setLinkResults(null)

    try {
      const response = await fetch(
        `${API_URL}/api/admin/check-links`,
        {
          method: "POST",
          headers: {
            ...authHeaders,
            "Content-Type": "application/json",
          },
        }
      )

      const data = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(
          data.error || data.message || "Link check failed."
        )
      }

      setLinkResults(data)
      setMessage("YouTube link check completed.")
    } catch (err) {
      setError(err.message || "Unable to check YouTube links.")
    } finally {
      setCheckingLinks(false)
    }
  }

  return (
    <div className="admin-page">
      <header className="admin-header">
        <div>
          <p className="admin-eyebrow">
            Indie Animation Discovery
          </p>

          <h1>Administrator Dashboard</h1>

          <p>
            Manage animations and check saved YouTube links.
          </p>
        </div>

        <button
          type="button"
          className="admin-secondary-button"
          onClick={onBackToWebsite}
        >
          Return to Website
        </button>
      </header>

      <main className="admin-main">
        {message && (
          <p className="admin-message" role="status">
            {message}
          </p>
        )}

        {error && (
          <p className="admin-error" role="alert">
            {error}
          </p>
        )}

        <section className="admin-panel">
          <h2>
            {editingId ? "Edit Animation" : "Add Animation"}
          </h2>

          <p className="admin-help">
            Use an image filename from the images folder or provide
            a full image URL.
          </p>

          <form className="admin-form" onSubmit={submitVideo}>
            <label>
              Animation title
              <input
                name="title"
                value={form.title}
                onChange={updateField}
                required
              />
            </label>

            <label>
              Creator
              <input
                name="creator"
                value={form.creator}
                onChange={updateField}
                required
              />
            </label>

            <label>
              Category
              <input
                name="category"
                value={form.category}
                onChange={updateField}
                required
              />
            </label>

            <label className="admin-full-width">
              YouTube URL
              <input
                name="url"
                type="url"
                value={form.url}
                onChange={updateField}
                placeholder="https://www.youtube.com/watch?v=..."
                required
              />
            </label>

            <label className="admin-full-width">
              Thumbnail filename or image URL
              <input
                name="image"
                value={form.image}
                onChange={updateField}
                placeholder="Example.jpg or https://..."
              />
            </label>

            <div className="admin-form-actions admin-full-width">
              <button
                className="admin-primary-button"
                type="submit"
                disabled={saving}
              >
                {saving
                  ? "Saving..."
                  : editingId
                    ? "Save Changes"
                    : "Add Animation"}
              </button>

              {editingId && (
                <button
                  className="admin-secondary-button"
                  type="button"
                  onClick={resetForm}
                >
                  Cancel Edit
                </button>
              )}
            </div>
          </form>
        </section>

        <section className="admin-panel">
          <div className="admin-section-heading">
            <div>
              <h2>Animation Collection</h2>

              <p>
                {videos.length} animation
                {videos.length === 1 ? "" : "s"} in the database
              </p>
            </div>

            <button
              type="button"
              className="admin-secondary-button"
              onClick={checkLinks}
              disabled={
                checkingLinks || loading || videos.length === 0
              }
            >
              {checkingLinks
                ? "Checking Links..."
                : "Check YouTube Links"}
            </button>
          </div>

          {loading ? (
            <p>Loading animations...</p>
          ) : videos.length === 0 ? (
            <p>No animations found.</p>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Creator</th>
                    <th>Category</th>
                    <th>Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {videos.map((video) => (
                    <tr key={video.id}>
                      <td>{video.title}</td>
                      <td>{video.creator}</td>
                      <td>{video.category}</td>

                      <td>
                        <div className="admin-row-actions">
                          <button
                            type="button"
                            className="admin-edit-button"
                            onClick={() => editVideo(video)}
                          >
                            Edit
                          </button>

                          <button
                            type="button"
                            className="admin-delete-button"
                            onClick={() => deleteVideo(video)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {linkResults && (
          <section className="admin-panel">
            <h2>Link Check Results</h2>

            <pre className="admin-results">
              {JSON.stringify(linkResults, null, 2)}
            </pre>
          </section>
        )}
      </main>
    </div>
  )
}

export default AdminDashboard