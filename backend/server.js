
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const sqlite3 = require("sqlite3").verbose();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const path = require("path");
const crypto = require("crypto");
const nodemailer = require("nodemailer");

const app = express();
const PORT = process.env.PORT || 5000;

// Development configuration.
// Move JWT_SECRET to an environment variable before deployment.
const JWT_SECRET = process.env.JWT_SECRET || "change-this-development-secret";
const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:5173";

app.use(cors());
app.use(express.json());

// Always use the database located in this backend folder.
const db = new sqlite3.Database(path.join(__dirname, "videos.db"), (error) => {
    if (error) {
        console.error("Database connection error:", error.message);
    } else {
        console.log("Connected to the SQLite database.");
    }
});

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

    db.run(`
        CREATE TABLE IF NOT EXISTS password_reset_tokens (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            token_hash TEXT NOT NULL UNIQUE,
            expires_at INTEGER NOT NULL,
            used_at INTEGER,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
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

function requireAdmin(userId, callback) {
    if (!isValidUserId(userId)) {
        callback(null, false);
        return;
    }

    db.get(
        "SELECT user_id FROM administrators WHERE user_id = ?",
        [Number(userId)],
        (error, row) => {
            if (error) {
                callback(error, false);
                return;
            }

            callback(null, Boolean(row));
        }
    );
}

function checkAdminRequest(userId, res, callback) {
    requireAdmin(userId, (error, isAdmin) => {
        if (error) {
            console.error("Administrator check error:", error.message);
            res.status(500).json({ error: "Could not verify administrator access." });
            return;
        }

        if (!isAdmin) {
            res.status(403).json({ error: "Administrator access required." });
            return;
        }

        callback();
    });
}

// --------------------------------------------------
// FORGOT PASSWORD / RESET PASSWORD
// --------------------------------------------------

function createMailTransport() {
    if (!process.env.SMTP_HOST || !process.env.SMTP_PORT || !process.env.SMTP_FROM) {
        return null;
    }

    return nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT),
        secure: String(process.env.SMTP_SECURE).toLowerCase() === "true",
        auth: process.env.SMTP_USER && process.env.SMTP_PASS
            ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
            : undefined
    });
}

// Always return the same message so callers cannot discover registered emails.
app.post("/api/forgot-password", (req, res) => {
    const email = typeof req.body.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";

    const genericResponse = {
        message: "If an account with that email exists, password-reset instructions will be sent."
    };

    if (!email || email.length > 254) {
        return res.status(200).json(genericResponse);
    }

    db.get("SELECT id, email, username FROM users WHERE email = ?", [email], (lookupError, user) => {
        if (lookupError) {
            console.error("Forgot-password lookup error:", lookupError.message);
            return res.status(200).json(genericResponse);
        }

        if (!user) {
            return res.status(200).json(genericResponse);
        }

        const rawToken = crypto.randomBytes(32).toString("hex");
        const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
        const expiresAt = Date.now() + 15 * 60 * 1000;

        db.run("DELETE FROM password_reset_tokens WHERE user_id = ?", [user.id], (deleteError) => {
            if (deleteError) {
                console.error("Could not clear previous reset tokens:", deleteError.message);
                return res.status(200).json(genericResponse);
            }

            db.run(
                "INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)",
                [user.id, tokenHash, expiresAt],
                async (insertError) => {
                    if (insertError) {
                        console.error("Could not create reset token:", insertError.message);
                        return res.status(200).json(genericResponse);
                    }

                    const resetUrl = `${FRONTEND_URL}/?resetToken=${encodeURIComponent(rawToken)}`;
                    const transporter = createMailTransport();

                    if (!transporter) {
                        // Local development only: open this link from the backend terminal.
                        console.log(`Password reset link for ${user.email}: ${resetUrl}`);
                        return res.status(200).json(genericResponse);
                    }

                    try {
                        await transporter.sendMail({
                            from: process.env.SMTP_FROM,
                            to: user.email,
                            subject: "Reset your Indie Animation Discovery password",
                            text: `Hello ${user.username},\n\nUse this link to reset your password. It expires in 15 minutes and can only be used once:\n${resetUrl}\n\nIf you did not request this, you can ignore this email.`,
                            html: `<p>Hello ${String(user.username).replace(/[&<>"']/g, "")},</p><p>Use the link below to reset your password. It expires in 15 minutes and can only be used once.</p><p><a href="${resetUrl}">Reset password</a></p><p>If you did not request this, you can ignore this email.</p>`
                        });
                    } catch (mailError) {
                        console.error("Could not send password reset email:", mailError.message);
                        // Do not expose whether the account exists or email delivery failed.
                    }

                    return res.status(200).json(genericResponse);
                }
            );
        });
    });
});

