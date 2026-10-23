const bcrypt = require("bcryptjs");
const sqlite3 = require("sqlite3").verbose();
const path = require("path");

const db = new sqlite3.Database(path.join(__dirname, "videos.db"));

async function resetPassword() {
    const email = "test@example.com";
    const newPassword = "Password123!";
    const hashedPassword = await bcrypt.hash(newPassword, 10);

    db.run(
        "UPDATE users SET password = ? WHERE email = ?",
        [hashedPassword, email],
        function (error) {
            if (error) {
                console.error(error.message);
            } else if (this.changes === 0) {
                console.log("No account found with that email.");
            } else {
                console.log("Password reset successfully.");
            }

            db.close();
        }
    );
}

resetPassword();