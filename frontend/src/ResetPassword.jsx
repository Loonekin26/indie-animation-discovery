import { useState } from "react"

function ResetPassword() {
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [message, setMessage] = useState("")
  const [isSuccess, setIsSuccess] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const token = new URLSearchParams(window.location.search).get("resetToken") || ""

  const handleSubmit = async (event) => {
    event.preventDefault()
    setMessage("")

    if (!token) {
      setMessage("This password-reset link is missing its token. Request a new link.")
      return
    }
    if (newPassword.length < 8) {
      setMessage("Your new password must be at least 8 characters long.")
      return
    }
    if (newPassword !== confirmPassword) {
      setMessage("The passwords do not match.")
      return
    }

    setIsSubmitting(true)
    try {
      const response = await fetch("http://localhost:5000/api/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword })
      })
      const data = await response.json()
      if (!response.ok) {
        setMessage(data.error || "Could not reset your password.")
        return
      }

      setIsSuccess(true)
      setMessage(data.message || "Password reset successfully.")
      window.history.replaceState({}, document.title, window.location.pathname)
    } catch {
      setMessage("Unable to connect to the server.")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="account-page">
      <div className="account-card">
        <h2>Reset Password</h2>
        {isSuccess ? (
          <>
            <p className="account-message success-message" role="status">{message}</p>
            <p className="account-help-text">Your password has been changed. Return to the login screen and sign in using your new password.</p>
            <button type="button" onClick={() => { window.location.href = "/?account=login" }}>
              Return to Website
            </button>
          </>
        ) : (
          <>
            <p className="account-help-text">Choose a new password. It must be at least 8 characters long.</p>
            <form onSubmit={handleSubmit}>
              <label htmlFor="new-password">New Password</label>
              <input
                id="new-password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                maxLength={128}
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                required
              />
              <label htmlFor="confirm-password">Confirm New Password</label>
              <input
                id="confirm-password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                maxLength={128}
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                required
              />
              <button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Resetting..." : "Reset Password"}
              </button>
            </form>
            {message && <p className="account-message" role="alert">{message}</p>}
          </>
        )}
      </div>
    </div>
  )
}

export default ResetPassword
