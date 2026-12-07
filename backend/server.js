//server.js
const express = require("express");
const cors = require("cors");
const sqlite3 = require("sqlite3").verbose();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const path = require("path");

const app = express();
const PORT = 5000;

// Development configuration.
// Move JWT_SECRET to an environment variable before deployment.
const JWT_SECRET =
    process.env.JWT_SECRET || "change-this-development-secret";

app.use(cors());
app.use(express.json());

// Always use the database located in this backend folder.
const db = new sqlite3.Database(
    path.join(__dirname, "videos.db"),
    (error) => {
        if (error) {
            console.error("Database connection error:", error.message);
        } else {
            console.log("Connected to the SQLite database.");
        }
    }
);

// --------------------------------------------------
// DATABASE TABLES
// --------------------------------------------------

db.serialize(() => {
    db.run(`
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL UNIQUE,
            email TEXT NOT NULL UNIQUE,
            password TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS videos (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            creator TEXT NOT NULL,
            category TEXT NOT NULL,
            url TEXT NOT NULL,
            image TEXT
        )
    `);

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
    `);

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
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS watch_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            video_id INTEGER NOT NULL,
            watched_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id),
            FOREIGN KEY (video_id) REFERENCES videos(id)
        )
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS administrators (
            user_id INTEGER PRIMARY KEY,
            FOREIGN KEY (user_id) REFERENCES users(id)
        )
    `);

    console.log("Database tables are ready.");
});

// --------------------------------------------------
// HELPER FUNCTIONS
// --------------------------------------------------

function isValidUserId(userId) {
    return Number.isInteger(Number(userId)) && Number(userId) > 0;
}

function isValidYouTubeUrl(value) {
    try {
        const parsed = new URL(value);

        if (parsed.protocol !== "https:") {
            return false;
        }

        const hostname = parsed.hostname.toLowerCase();

        return (
            hostname === "youtube.com" ||
            hostname.endsWith(".youtube.com") ||
            hostname === "youtu.be" ||
            hostname.endsWith(".youtu.be")
        );
    } catch {
        return false;
    }
}

// Verify the bearer token created during login.
function authenticateToken(req, res, next) {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.startsWith("Bearer ")
        ? authHeader.slice(7)
        : null;

    if (!token) {
        return res.status(401).json({
            error: "Access token required."
        });
    }

    jwt.verify(token, JWT_SECRET, (error, decoded) => {
        if (error) {
            return res.status(403).json({
                error: "Invalid or expired access token."
            });
        }

        req.user = decoded;
        next();
    });
}

// Verify administrator membership using the identity
// contained in the verified JWT.
function requireAdmin(req, res, next) {
    const userId = Number(req.user && req.user.id);

    if (!isValidUserId(userId)) {
        return res.status(403).json({
            error: "Administrator access required."
        });
    }

    db.get(
        "SELECT user_id FROM administrators WHERE user_id = ?",
        [userId],
        (error, row) => {
            if (error) {
                console.error(
                    "Administrator check error:",
                    error.message
                );

                return res.status(500).json({
                    error: "Could not verify administrator access."
                });
            }

            if (!row) {
                return res.status(403).json({
                    error: "Administrator access required."
                });
            }

            next();
        }
    );
}

// Ensure users can only access their own personal data.
function requireSameUser(req, res, next) {
    const requestedUserId = Number(
        req.params.userId ||
        req.body.userId ||
        req.query.userId
    );

    const authenticatedUserId = Number(req.user.id);

    if (
        !isValidUserId(requestedUserId) ||
        requestedUserId !== authenticatedUserId
    ) {
        return res.status(403).json({
            error: "You can only access your own personal data."
        });
    }

    next();
}

// --------------------------------------------------
// HOME
// --------------------------------------------------

app.get("/", (req, res) => {
    res.send("Indie Animation Discovery API is running.");
});

// --------------------------------------------------
// VIDEOS
// --------------------------------------------------

