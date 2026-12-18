INDIE ANIMATION DISCOVERY
README - Running the Project Locally
====================================

## REQUIREMENTS

Make sure Node.js and npm are installed.

```
node -v
npm -v
```

1. START THE BACKEND

---

Open Command Prompt and go to the backend folder:

```
cd Desktop\indie-animation-discovery\backend
```

Start the backend:

```
node server.js
```

You should see:

```
Connected to SQLite database.
Videos table is ready.
Users table is ready.
Backend server running at http://localhost:5000
```

## 2. START THE REACT WEBSITE

Open a SECOND Command Prompt window.

Go to the project folder:

```
cd Desktop\indie-animation-discovery
```

If this is the first time running the project:

```
npm install
```

Start React:

```
npm run dev
```

Vite should show:

```
Local: http://localhost:5173/
```

## 3. OPEN THE WEBSITE

Open a browser and go to:

```
http://localhost:5173/
```

## 4. STOP THE SERVERS

Press:

```
Ctrl + C
```

Do this in each Command Prompt window.

## IMPORTANT

Both the backend and React server must be running at the same time.

Backend:
http://localhost:5000/

Website:
http://localhost:5173/

PROJECT:
Indie Animation Discovery Application

FRONTEND:
React + Vite

BACKEND:
Node.js + Express

DATABASE:
SQLite
