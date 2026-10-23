import { useState } from "react"

function Login({ onLogin, onSwitchToRegister }) {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [message, setMessage] = useState("")
  const [view, setView] = useState("login")
  const [resetEmail, setResetEmail] = useState("")
  const [resetLoading, setResetLoading] = useState(false)

  const handleLogin = async (event) => {
    event.preventDefault()
    setMessage("")

    try {
      const response = await fetch("http://localhost:5000/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password })
      })
      const data = await response.json()

      if (!response.ok) {
        setMessage(data.error || "Unable to log in.")
        return
      }

      localStorage.setItem("token", data.token)
      localStorage.setItem("user", JSON.stringify(data.user))
      onLogin(data.user)
    } catch {
      setMessage("Unable to connect to the server.")
    }
  }

  const handleForgotPassword = async (event) => {
    event.preventDefault()
    setMessage("")
    setResetLoading(true)

    try {
      const response = await fetch("http://localhost:5000/api/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: resetEmail })
      })
      const data = await response.json()
      setMessage(data.message || data.error || "If an account with that email exists, password-reset instructions will be sent.")
    } catch {
      setMessage("Unable to connect to the server.")
    } finally {
      setResetLoading(false)
    }
  }

  return (
    <div className="account-page">
      <div className="account-card">
        {view === "login" ? (
          <>
            <h2>Log In</h2>
            <form onSubmit={handleLogin}>
              <label htmlFor="login-email">Email</label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />

              <label htmlFor="login-password">Password</label>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />

              <button type="submit">Log In</button>
            </form>

            <button
              type="button"
              className="forgot-password-button"
              onClick={() => {
                setResetEmail(email)
                setMessage("")
                setView("forgot")
              }}
            >
              Forgot Password?
            </button>
          </>
        ) : (
          <>
            <h2>Forgot Password</h2>
            <p className="account-help-text">
              Enter the email address associated with your account. If it exists, you will receive password-reset instructions.
            </p>
            <form onSubmit={handleForgotPassword}>
              <label htmlFor="forgot-email">Email</label>
              <input
                id="forgot-email"
                type="email"
                autoComplete="email"
                value={resetEmail}
                onChange={(event) => setResetEmail(event.target.value)}
                required
              />
              <button type="submit" disabled={resetLoading}>
                {resetLoading ? "Sending..." : "Send Reset Instructions"}
              </button>
            </form>
            <button
              type="button"
              className="switch-button"
              onClick={() => {
                setMessage("")
                setView("login")
              }}
            >
              Back to Log In
            </button>
          </>
        )}

        {message && <p className="account-message" role="status">{message}</p>}

        {view === "login" && (
          <button type="button" className="switch-button" onClick={onSwitchToRegister}>
            Don't have an account? Register
          </button>
        )}
      </div>
    </div>
  )
}

export default Login