// Get every video.
// Ascending IDs keep the original nine videos on page 1
// and the TADC episodes on page 2 when there are 18 videos.
app.get("/api/videos", (req, res) => {
    db.all(
        "SELECT * FROM videos ORDER BY id ASC",
        [],
        (error, rows) => {
            if (error) {
                console.error("Get videos error:", error.message);

                return res.status(500).json({
                    error: "Could not load videos."
                });
            }

            res.json(rows);
        }
    );
});

// --------------------------------------------------
// USER REGISTRATION AND LOGIN
// --------------------------------------------------

app.post("/api/register", async (req, res) => {
    const { username, email, password } = req.body;

    if (!username || !email || !password) {
        return res.status(400).json({
            error: "Username, email, and password are required."
        });
    }

    try {
        const hashedPassword = await bcrypt.hash(password, 10);

        db.run(
            `INSERT INTO users (username, email, password)
             VALUES (?, ?, ?)`,
            [
                username.trim(),
                email.trim().toLowerCase(),
                hashedPassword
            ],
            function (error) {
                if (error) {
                    if (error.message.includes("UNIQUE")) {
                        return res.status(409).json({
                            error:
                                "That username or email is already registered."
                        });
                    }

                    console.error("Registration error:", error.message);

                    return res.status(500).json({
                        error: "Could not create the account."
                    });
                }

                res.status(201).json({
                    message: "Account created successfully.",
                    user: {
                        id: this.lastID,
                        username: username.trim(),
                        email: email.trim().toLowerCase()
                    }
                });
            }
        );
    } catch (error) {
        console.error("Password hashing error:", error.message);

        res.status(500).json({
            error: "Could not create the account."
        });
    }
});

app.post("/api/login", (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({
            error: "Email and password are required."
        });
    }

    db.get(
        "SELECT * FROM users WHERE email = ?",
        [email.trim().toLowerCase()],
        async (error, user) => {
            if (error) {
                console.error("Login database error:", error.message);

                return res.status(500).json({
                    error: "Login failed."
                });
            }

            if (!user) {
                return res.status(401).json({
                    error: "Invalid email or password."
                });
            }

            try {
                const passwordMatches = await bcrypt.compare(
                    password,
                    user.password
                );

                if (!passwordMatches) {
                    return res.status(401).json({
                        error: "Invalid email or password."
                    });
                }

                const token = jwt.sign(
                    {
                        id: user.id,
                        username: user.username
                    },
                    JWT_SECRET,
                    {
                        expiresIn: "2h"
                    }
                );

                res.json({
                    message: "Login successful.",
                    token,
                    user: {
                        id: user.id,
                        username: user.username,
                        email: user.email
                    }
                });
            } catch (compareError) {
                console.error("Login error:", compareError.message);

                res.status(500).json({
                    error: "Login failed."
                });
            }
        }
    );
});

// Return user information without passwords.
app.get("/api/users", (req, res) => {
    db.all(
        "SELECT id, username, email, created_at FROM users ORDER BY id",
        [],
        (error, rows) => {
            if (error) {
                console.error("Get users error:", error.message);

                return res.status(500).json({
                    error: "Could not load users."
                });
            }

            res.json(rows);
        }
    );
});

// --------------------------------------------------
// FAVORITES
// --------------------------------------------------

// Get a user's favorite videos.
app.get("/api/favorites/:userId", authenticateToken, requireSameUser, (req, res) => {
    const userId = Number(req.params.userId);

    if (!isValidUserId(userId)) {
        return res.status(400).json({
            error: "Invalid user ID."
        });
    }

    const sql = `
        SELECT videos.*
        FROM favorites
        JOIN videos ON videos.id = favorites.video_id
        WHERE favorites.user_id = ?
        ORDER BY favorites.created_at DESC
    `;

    db.all(sql, [userId], (error, rows) => {
        if (error) {
            console.error("Get favorites error:", error.message);

            return res.status(500).json({
                error: "Could not load favorites."
            });
        }

        res.json(rows);
    });
});