app.post("/api/reset-password", (req, res) => {
    const { token, newPassword } = req.body;

    if (typeof token !== "string" || token.length < 32 || token.length > 256) {
        return res.status(400).json({ error: "This password-reset link is invalid or expired. Request a new link." });
    }

    if (typeof newPassword !== "string" || newPassword.length < 8 || newPassword.length > 128) {
        return res.status(400).json({ error: "Your new password must be between 8 and 128 characters." });
    }

    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

    db.get(
        `SELECT id, user_id FROM password_reset_tokens
         WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?`,
        [tokenHash, Date.now()],
        async (lookupError, resetRecord) => {
            if (lookupError) {
                console.error("Reset-token lookup error:", lookupError.message);
                return res.status(500).json({ error: "Could not reset the password. Please try again." });
            }

            if (!resetRecord) {
                return res.status(400).json({ error: "This password-reset link is invalid or expired. Request a new link." });
            }

            try {
                const hashedPassword = await bcrypt.hash(newPassword, 10);

                db.run("BEGIN TRANSACTION", (beginError) => {
                    if (beginError) {
                        return res.status(500).json({ error: "Could not reset the password. Please try again." });
                    }

                    db.run("UPDATE users SET password = ? WHERE id = ?", [hashedPassword, resetRecord.user_id], function (updateError) {
                        if (updateError || this.changes !== 1) {
                            return db.run("ROLLBACK", () => {
                                console.error("Password update error:", updateError?.message || "User not found");
                                res.status(500).json({ error: "Could not reset the password. Please try again." });
                            });
                        }

                        db.run("UPDATE password_reset_tokens SET used_at = ? WHERE id = ? AND used_at IS NULL", [Date.now(), resetRecord.id], function (tokenError) {
                            if (tokenError || this.changes !== 1) {
                                return db.run("ROLLBACK", () => {
                                    res.status(400).json({ error: "This password-reset link has already been used. Request a new link." });
                                });
                            }

                            db.run("DELETE FROM password_reset_tokens WHERE user_id = ? AND id <> ?", [resetRecord.user_id, resetRecord.id], (cleanupError) => {
                                if (cleanupError) {
                                    return db.run("ROLLBACK", () => {
                                        res.status(500).json({ error: "Could not complete the password reset." });
                                    });
                                }

                                db.run("COMMIT", (commitError) => {
                                    if (commitError) {
                                        return db.run("ROLLBACK", () => {
                                            res.status(500).json({ error: "Could not complete the password reset." });
                                        });
                                    }

                                    res.json({ message: "Password reset successfully. You can now log in with your new password." });
                                });
                            });
                        });
                    });
                });
            } catch (hashError) {
                console.error("New password hashing error:", hashError.message);
                res.status(500).json({ error: "Could not reset the password. Please try again." });
            }
        }
    );
});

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
app.get("/api/videos", (req, res) => {
    db.all("SELECT * FROM videos ORDER BY id DESC", [], (error, rows) => {
        if (error) {
            console.error("Get videos error:", error.message);
            return res.status(500).json({ error: "Could not load videos." });
        }

        res.json(rows);
    });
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
            [username.trim(), email.trim().toLowerCase(), hashedPassword],
            function (error) {
                if (error) {
                    if (error.message.includes("UNIQUE")) {
                        return res.status(409).json({
                            error: "That username or email is already registered."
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
        res.status(500).json({ error: "Could not create the account." });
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
                return res.status(500).json({ error: "Login failed." });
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
                    { id: user.id, username: user.username },
                    JWT_SECRET,
                    { expiresIn: "2h" }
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
                res.status(500).json({ error: "Login failed." });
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
                return res.status(500).json({ error: "Could not load users." });
            }

            res.json(rows);
        }
    );
});

// --------------------------------------------------
// FAVORITES
// --------------------------------------------------

// Get a user's favorite videos.
app.get("/api/favorites/:userId", (req, res) => {
    const userId = Number(req.params.userId);

    if (!isValidUserId(userId)) {
        return res.status(400).json({ error: "Invalid user ID." });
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
            return res.status(500).json({ error: "Could not load favorites." });
        }

        res.json(rows);
    });
});

