import { useState } from "react"

function Register({ onSwitchToLogin, onBackToWebsite }) {
  const [username, setUsername] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [message, setMessage] = useState("")

  const handleRegister = async (event) => {
    event.preventDefault()

    setMessage("")

    try {
      const response = await fetch(
        "http://localhost:5000/api/register",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            username,
            email,
            password
          })
        }
      )

      const data = await response.json()

      if (!response.ok) {
        setMessage(data.error)
        return
      }

      setMessage("Account created! You can now log in.")

      setUsername("")
      setEmail("")
      setPassword("")
    } catch (error) {
      setMessage(
        "Unable to connect to the server."
      )
    }
  }

  return (
    <div className="account-page">
      <div className="account-card">
        <h2>Create an Account</h2>

        <form onSubmit={handleRegister}>
          <label>
            Username
          </label>

          <input
            type="text"
            value={username}
            onChange={(event) =>
              setUsername(event.target.value)
            }
            required
          />

          <label>
            Email
          </label>

          <input
            type="email"
            value={email}
            onChange={(event) =>
              setEmail(event.target.value)
            }
            required
          />

          <label>
            Password
          </label>

          <input
            type="password"
            value={password}
            onChange={(event) =>
              setPassword(event.target.value)
            }
            required
            minLength="6"
          />

          <button type="submit">
            Create Account
          </button>
        </form>

        {message && (
          <p className="account-message">
            {message}
          </p>
        )}

        <button
          className="switch-button"
          onClick={onSwitchToLogin}
        >
          Already have an account? Log in
        </button>
		<button
		  type="button"
		  className="switch-button"
		  onClick={onBackToWebsite}
		>
		  ← Back to Website
		</button>
      </div>
    </div>
  )
}

export default Register