// Add a video to favorites.
app.post("/api/favorites", authenticateToken, requireSameUser, (req, res) => {
    const { userId, videoId } = req.body;

    if (!isValidUserId(userId) || !isValidUserId(videoId)) {
        return res.status(400).json({
            error: "Valid user ID and video ID are required."
        });
    }

    db.run(
        "INSERT OR IGNORE INTO favorites (user_id, video_id) VALUES (?, ?)",
        [Number(userId), Number(videoId)],
        function (error) {
            if (error) {
                console.error("Add favorite error:", error.message);

                return res.status(500).json({
                    error: "Could not add favorite."
                });
            }

            res.json({
                message: this.changes
                    ? "Video added to favorites."
                    : "Video is already a favorite."
            });
        }
    );
});

// Remove a video from favorites.
app.delete("/api/favorites/:userId/:videoId", authenticateToken, requireSameUser, (req, res) => {
    const userId = Number(req.params.userId);
    const videoId = Number(req.params.videoId);

    if (!isValidUserId(userId) || !isValidUserId(videoId)) {
        return res.status(400).json({
            error: "Invalid user ID or video ID."
        });
    }

    db.run(
        "DELETE FROM favorites WHERE user_id = ? AND video_id = ?",
        [userId, videoId],
        function (error) {
            if (error) {
                console.error("Remove favorite error:", error.message);

                return res.status(500).json({
                    error: "Could not remove favorite."
                });
            }

            res.json({
                message: "Favorite removed successfully."
            });
        }
    );
});

// --------------------------------------------------
// RATINGS
// --------------------------------------------------

// Get average rating, number of ratings, and the current user's rating.
app.get("/api/ratings/:videoId", authenticateToken, (req, res) => {
    const videoId = Number(req.params.videoId);
    const userId = req.query.userId
        ? Number(req.query.userId)
        : null;

    if (!isValidUserId(videoId)) {
        return res.status(400).json({
            error: "Invalid video ID."
        });
    }

    const sql = `
        SELECT
            ROUND(AVG(rating), 1) AS averageRating,
            COUNT(*) AS ratingCount,
            MAX(CASE WHEN user_id = ? THEN rating END) AS userRating
        FROM ratings
        WHERE video_id = ?
    `;

    db.get(sql, [userId, videoId], (error, row) => {
        if (error) {
            console.error("Get ratings error:", error.message);

            return res.status(500).json({
                error: "Could not load ratings."
            });
        }

        res.json({
            averageRating: row.averageRating || 0,
            ratingCount: row.ratingCount || 0,
            userRating: row.userRating || null
        });
    });
});

// Create or update a user's rating.
app.post("/api/ratings", authenticateToken, requireSameUser, (req, res) => {
    const { userId, videoId, rating } = req.body;
    const numericRating = Number(rating);

    if (
        !isValidUserId(userId) ||
        !isValidUserId(videoId) ||
        !Number.isInteger(numericRating) ||
        numericRating < 1 ||
        numericRating > 5
    ) {
        return res.status(400).json({
            error:
                "Provide valid user and video IDs and a rating from 1 to 5."
        });
    }

    const sql = `
        INSERT INTO ratings (user_id, video_id, rating)
        VALUES (?, ?, ?)
        ON CONFLICT(user_id, video_id)
        DO UPDATE SET rating = excluded.rating,
                      created_at = CURRENT_TIMESTAMP
    `;

    db.run(
        sql,
        [Number(userId), Number(videoId), numericRating],
        (error) => {
            if (error) {
                console.error("Save rating error:", error.message);

                return res.status(500).json({
                    error: "Could not save rating."
                });
            }

            res.json({
                message: "Rating saved successfully."
            });
        }
    );
});

// --------------------------------------------------
// WATCH HISTORY
// --------------------------------------------------

// Get the 50 most recently watched videos.
app.get("/api/history/:userId", authenticateToken, requireSameUser, (req, res) => {
    const userId = Number(req.params.userId);

    if (!isValidUserId(userId)) {
        return res.status(400).json({
            error: "Invalid user ID."
        });
    }

    const sql = `
        SELECT
            watch_history.id AS historyId,
            watch_history.watched_at AS watchedAt,
            videos.*
        FROM watch_history
        JOIN videos ON videos.id = watch_history.video_id
        WHERE watch_history.user_id = ?
        ORDER BY watch_history.watched_at DESC, watch_history.id DESC
        LIMIT 50
    `;

    db.all(sql, [userId], (error, rows) => {
        if (error) {
            console.error("Get history error:", error.message);

            return res.status(500).json({
                error: "Could not load watch history."
            });
        }

        res.json(rows);
    });
});