// Add a video to favorites.
app.post("/api/favorites", (req, res) => {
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
                return res.status(500).json({ error: "Could not add favorite." });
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
app.delete("/api/favorites/:userId/:videoId", (req, res) => {
    const userId = Number(req.params.userId);
    const videoId = Number(req.params.videoId);

    if (!isValidUserId(userId) || !isValidUserId(videoId)) {
        return res.status(400).json({ error: "Invalid user ID or video ID." });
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

            res.json({ message: "Favorite removed successfully." });
        }
    );
});

// --------------------------------------------------
// RATINGS
// --------------------------------------------------

// Get average rating, number of ratings, and the current user's rating.
app.get("/api/ratings/:videoId", (req, res) => {
    const videoId = Number(req.params.videoId);
    const userId = req.query.userId ? Number(req.query.userId) : null;

    if (!isValidUserId(videoId)) {
        return res.status(400).json({ error: "Invalid video ID." });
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
            return res.status(500).json({ error: "Could not load ratings." });
        }

        res.json({
            averageRating: row.averageRating || 0,
            ratingCount: row.ratingCount || 0,
            userRating: row.userRating || null
        });
    });
});

// Create or update a user's rating.
app.post("/api/ratings", (req, res) => {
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
            error: "Provide valid user and video IDs and a rating from 1 to 5."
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
                return res.status(500).json({ error: "Could not save rating." });
            }

            res.json({ message: "Rating saved successfully." });
        }
    );
});

// --------------------------------------------------
// WATCH HISTORY
// --------------------------------------------------

// Get the 50 most recently watched videos.
app.get("/api/history/:userId", (req, res) => {
    const userId = Number(req.params.userId);

    if (!isValidUserId(userId)) {
        return res.status(400).json({ error: "Invalid user ID." });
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
app.post("/api/history", (req, res) => {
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

            res.status(201).json({ message: "Watch history updated." });
        }
    );
});

// Clear a user's watch history.
app.delete("/api/history/:userId", (req, res) => {
    const userId = Number(req.params.userId);

    if (!isValidUserId(userId)) {
        return res.status(400).json({ error: "Invalid user ID." });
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

            res.json({ message: "Watch history cleared." });
        }
    );
});

// --------------------------------------------------
// RECOMMENDATIONS
// --------------------------------------------------

