import UploadMaterial from "../components/UploadMaterial";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api/axios";

function Dashboard() {
  const navigate = useNavigate();
  const [uploadedText, setUploadedText] = useState("");
  const [summary, setSummary] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  function handleLogout() {
    localStorage.removeItem("brainybot_token");
    navigate("/login");
  }
  
  const handleGenerateSummary = async () => {
  if (!uploadedText.trim()) {
    setError("Please upload your study material first.");
    return;
  }

  setLoading(true);
  setError("");
  setSummary("");

  try {
    const token = localStorage.getItem("brainybot_token");

    const response = await api.post(
      "/ai/summarize",
      { text: uploadedText },
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    setSummary(response.data.summary);
  } catch (err) {
    setError(
      err.response?.data?.error ||
      "Unable to generate summary."
    );
  } finally {
    setLoading(false);
  }
};

  return (
    <div className="dashboard">
      <header className="dashboard-header">
        <h2>🧠 BrainyBot</h2>
        <button onClick={handleGenerateSummary} disabled={loading}>
  {loading ? "Generating..." : "Generate Summary"}
</button>
      </header>

      <main className="dashboard-content">
        <h1>Welcome to BrainyBot! 👋</h1>

        <p>
          Your personal AI study buddy.
          Let's make learning smarter.
        </p>
        <UploadMaterial onUploadSuccess={setUploadedText} />
        {error && <p className="form-error">{error}</p>}

        {summary && (
          <div className="uploaded-text">
            <h2>📝 Your AI Summary</h2>
            <div className="summary-content">{summary}</div>
          </div>
        )}

        {uploadedText && (
          <div className="uploaded-text">
            <h3>Extracted Study Material</h3>
            <textarea
              value={uploadedText}
              readOnly
              rows="8"
            />
          </div>
        )}

        <section className="dashboard-cards">

          <div className="dashboard-card">
            <h2>📄 Upload Notes</h2>
            <p>Upload your PDF or TXT study material.</p>
            <button>Upload Material</button>
          </div>

          <div className="dashboard-card">
            <h2>📝 Summaries</h2>
            <p>Convert lengthy notes into short summaries.</p>
            <button>Generate Summary</button>
          </div>

          <div className="dashboard-card">
            <h2>🗂️ Flashcards</h2>
            <p>Learn important concepts through flashcards.</p>
            <button>Generate Flashcards</button>
          </div>

          <div className="dashboard-card">
            <h2>🎯 MCQ Quiz</h2>
            <p>Test your knowledge with AI-generated quizzes.</p>
            <button>Generate Quiz</button>
          </div>

        </section>
      </main>
    </div>
  );
}

export default Dashboard;