// Record a watched video.
app.post("/api/history", authenticateToken, requireSameUser, (req, res) => {
    const { userId, videoId } = req.body;

    if (!isValidUserId(userId) || !isValidUserId(videoId)) {
        return res.status(400).json({
            error: "Valid user ID and video ID are required."
        });
    }

    db.run(
        "INSERT INTO watch_history (user_id, video_id) VALUES (?, ?)",
        [Number(userId), Number(videoId)],
        function (error) {
            if (error) {
                console.error("Record history error:", error.message);

                return res.status(500).json({
                    error: "Could not record watch history."
                });
            }

            res.status(201).json({
                message: "Watch history updated."
            });
        }
    );
});

// Clear a user's watch history.
app.delete("/api/history/:userId", authenticateToken, requireSameUser, (req, res) => {
    const userId = Number(req.params.userId);

    if (!isValidUserId(userId)) {
        return res.status(400).json({
            error: "Invalid user ID."
        });
    }

    db.run(
        "DELETE FROM watch_history WHERE user_id = ?",
        [userId],
        function (error) {
            if (error) {
                console.error("Clear history error:", error.message);

                return res.status(500).json({
                    error: "Could not clear watch history."
                });
            }

            res.json({
                message: "Watch history cleared."
            });
        }
    );
});

// --------------------------------------------------
// RECOMMENDATIONS
// --------------------------------------------------

// Recommend videos using favorite categories, highly rated categories,
// community ratings, and watch history.
app.get("/api/recommendations/:userId", authenticateToken, requireSameUser, (req, res) => {
    const userId = Number(req.params.userId);

    if (!isValidUserId(userId)) {
        return res.status(400).json({
            error: "Invalid user ID."
        });
    }

    const sql = `
        SELECT
            videos.*,
            ROUND(COALESCE(AVG(all_ratings.rating), 0), 1) AS averageRating,
            COUNT(DISTINCT all_ratings.user_id) AS ratingCount,

            (
                CASE WHEN EXISTS (
                    SELECT 1
                    FROM favorites f
                    JOIN videos fv ON fv.id = f.video_id
                    WHERE f.user_id = ?
                      AND fv.category = videos.category
                ) THEN 5 ELSE 0 END

                +

                CASE WHEN EXISTS (
                    SELECT 1
                    FROM ratings ur
                    JOIN videos uv ON uv.id = ur.video_id
                    WHERE ur.user_id = ?
                      AND ur.rating >= 4
                      AND uv.category = videos.category
                ) THEN 5 ELSE 0 END

                +

                COALESCE(AVG(all_ratings.rating), 0)
            ) AS recommendationScore

        FROM videos
        LEFT JOIN ratings all_ratings
            ON all_ratings.video_id = videos.id

        WHERE NOT EXISTS (
            SELECT 1
            FROM watch_history wh
            WHERE wh.user_id = ?
              AND wh.video_id = videos.id
        )

        GROUP BY videos.id
        ORDER BY recommendationScore DESC, RANDOM()
        LIMIT 10
    `;

    db.all(sql, [userId, userId, userId], (error, rows) => {
        if (error) {
            console.error("Recommendations error:", error.message);

            return res.status(500).json({
                error: "Could not load recommendations."
            });
        }

        res.json(rows);
    });
});

// --------------------------------------------------
// ADMINISTRATOR AREA
// All routes require a valid JWT. Management routes also
// verify that the token's user ID is in the administrators table.
// --------------------------------------------------

// Check whether the logged-in user is an administrator.
app.get("/api/admin/check", authenticateToken, (req, res) => {
    db.get(
        "SELECT user_id FROM administrators WHERE user_id = ?",
        [Number(req.user.id)],
        (error, row) => {
            if (error) {
                console.error("Admin check error:", error.message);

                return res.status(500).json({
                    error: "Could not check administrator access."
                });
            }

            res.json({
                isAdmin: Boolean(row)
            });
        }
    );
});

