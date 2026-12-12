//Login.jsx

import { useState } from "react"

function Login({ onLogin, onSwitchToRegister, onBackToWebsite }) {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [message, setMessage] = useState("")

  const handleLogin = async (event) => {
    event.preventDefault()

    setMessage("")

    try {
      const response = await fetch(
        "http://localhost:5000/api/login",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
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
      
	  localStorage.setItem("token", data.token)
	  localStorage.setItem("user", JSON.stringify(data.user))
	  
      onLogin(data.user)
    } catch (error) {
      setMessage(
        "Unable to connect to the server."
      )
    }
  }

  return (
    <div className="account-page">
      <div className="account-card">
        <h2>Log In</h2>

        <form onSubmit={handleLogin}>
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
          />

          <button type="submit">
            Log In
          </button>
        </form>

        {message && (
          <p className="account-message">
            {message}
          </p>
        )}

        <button
          className="switch-button"
          onClick={onSwitchToRegister}
        >
          Don't have an account? Register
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

export default Login