// Recommend videos using favorite categories, highly rated categories,
// community ratings, and watch history.
app.get("/api/recommendations/:userId", (req, res) => {
    const userId = Number(req.params.userId);

    if (!isValidUserId(userId)) {
        return res.status(400).json({ error: "Invalid user ID." });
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
// --------------------------------------------------

// Check whether a user is an administrator.
app.get("/api/admin/check/:userId", (req, res) => {
    const userId = Number(req.params.userId);

    if (!isValidUserId(userId)) {
        return res.status(400).json({ error: "Invalid user ID." });
    }

    requireAdmin(userId, (error, isAdmin) => {
        if (error) {
            console.error("Admin check error:", error.message);
            return res.status(500).json({
                error: "Could not check administrator access."
            });
        }

        res.json({ isAdmin });
    });
});

// Add a video.
app.post("/api/admin/videos", (req, res) => {
    const { userId, title, creator, category, url, image } = req.body;

    checkAdminRequest(userId, res, () => {
        if (!title?.trim() || !creator?.trim() || !category?.trim() || !url?.trim()) {
            return res.status(400).json({
                error: "Title, creator, category, and YouTube URL are required."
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
                    return res.status(500).json({ error: "Could not add video." });
                }

                res.status(201).json({
                    message: "Video added successfully.",
                    videoId: this.lastID
                });
            }
        );
    });
});

// Edit a video.
app.put("/api/admin/videos/:videoId", (req, res) => {
    const videoId = Number(req.params.videoId);
    const { userId, title, creator, category, url, image } = req.body;

    if (!isValidUserId(videoId)) {
        return res.status(400).json({ error: "Invalid video ID." });
    }

    checkAdminRequest(userId, res, () => {
        if (!title?.trim() || !creator?.trim() || !category?.trim() || !url?.trim()) {
            return res.status(400).json({
                error: "Title, creator, category, and YouTube URL are required."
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
                    return res.status(500).json({ error: "Could not update video." });
                }

                if (this.changes === 0) {
                    return res.status(404).json({ error: "Video not found." });
                }

                res.json({ message: "Video updated successfully." });
            }
        );
    });
});

// Delete a video and its related favorites, ratings, and watch history.
app.delete("/api/admin/videos/:videoId", (req, res) => {
    const videoId = Number(req.params.videoId);
    const userId = Number(req.query.userId);

    if (!isValidUserId(videoId)) {
        return res.status(400).json({ error: "Invalid video ID." });
    }

    checkAdminRequest(userId, res, () => {
        db.run("BEGIN TRANSACTION", (beginError) => {
            if (beginError) {
                console.error("Delete transaction error:", beginError.message);
                return res.status(500).json({ error: "Could not delete video." });
            }

            const deletions = [
                ["DELETE FROM favorites WHERE video_id = ?", [videoId]],
                ["DELETE FROM ratings WHERE video_id = ?", [videoId]],
                ["DELETE FROM watch_history WHERE video_id = ?", [videoId]],
                ["DELETE FROM videos WHERE id = ?", [videoId]]
            ];

            function deleteNext(index) {
                if (index >= deletions.length) {
                    db.run("COMMIT", (commitError) => {
                        if (commitError) {
                            return db.run("ROLLBACK", () => {
                                res.status(500).json({
                                    error: "Could not complete video deletion."
                                });
                            });
                        }

                        res.json({ message: "Video deleted successfully." });
                    });

                    return;
                }

                const [sql, params] = deletions[index];

                db.run(sql, params, function (error) {
                    if (error) {
                        console.error("Delete video error:", error.message);

                        return db.run("ROLLBACK", () => {
                            res.status(500).json({
                                error: "Could not delete video."
                            });
                        });
                    }

                    if (index === deletions.length - 1 && this.changes === 0) {
                        return db.run("ROLLBACK", () => {
                            res.status(404).json({ error: "Video not found." });
                        });
                    }

                    deleteNext(index + 1);
                });
            }

            deleteNext(0);
        });
    });
});

// Check whether stored YouTube URLs have publicly accessible video metadata.
// This checks YouTube's oEmbed response; it does not guarantee playback.
app.post("/api/admin/check-links", async (req, res) => {
    const { userId } = req.body;

    checkAdminRequest(userId, res, async () => {
        db.all("SELECT id, title, url FROM videos ORDER BY id", [], async (error, rows) => {
            if (error) {
                console.error("Load links error:", error.message);
                return res.status(500).json({ error: "Could not load video links." });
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
                            reason: "Could not check the URL. It may be unavailable or the request failed."
                        };
                    }
                })
            );

            res.json(results);
        });
    });
});

// --------------------------------------------------
// START SERVER
// --------------------------------------------------

app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});


// --------------------------------------------------
// DELETE USER
// --------------------------------------------------
app.delete("/api/users/:id", (req, res) => {
    const userId = Number(req.params.id);

    if (!Number.isInteger(userId) || userId <= 0) {
        return res.status(400).json({ error: "Invalid user ID." });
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
									error: "Could not complete deletion."
								});
							});
						}

						// Reset the user ID counter only when no users remain.
						db.run(
							`DELETE FROM sqlite_sequence
							 WHERE name = 'users'
							 AND NOT EXISTS (SELECT 1 FROM users)`,
							(resetError) => {
								if (resetError) {
									console.error(
										"Could not reset user ID counter:",
										resetError.message
									);
								}

								res.json({
									message: "User and related data deleted."
								});
							}
						);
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