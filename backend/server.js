const express = require("express")
const cors = require("cors")
const sqlite3 = require("sqlite3").verbose()

const app = express()
const PORT = 5000

app.use(cors())
app.use(express.json())

const db = new sqlite3.Database("./videos.db", (error) => {
  if (error) {
    console.error("Database connection failed:", error.message)
  } else {
    console.log("Connected to SQLite database.")
  }
})

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS videos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      creator TEXT NOT NULL,
      category TEXT NOT NULL,
      url TEXT NOT NULL,
	  image TEXT NOT NULL
    )
  `)

  db.get(
    "SELECT COUNT(*) AS count FROM videos",
    [],
    (error, row) => {
      if (error) {
        console.error(error.message)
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
            "Lakadaisy",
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
            "HELLUVA BOSS - Loo Loo Land // S1: Episode 2)",
	        "VivziePop", 
			"comedy",
			"https://www.youtube.com/watch?v=kpnwRg268FQ",
			"Helluva_Boss_S1E2.jpg"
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

app.get("/", (req, res) => {
  res.json({
    message: "Indie Animation Discovery API is running."
  })
})

app.get("/api/videos", (req, res) => {
  db.all(
    "SELECT * FROM videos ORDER BY id",
    [],
    (error, rows) => {
      if (error) {
        res.status(500).json({
          error: error.message
        })
        return
      }

      res.json(rows)
    }
  )
})

app.listen(PORT, () => {
  console.log(
    `Backend server running at http://localhost:${PORT}`
  )
})