// Add a video.
app.post(
    "/api/admin/videos",
    authenticateToken,
    requireAdmin,
    (req, res) => {
        const { title, creator, category, url, image } = req.body;

        if (
            !title?.trim() ||
            !creator?.trim() ||
            !category?.trim() ||
            !url?.trim()
        ) {
            return res.status(400).json({
                error:
                    "Title, creator, category, and YouTube URL are required."
            });
        }

        if (!isValidYouTubeUrl(url.trim())) {
            return res.status(400).json({
                error: "Enter a valid HTTPS YouTube URL."
            });
        }

        const sql = `
            INSERT INTO videos (title, creator, category, url, image)
            VALUES (?, ?, ?, ?, ?)
        `;

        db.run(
            sql,
            [
                title.trim(),
                creator.trim(),
                category.trim(),
                url.trim(),
                image?.trim() || ""
            ],
            function (error) {
                if (error) {
                    console.error("Admin add video error:", error.message);

                    return res.status(500).json({
                        error: "Could not add video."
                    });
                }

                res.status(201).json({
                    message: "Video added successfully.",
                    videoId: this.lastID
                });
            }
        );
    }
);

// Edit a video.
app.put(
    "/api/admin/videos/:videoId",
    authenticateToken,
    requireAdmin,
    (req, res) => {
        const videoId = Number(req.params.videoId);
        const { title, creator, category, url, image } = req.body;

        if (!isValidUserId(videoId)) {
            return res.status(400).json({
                error: "Invalid video ID."
            });
        }

        if (
            !title?.trim() ||
            !creator?.trim() ||
            !category?.trim() ||
            !url?.trim()
        ) {
            return res.status(400).json({
                error:
                    "Title, creator, category, and YouTube URL are required."
            });
        }

        if (!isValidYouTubeUrl(url.trim())) {
            return res.status(400).json({
                error: "Enter a valid HTTPS YouTube URL."
            });
        }

        const sql = `
            UPDATE videos
            SET title = ?, creator = ?, category = ?, url = ?, image = ?
            WHERE id = ?
        `;

        db.run(
            sql,
            [
                title.trim(),
                creator.trim(),
                category.trim(),
                url.trim(),
                image?.trim() || "",
                videoId
            ],
            function (error) {
                if (error) {
                    console.error("Admin edit video error:", error.message);

                    return res.status(500).json({
                        error: "Could not update video."
                    });
                }

                if (this.changes === 0) {
                    return res.status(404).json({
                        error: "Video not found."
                    });
                }

                res.json({
                    message: "Video updated successfully."
                });
            }
        );
    }
);

// Delete a video and its related favorites, ratings, and watch history.
app.delete(
    "/api/admin/videos/:videoId",
    authenticateToken,
    requireAdmin,
    (req, res) => {
        const videoId = Number(req.params.videoId);

        if (!isValidUserId(videoId)) {
            return res.status(400).json({
                error: "Invalid video ID."
            });
        }

        db.run("BEGIN TRANSACTION", (beginError) => {
            if (beginError) {
                console.error(
                    "Delete transaction error:",
                    beginError.message
                );

                return res.status(500).json({
                    error: "Could not delete video."
                });
            }

            const deletions = [
                ["DELETE FROM favorites WHERE video_id = ?", [videoId]],
                ["DELETE FROM ratings WHERE video_id = ?", [videoId]],
                ["DELETE FROM watch_history WHERE video_id = ?", [videoId]],
                ["DELETE FROM videos WHERE id = ?", [videoId]]
            ];

            function deleteNext(index) {
                if (index >= deletions.length) {
                    return db.run("COMMIT", (commitError) => {
                        if (commitError) {
                            return db.run("ROLLBACK", () => {
                                res.status(500).json({
                                    error:
                                        "Could not complete video deletion."
                                });
                            });
                        }

                        res.json({
                            message: "Video deleted successfully."
                        });
                    });
                }

                const [sql, params] = deletions[index];

                db.run(sql, params, function (error) {
                    if (error) {
                        console.error(
                            "Delete video error:",
                            error.message
                        );

                        return db.run("ROLLBACK", () => {
                            res.status(500).json({
                                error: "Could not delete video."
                            });
                        });
                    }

                    if (
                        index === deletions.length - 1 &&
                        this.changes === 0
                    ) {
                        return db.run("ROLLBACK", () => {
                            res.status(404).json({
                                error: "Video not found."
                            });
                        });
                    }

                    deleteNext(index + 1);
                });
            }

            deleteNext(0);
        });
    }
);

