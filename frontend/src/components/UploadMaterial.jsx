import { Button } from "./ui/Button";
import { Paperclip } from "lucide-react";

import { useState } from "react";
import api from "../api/axios";

function UploadMaterial({ onUploadSuccess, loading, setLoading, disabled }) {
  const [file, setFile] = useState(null);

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
    <div className="min-w-0 text-xs grid gap-2">
      <input aria-label="Choose PDF or TXT" className="max-w-full file:cursor-pointer file:mr-2 file:text-accent file:font-semibold"
        type="file" accept=".pdf,.txt,application/pdf,text/plain" disabled={loading || disabled}
        onChange={e => {
          setFile(e.target.files[0] || null);
          setError("");
          setMessage("");
        }} />
      <Button variant="outline" className="justify-self-start" disabled={!file || disabled} loading={loading} onClick={handleUpload}>
        <Paperclip size={16} /> Upload material
      </Button>
      {message && <p role="status" className="wrap-anywhere text-(--bb-success)">{message}</p>}
      {error && <p role="alert" className="text-(--bb-error)">{error}</p>}
    </div>
  );
}

export default UploadMaterial;
