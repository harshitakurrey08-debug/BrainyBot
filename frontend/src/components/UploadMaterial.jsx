
import { useState } from "react";
import api from "../api/axios";

function UploadMaterial({ onUploadSuccess }) {
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const handleUpload = async () => {
    if (!file) {
      setError("Please select a PDF or TXT file.");
      return;
    }

    setLoading(true);
    setError("");
    setMessage("");

    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await api.post(
        "/files/upload",
        formData
      );

      setMessage(`Successfully uploaded: ${response.data.filename}`);

      if (onUploadSuccess) {
        onUploadSuccess(response.data.text);
      }

    } catch (err) {
      setError(
        err.response?.data?.error ||
        "File upload failed. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="upload-box">
      <h2>📄 Upload Study Material</h2>

      <p>Choose your PDF or TXT notes.</p>

      <input
        type="file"
        accept=".pdf,.txt,application/pdf,text/plain"
        onChange={(e) => {
          setFile(e.target.files[0] || null);
          setError("");
          setMessage("");
        }}
      />

      {file && <p>Selected: {file.name}</p>}

      <button onClick={handleUpload} disabled={loading}>
        {loading ? "Uploading..." : "Upload Material"}
      </button>

      {message && <p className="form-success">{message}</p>}
      {error && <p className="form-error">{error}</p>}
    </div>
  );
}

export default UploadMaterial;
