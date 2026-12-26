import {
  BrowserRouter,
  Routes,
  Route,
  Link
} from "react-router-dom";

import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import ProtectedRoute from "./components/ProtectedRoute";

import "./App.css";

function Home() {
  return (
    <main className="hero">
      <h1>Your AI Study Buddy</h1>

      <p>
        Turn your study material into summaries,
        flashcards, and quizzes with the power of AI.
      </p>

      <Link to="/register">
        <button>Get Started</button>
      </Link>
    </main>
  );
}

function App() {
  return (
    <BrowserRouter>
      <div className="app">

        <nav className="navbar">
          <Link to="/" className="brand">
            🧠 BrainyBot
          </Link>

          <div className="nav-links">
            <Link to="/">Home</Link>
            <Link to="/login">Login</Link>
            <Link to="/register">Register</Link>
          </div>
        </nav>

        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />

          <Route element={<ProtectedRoute />}>
            <Route
              path="/dashboard"
              element={<Dashboard />}
            />
          </Route>

        </Routes>

      </div>
    </BrowserRouter>
  );
}

export default App;
