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
	// Videos table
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

	// Users table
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
  
	// Favorites table
	db.run(`
	  CREATE TABLE IF NOT EXISTS favorites (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		user_id INTEGER NOT NULL,
		video_id INTEGER NOT NULL,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,

		FOREIGN KEY (user_id) REFERENCES users(id),
		FOREIGN KEY (video_id) REFERENCES videos(id),

		UNIQUE(user_id, video_id)
	  )
	`, (error) => {
	  if (error) {
		console.error("Favorites table error:", error.message)
	  } else {
		console.log("Favorites table is ready.")
	  }
	})
	
	// One rating per user per video (Ratings)
	db.run(`
	  CREATE TABLE IF NOT EXISTS ratings (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		user_id INTEGER NOT NULL,
		video_id INTEGER NOT NULL,
		rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY (user_id) REFERENCES users(id),
		FOREIGN KEY (video_id) REFERENCES videos(id),
		UNIQUE(user_id, video_id)
	  )
	`, (error) => {
	  if (error) {
		console.error("Ratings table error:", error.message)
	  } else {
		console.log("Ratings table is ready.")
	  }
	})

	// Times a user watches a video (History)
	db.run(`
	  CREATE TABLE IF NOT EXISTS watch_history (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		user_id INTEGER NOT NULL,
		video_id INTEGER NOT NULL,
		watched_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY (user_id) REFERENCES users(id),
		FOREIGN KEY (video_id) REFERENCES videos(id)
	  )
	`, (error) => {
	  if (error) {
		console.error("Watch history table error:", error.message)
	  } else {
		console.log("Watch history table is ready.")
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

// Getting a User's favorite videos 
app.get("/api/favorites/:userId", (req, res) => {
  const userId = Number(req.params.userId)

  if (!Number.isInteger(userId) || userId <= 0) {
    return res.status(400).json({
      error: "Invalid user ID."
    })
  }

  const sql = `
    SELECT videos.*
    FROM favorites
    JOIN videos ON favorites.video_id = videos.id
    WHERE favorites.user_id = ?
    ORDER BY favorites.created_at DESC
  `

  db.all(sql, [userId], (error, rows) => {
    if (error) {
      console.error("Get favorites error:", error.message)
      return res.status(500).json({
        error: "Failed to retrieve favorites."
      })
    }

    res.json(rows)
  })
})

// Get a video's average rating and the current user's rating (Rating)
app.get("/api/ratings/:videoId", (req, res) => {
  const videoId = Number(req.params.videoId)
  const userId = req.query.userId
    ? Number(req.query.userId)
    : null

  if (!Number.isInteger(videoId) || videoId <= 0) {
    return res.status(400).json({ error: "Invalid video ID." })
  }

  const sql = `
    SELECT
      ROUND(AVG(rating), 1) AS averageRating,
      COUNT(*) AS ratingCount
    FROM ratings
    WHERE video_id = ?
  `

  db.get(sql, [videoId], (error, summary) => {
    if (error) {
      console.error("Get rating error:", error.message)
      return res.status(500).json({ error: "Failed to get ratings." })
    }

    if (!userId) {
      return res.json({
        averageRating: summary.averageRating || 0,
        ratingCount: summary.ratingCount || 0,
        userRating: null,
      })
    }

    db.get(
      `SELECT rating FROM ratings WHERE video_id = ? AND user_id = ?`,
      [videoId, userId],
      (ratingError, row) => {
        if (ratingError) {
          return res.status(500).json({
            error: "Failed to get your rating.",
          })
        }

        res.json({
          averageRating: summary.averageRating || 0,
          ratingCount: summary.ratingCount || 0,
          userRating: row ? row.rating : null,
        })
      }
    )
  })
})

// Add or update a user's rating (Rating)
app.post("/api/ratings", (req, res) => {
  const { userId, videoId, rating } = req.body

  if (
    !Number.isInteger(userId) ||
    userId <= 0 ||
    !Number.isInteger(videoId) ||
    videoId <= 0 ||
    !Number.isInteger(rating) ||
    rating < 1 ||
    rating > 5
  ) {
    return res.status(400).json({
      error: "A valid user ID, video ID, and rating from 1 to 5 are required.",
    })
  }

  const sql = `
    INSERT INTO ratings (user_id, video_id, rating)
    VALUES (?, ?, ?)
    ON CONFLICT(user_id, video_id)
    DO UPDATE SET
      rating = excluded.rating,
      created_at = CURRENT_TIMESTAMP
  `

  db.run(sql, [userId, videoId, rating], (error) => {
    if (error) {
      console.error("Save rating error:", error.message)
      return res.status(500).json({ error: "Failed to save rating." })
    }

    res.json({ message: "Rating saved." })
  })
})

// Get a user's most recent watch history
app.get("/api/history/:userId", (req, res) => {
  const userId = Number(req.params.userId)

  if (!Number.isInteger(userId) || userId <= 0) {
    return res.status(400).json({ error: "Invalid user ID." })
  }

  const sql = `
    SELECT
      watch_history.id AS historyId,
      watch_history.watched_at AS watchedAt,
      videos.*
    FROM watch_history
    JOIN videos ON videos.id = watch_history.video_id
    WHERE watch_history.user_id = ?
    ORDER BY watch_history.id DESC
    LIMIT 50
  `

  db.all(sql, [userId], (error, rows) => {
    if (error) {
      console.error("Get history error:", error.message)
      return res.status(500).json({
        error: "Failed to retrieve watch history.",
      })
    }

    res.json(rows)
  })
})

// Record that a user opened a video
app.post("/api/history", (req, res) => {
  const { userId, videoId } = req.body

  if (
    !Number.isInteger(userId) ||
    userId <= 0 ||
    !Number.isInteger(videoId) ||
    videoId <= 0
  ) {
    return res.status(400).json({
      error: "Valid user ID and video ID are required.",
    })
  }

  db.run(
    `INSERT INTO watch_history (user_id, video_id) VALUES (?, ?)`,
    [userId, videoId],
    function (error) {
      if (error) {
        console.error("Record history error:", error.message)
        return res.status(500).json({
          error: "Failed to record watch history.",
        })
      }

      res.json({ message: "Watch history recorded." })
    }
  )
})

// Clear a user's watch history
app.delete("/api/history/:userId", (req, res) => {
  const userId = Number(req.params.userId)

  if (!Number.isInteger(userId) || userId <= 0) {
    return res.status(400).json({ error: "Invalid user ID." })
  }

  db.run(
    `DELETE FROM watch_history WHERE user_id = ?`,
    [userId],
    function (error) {
      if (error) {
        console.error("Clear history error:", error.message)
        return res.status(500).json({
          error: "Failed to clear watch history.",
        })
      }

      res.json({ message: "Watch history cleared." })
    }
  )
})

// Adding a video to favorites 
app.post("/api/favorites", (req, res) => {
  const { userId, videoId } = req.body

  if (
    !Number.isInteger(userId) ||
    userId <= 0 ||
    !Number.isInteger(videoId) ||
    videoId <= 0
  ) {
    return res.status(400).json({
      error: "Valid user ID and video ID are required."
    })
  }

  const sql = `
    INSERT INTO favorites (user_id, video_id)
    VALUES (?, ?)
    ON CONFLICT(user_id, video_id) DO NOTHING
  `

  db.run(sql, [userId, videoId], function (error) {
    if (error) {
      console.error("Add favorite error:", error.message)
      return res.status(500).json({
        error: "Failed to add favorite."
      })
    }

    res.json({
      message: "Favorite saved."
    })
  })
})

// Removing a video from favorites 
app.delete(
  "/api/favorites/:userId/:videoId",
  (req, res) => {
    const userId = Number(req.params.userId)
    const videoId = Number(req.params.videoId)

    if (
      !Number.isInteger(userId) ||
      userId <= 0 ||
      !Number.isInteger(videoId) ||
      videoId <= 0
    ) {
      return res.status(400).json({
        error: "Invalid user ID or video ID."
      })
    }

    db.run(
      `DELETE FROM favorites
       WHERE user_id = ? AND video_id = ?`,
      [userId, videoId],
      function (error) {
        if (error) {
          console.error("Remove favorite error:", error.message)
          return res.status(500).json({
            error: "Failed to remove favorite."
          })
        }

        res.json({
          message: "Favorite removed."
        })
      }
    )
  }
)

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
