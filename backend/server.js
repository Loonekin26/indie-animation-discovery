const express = require("express")
const cors = require("cors")
const sqlite3 = require("sqlite3").verbose()
const bcrypt = require("bcryptjs")
const jwt = require("jsonwebtoken")

const app = express()
const PORT = 5000
const JWT_SECRET = process.env.JWT_SECRET || "indie-animation-development-secret"

app.use(cors())
app.use(express.json())

function authenticateToken(req, res, next) {
  const authorization = req.headers.authorization || ""
  const [scheme, token] = authorization.split(" ")
  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ error: "Authentication required." })
  }

  jwt.verify(token, JWT_SECRET, (error, payload) => {
    if (error) return res.status(401).json({ error: "Invalid or expired token." })
    req.user = payload
    next()
  })
}

// Connect to SQLite database
const db = new sqlite3.Database("./videos.db", (error) => {
  if (error) {
    console.error("Database connection failed:", error.message)
  } else {
    console.log("Connected to SQLite database.")
  }
})

db.serialize(() => {

  // Create videos table
  db.run(`
    CREATE TABLE IF NOT EXISTS videos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      creator TEXT NOT NULL,
      category TEXT NOT NULL,
      url TEXT NOT NULL,
      image TEXT NOT NULL
    )
  `, (error) => {
    if (error) {
      console.error("Error creating videos table:", error.message)
    } else {
      console.log("Videos table is ready.")
    }
  })

  // Create users table
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      password TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `, (error) => {
    if (error) {
      console.error("Error creating users table:", error.message)
    } else {
      console.log("Users table is ready.")
    }
  })

  // Check whether videos already exist
  db.get(
    "SELECT COUNT(*) AS count FROM videos",
    [],
    (error, row) => {

      if (error) {
        console.error(
          "Error checking videos table:",
          error.message
        )
        return
      }

      if (row.count === 0) {

        const videos = [
          [
            "HELLUVA BOSS - MISSION: ZERO",
            "VivziePop",
            "comedy",
            "https://www.youtube.com/watch?v=Pu12or7uOHE",
            "Helluva_Boss_Mission_Zero.jpg"
          ],
          [
            "The Backwater Gospel",
            "Bo Mathorne",
            "horror",
            "https://www.youtube.com/watch?v=vVkDrIacHJM",
            "The_Backwater_Gospel.jpg"
          ],
          [
            "LACKADAISY (Pilot)",
            "Lackadaisy",
            "action",
            "https://www.youtube.com/watch?v=vffu6FG4YP4",
            "Lackadaisy.jpg"
          ],
          [
            "Blockhead - 'The Music Scene' (Official Video)",
            "Ninja Tune",
            "music",
            "https://www.youtube.com/watch?v=NhheiPTdZCw",
            "The_Music_Scene.jpg"
          ],
          [
            "DOUBLE KING",
            "Felix Colgrave",
            "fantasy",
            "https://www.youtube.com/watch?v=w_MSFkZHNi4",
            "DOUBLE_KING.jpg"
          ],
          [
            "Starters - Typomaniac (FULL)",
            "Movieunleashers",
            "drama",
            "https://www.youtube.com/watch?v=AXCI_bNXKig",
            "Starters_Typomaniac.jpg"
          ],
          [
            "HELLUVA BOSS - Murder Family // S1: Episode 1",
            "VivziePop",
            "comedy",
            "https://www.youtube.com/watch?v=el_PChGfJN8",
            "Helluva_Boss_S1E1.jpg"
          ],
          [
            "HELLUVA BOSS - Loo Loo Land // S1: Episode 2",
            "VivziePop",
            "comedy",
            "https://www.youtube.com/watch?v=kpnwRg268FQ",
            "Helluva_Boss_S1E2.jpg"
          ],
          [
            "High Fidelity (1984)",
            "VintageCG",
            "experimental",
            "https://www.youtube.com/watch?v=WFoRJ5w2eEM",
            "High_Fidelity_1984.jpg"
          ]
        ]

        const statement = db.prepare(`
          INSERT INTO videos
          (title, creator, category, url, image)
          VALUES (?, ?, ?, ?, ?)
        `)

        videos.forEach((video) => {
          statement.run(video)
        })

        statement.finalize()

        console.log("Video data inserted into database.")

      } else {
        console.log("Video data already exists.")
      }
    }
  )
})

// Home route
app.get("/", (req, res) => {
  res.json({
    message: "Indie Animation Discovery API is running."
  })
})

// Get all videos
app.get("/api/videos", (req, res) => {

  db.all(
    "SELECT * FROM videos ORDER BY id",
    [],
    (error, rows) => {

      if (error) {
        return res.status(500).json({
          error: error.message
        })
      }

      res.json(rows)
    }
  )
})

// Register a new account
app.post("/api/register", async (req, res) => {
	const {
		username,
		email,
		password
	} = req.body

	if (!username || !email || !password) {
		return res.status(400).json({
			error: "Username, email, and password are required."
		})
	}

	if (password.length < 6) {
		return res.status(400).json({
			error: "Password must be at least 6 characters."
		})
	}

	try {
		const hashedPassword = await bcrypt.hash(password, 10)
		db.run(
			`
			INSERT INTO users
			(username, email, password)
			VALUES (?, ?, ?)
			`,
			[
			username,
			email,
			hashedPassword
			],
			function (error) {

			if (error) {

			  if (error.message.includes("UNIQUE")) {
				return res.status(409).json({
				  error: "Username or email already exists."
				})
			  }

			  return res.status(500).json({
				error: error.message
			  })
			}
				res.status(201).json({
					  message: "Account created successfully.",
					  user: {
						id: this.lastID,
						username: username,
						email: email
					  }
				})
			}
		)
	} catch (error) {

	res.status(500).json({
	error: "Unable to create account."
	})
	}
})

// Login
app.post("/api/login", (req, res) => {
  const {
    email,
    password
  } = req.body

  if (!email || !password) {
    return res.status(400).json({
      error: "Email and password are required."
    })
  }

  db.get(
    `
    SELECT *
    FROM users
    WHERE email = ?
    `,
    [email],
    async (error, user) => {

      if (error) {
        return res.status(500).json({
          error: "Database error."
        })
      }

      if (!user) {
        return res.status(401).json({
          error: "Invalid email or password."
        })
      }

      let passwordMatches
      try {
        passwordMatches = await bcrypt.compare(password, user.password)
      } catch (compareError) {
        return res.status(500).json({ error: "Unable to verify credentials." })
      }

      if (!passwordMatches) {
        return res.status(401).json({
          error: "Invalid email or password."
        })
      }

      // Create login token
      const token = jwt.sign(
        {
          id: user.id,
          username: user.username,
          email: user.email
        },
        JWT_SECRET,
        {
          expiresIn: "2h"
        }
      )

      // Send token and user information
      res.json({
        message: "Login successful.",
        token: token,
        user: {
          id: user.id,
          username: user.username,
          email: user.email
        }
      })
    }
  )
})

// Get users (for development/testing)
app.get("/api/users", (req, res) => {
  db.all(
    `
    SELECT
      id,
      username,
      email,
      created_at
    FROM users
    `,
    [],
    (error, rows) => {

      if (error) {
        return res.status(500).json({
          error: error.message
        })
      }

      res.json(rows)
    }
  )
})

// Start server
app.listen(PORT, () => {
  console.log(
    `Backend server running at http://localhost:${PORT}`
  )
})

// Validate a saved login token and return the current account.
app.get("/api/me", authenticateToken, (req, res) => {
  db.get(
    "SELECT id, username, email FROM users WHERE id = ?",
    [req.user.id],
    (error, user) => {
      if (error) return res.status(500).json({ error: "Database error." })
      if (!user) return res.status(401).json({ error: "Account no longer exists." })
      res.json({ user })
    }
  )
})