// Check whether stored YouTube URLs have publicly accessible metadata.
// This checks YouTube's oEmbed response; it does not guarantee playback.
app.post(
    "/api/admin/check-links",
    authenticateToken,
    requireAdmin,
    async (req, res) => {
        db.all(
            "SELECT id, title, url FROM videos ORDER BY id",
            [],
            async (error, rows) => {
                if (error) {
                    console.error("Load links error:", error.message);

                    return res.status(500).json({
                        error: "Could not load video links."
                    });
                }

                const results = await Promise.all(
                    rows.map(async (video) => {
                        if (!isValidYouTubeUrl(video.url)) {
                            return {
                                id: video.id,
                                title: video.title,
                                url: video.url,
                                working: false,
                                reason: "Invalid YouTube URL format."
                            };
                        }

                        try {
                            const oembedUrl =
                                "https://www.youtube.com/oembed?format=json&url=" +
                                encodeURIComponent(video.url);

                            const response = await fetch(oembedUrl, {
                                signal: AbortSignal.timeout(8000)
                            });

                            return {
                                id: video.id,
                                title: video.title,
                                url: video.url,
                                working: response.ok,
                                reason: response.ok
                                    ? "YouTube returned video metadata."
                                    : "YouTube could not return public video metadata."
                            };
                        } catch {
                            return {
                                id: video.id,
                                title: video.title,
                                url: video.url,
                                working: false,
                                reason:
                                    "Could not check the URL. It may be unavailable or the request failed."
                            };
                        }
                    })
                );

                res.json(results);
            }
        );
    }
);

// --------------------------------------------------
// DELETE USER
// --------------------------------------------------

app.delete("/api/users/:id", authenticateToken, (req, res) => {
    const userId = Number(req.params.id);

    if (userId !== Number(req.user.id)) {
        return res.status(403).json({
            error: "You can only delete your own account."
        });
    }

    if (!Number.isInteger(userId) || userId <= 0) {
        return res.status(400).json({
            error: "Invalid user ID."
        });
    }

    db.serialize(() => {
        db.run("BEGIN TRANSACTION", (beginError) => {
            if (beginError) {
                return res.status(500).json({
                    error: "Could not start deletion."
                });
            }

            const queries = [
                ["DELETE FROM favorites WHERE user_id = ?", [userId]],
                ["DELETE FROM ratings WHERE user_id = ?", [userId]],
                ["DELETE FROM watch_history WHERE user_id = ?", [userId]],
                ["DELETE FROM administrators WHERE user_id = ?", [userId]],
                ["DELETE FROM users WHERE id = ?", [userId]]
            ];

            function runNext(index) {
                if (index >= queries.length) {
                    return db.run("COMMIT", (error) => {
                        if (error) {
                            return db.run("ROLLBACK", () => {
                                res.status(500).json({
                                    error:
                                        "Could not complete deletion."
                                });
                            });
                        }

                        res.json({
                            message: "User and related data deleted."
                        });
                    });
                }

                const [sql, params] = queries[index];

                db.run(sql, params, function (error) {
                    if (error) {
                        return db.run("ROLLBACK", () => {
                            res.status(500).json({
                                error: "Could not delete user data."
                            });
                        });
                    }

                    if (
                        index === queries.length - 1 &&
                        this.changes === 0
                    ) {
                        return db.run("ROLLBACK", () => {
                            res.status(404).json({
                                error: "User not found."
                            });
                        });
                    }

                    runNext(index + 1);
                });
            }

            runNext(0);
        });
    });
});

// --------------------------------------------------
// START SERVER
// --------------------------------------------------

app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});